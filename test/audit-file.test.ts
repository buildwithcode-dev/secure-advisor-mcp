import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuditLogger, FileSink, MemorySink, parseAuditLog, verifyChain } from "../src/audit/logger.js";

const caller = { principalId: "user_adv_01", tenantId: "tenant_northwind", role: "advisor" };
const record = (logger: AuditLogger, tool = "list_clients") =>
  logger.record({ caller, tool, args: { limit: 5 }, outcome: "allowed", durationMs: 1 });

describe("file-backed audit chain", () => {
  let dir: string;
  let path: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "audit-"));
    path = join(dir, "logs", "audit.jsonl");
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const readEvents = () => parseAuditLog(readFileSync(path, "utf8"));

  it("continues the chain across logger restarts", () => {
    record(new AuditLogger(new FileSink(path)));
    record(new AuditLogger(new FileSink(path)));
    record(new AuditLogger(new FileSink(path)));

    const events = readEvents();
    expect(events).toHaveLength(3);
    expect(events[1]!.prevHash).toBe(events[0]!.hash);
    expect(verifyChain(events)).toBe(-1);
  });

  it("still detects an edit made between restarts", () => {
    record(new AuditLogger(new FileSink(path)));
    record(new AuditLogger(new FileSink(path)));

    const [first, second] = readEvents();
    const tampered = { ...first!, tool: "get_client_profile" };
    writeFileSync(path, `${JSON.stringify(tampered)}\n${JSON.stringify(second)}\n`);

    expect(verifyChain(readEvents())).toBe(0);
  });

  it("refuses to extend a log whose last line is corrupt", () => {
    record(new AuditLogger(new FileSink(path)));
    writeFileSync(path, readFileSync(path, "utf8") + "{not json\n");

    expect(() => new AuditLogger(new FileSink(path))).toThrow(/line 2 is not valid JSON/);
  });
});

describe("parseAuditLog", () => {
  it("ignores blank lines and CRLF endings", () => {
    const sink = new MemorySink();
    const logger = new AuditLogger(sink);
    record(logger);
    record(logger);

    const events = parseAuditLog(`${sink.lines[0]}\r\n\r\n${sink.lines[1]}\r\n`);
    expect(events).toHaveLength(2);
    expect(verifyChain(events)).toBe(-1);
  });
});
