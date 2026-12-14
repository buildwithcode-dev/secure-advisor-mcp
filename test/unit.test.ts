import { describe, expect, it } from "vitest";
import { AuditLogger, MemorySink, verifyChain, type AuditEvent } from "../src/audit/logger.js";
import { AuthError, ForbiddenError, requireScope, resolveCaller } from "../src/auth/context.js";
import { demoKeys } from "../src/auth/keys.js";
import { seedClients } from "../src/data/seed.js";
import { ClientStore, NotFoundError } from "../src/data/store.js";
import { maskClient, maskEmail, maskTail } from "../src/security/masking.js";
import { summarizePortfolio } from "../src/tools/portfolio.js";

const advisor = resolveCaller("demo-advisor-key", demoKeys);
const compliance = resolveCaller("demo-compliance-key", demoKeys);

describe("auth", () => {
  it("maps an API key to tenant, role and scopes", () => {
    expect(advisor.tenantId).toBe("tenant_northwind");
    expect(advisor.role).toBe("advisor");
    expect(advisor.scopes.has("pii:read")).toBe(false);
  });

  it("rejects missing and unknown keys", () => {
    expect(() => resolveCaller(undefined, demoKeys)).toThrow(AuthError);
    expect(() => resolveCaller("not-a-key", demoKeys)).toThrow(AuthError);
  });

  it("enforces scopes", () => {
    expect(() => requireScope(advisor, "pii:read")).toThrow(ForbiddenError);
    expect(() => requireScope(compliance, "pii:read")).not.toThrow();
  });
});

describe("ClientStore", () => {
  const store = new ClientStore(seedClients);

  it("only returns clients from the requested tenant", () => {
    const ids = store.list("tenant_northwind").map((c) => c.clientId);
    expect(ids).toEqual(["cl_1001", "cl_1002"]);
  });

  it("treats another tenant's id as not found", () => {
    expect(() => store.get("tenant_northwind", "cl_2001")).toThrow(NotFoundError);
  });

  it("returns copies, so callers cannot mutate stored data", () => {
    store.get("tenant_northwind", "cl_1001").fullName = "changed";
    expect(store.get("tenant_northwind", "cl_1001").fullName).toBe("Avery Collins");
  });
});

describe("masking", () => {
  it("masks all but the tail", () => {
    expect(maskTail("900-12-3456")).toBe("***-**-3456");
    expect(maskEmail("avery.collins@example.com")).toBe("a***@example.com");
  });

  it("never returns a value that fits inside the visible tail", () => {
    expect(maskTail("123")).toBe("***");
    expect(maskTail("1234")).toBe("****");
    expect(maskTail("")).toBe("");
  });

  it("masks everything when no tail is visible", () => {
    expect(maskTail("secret", 0)).toBe("******");
    expect(maskTail("secret", -2)).toBe("******");
  });

  it("masks PII for callers without pii:read and not for those with it", () => {
    const client = seedClients[0]!;
    const masked = maskClient(client, advisor);
    expect(masked.ssn).toBe("***-**-3456");
    expect(masked.dateOfBirth).toBe("1978-**-**");
    expect(masked.accounts[0]!.accountNumber).toBe("**-****0987");
    expect(maskClient(client, compliance).ssn).toBe(client.ssn);
  });
});

describe("portfolio summary", () => {
  it("totals holdings and computes allocation percentages", () => {
    const summary = summarizePortfolio(seedClients[0]!);
    expect(summary.totalMarketValue).toBe(355_050);
    expect(summary.accountCount).toBe(2);
    expect(summary.allocation.equity.value).toBe(246_750);
    expect(summary.allocation.equity.percent).toBeCloseTo(69.5, 1);
  });
});

describe("audit log", () => {
  const record = (audit: AuditLogger, tool: string) =>
    audit.record({ caller: advisor, tool, args: { clientId: "cl_1001" }, outcome: "allowed", durationMs: 1 });

  it("writes a verifiable hash chain without raw arguments", () => {
    const sink = new MemorySink();
    const audit = new AuditLogger(sink);
    record(audit, "a");
    record(audit, "b");

    const events = sink.lines.map((l) => JSON.parse(l) as AuditEvent);
    expect(verifyChain(events)).toBe(-1);
    expect(sink.lines.join("")).not.toContain("cl_1001");
  });

  it("detects a tampered event", () => {
    const sink = new MemorySink();
    const audit = new AuditLogger(sink);
    record(audit, "a");
    record(audit, "b");

    const events = sink.lines.map((l) => JSON.parse(l) as AuditEvent);
    events[0]!.outcome = "denied";
    expect(verifyChain(events)).toBe(0);
  });
});
