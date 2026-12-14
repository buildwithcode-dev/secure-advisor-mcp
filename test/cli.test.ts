import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuditLogger, FileSink } from "../src/audit/logger.js";
import { runCli, USAGE } from "../src/cli.js";

const caller = { principalId: "user_cmp_01", tenantId: "tenant_northwind", role: "compliance" };

function run(args: string[], env: NodeJS.ProcessEnv = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = runCli(args, { out: (l) => out.push(l), err: (l) => err.push(l), env });
  return { code, out: out.join("\n"), err: err.join("\n") };
}

describe("cli", () => {
  let dir: string;
  let path: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "cli-"));
    path = join(dir, "audit.jsonl");
    const logger = new AuditLogger(new FileSink(path));
    for (const tool of ["list_clients", "get_client_profile", "get_portfolio_summary"]) {
      logger.record({ caller, tool, args: {}, outcome: "allowed", durationMs: 1 });
    }
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("starts the server when no command is given", () => {
    expect(run([]).code).toBeUndefined();
  });

  it("prints usage for --help", () => {
    expect(run(["--help"])).toMatchObject({ code: 0, out: USAGE });
  });

  it("reports an intact log with exit code 0", () => {
    const result = run(["verify-audit", path]);
    expect(result.code).toBe(0);
    expect(result.out).toContain("OK: 3 audit events");
  });

  it("falls back to AUDIT_LOG_PATH", () => {
    expect(run(["verify-audit"], { AUDIT_LOG_PATH: path }).code).toBe(0);
  });

  it("reports the first tampered line with exit code 1", () => {
    const lines = readFileSync(path, "utf8").trim().split("\n");
    const edited = JSON.parse(lines[1]!);
    edited.outcome = "denied";
    lines[1] = JSON.stringify(edited);
    writeFileSync(path, lines.join("\n") + "\n");

    const result = run(["verify-audit", path]);
    expect(result.code).toBe(1);
    expect(result.err).toContain("TAMPERED: chain breaks at line 2");
  });

  it("detects a deleted line", () => {
    const lines = readFileSync(path, "utf8").trim().split("\n");
    writeFileSync(path, [lines[0], lines[2]].join("\n") + "\n");
    expect(run(["verify-audit", path]).code).toBe(1);
  });

  it("exits 2 for a missing file or an unknown command", () => {
    expect(run(["verify-audit", join(dir, "missing.jsonl")])).toMatchObject({ code: 2 });
    expect(run(["frobnicate"]).err).toContain("unknown command: frobnicate");
  });
});
