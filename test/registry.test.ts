import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { hashKey, resolveCaller } from "../src/auth/context.js";
import { KeyRegistryError, loadKeyRegistry, parseKeyRegistry } from "../src/auth/registry.js";

const advisorRecord = {
  keyHash: hashKey("prod-advisor-key"),
  principalId: "user_adv_07",
  tenantId: "tenant_acme",
  role: "advisor",
  advisorId: "adv_07",
  scopes: ["clients:read", "portfolio:read"],
};

describe("parseKeyRegistry", () => {
  it("accepts valid records that resolveCaller can use", () => {
    const keys = parseKeyRegistry([advisorRecord]);
    const caller = resolveCaller("prod-advisor-key", keys);
    expect(caller).toMatchObject({ tenantId: "tenant_acme", role: "advisor", advisorId: "adv_07" });
  });

  it("rejects advisor keys without an advisorId", () => {
    const { advisorId: _omit, ...unpinned } = advisorRecord;
    expect(() => parseKeyRegistry([unpinned])).toThrow(/advisorId: advisor keys must set advisorId/);
  });

  it.each([
    ["a plaintext key instead of a hash", { keyHash: "prod-advisor-key" }, /keyHash/],
    ["an unknown scope", { scopes: ["clients:write"] }, /scopes/],
    ["an unknown role", { role: "root" }, /role/],
    ["no scopes", { scopes: [] }, /scopes/],
    ["an unexpected field", { apiKey: "prod-advisor-key" }, /Unrecognized key/],
  ])("rejects %s", (_name, patch, message) => {
    expect(() => parseKeyRegistry([{ ...advisorRecord, ...patch }])).toThrow(message);
  });

  it("rejects an empty registry and duplicate hashes", () => {
    expect(() => parseKeyRegistry([])).toThrow(/key registry is empty/);
    expect(() => parseKeyRegistry([advisorRecord, advisorRecord])).toThrow(/duplicate keyHash/);
  });
});

describe("loadKeyRegistry", () => {
  const dir = mkdtempSync(join(tmpdir(), "keys-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("loads a registry from disk", () => {
    const path = join(dir, "keys.json");
    writeFileSync(path, JSON.stringify([advisorRecord]));
    expect(loadKeyRegistry(path)).toHaveLength(1);
  });

  it("reports unreadable and malformed files as KeyRegistryError", () => {
    const bad = join(dir, "bad.json");
    writeFileSync(bad, "{oops");
    expect(() => loadKeyRegistry(bad)).toThrow(KeyRegistryError);
    expect(() => loadKeyRegistry(join(dir, "missing.json"))).toThrow(/cannot read key registry/);
  });
});
