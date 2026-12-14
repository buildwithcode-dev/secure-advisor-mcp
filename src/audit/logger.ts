import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import type { CallerContext } from "../auth/context.js";

export type AuditOutcome = "allowed" | "denied" | "error";

export interface AuditEvent {
  eventId: string;
  timestamp: string;
  principalId: string;
  tenantId: string;
  role: string;
  tool: string;
  /** Arguments are hashed, not stored, so the log itself holds no PII. */
  argsHash: string;
  outcome: AuditOutcome;
  resultCount?: number;
  reason?: string;
  durationMs: number;
  /** Hash of the previous event: editing or deleting a line breaks the chain. */
  prevHash: string;
  hash: string;
}

export interface AuditSink {
  write(line: string): void;
  /** Hash of the last event already in the sink, so a new logger continues the chain. */
  lastHash?(): string | undefined;
}

/** Parse a JSON Lines audit log. Blank lines are ignored. */
export function parseAuditLog(text: string): AuditEvent[] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line, index) => {
      try {
        return JSON.parse(line) as AuditEvent;
      } catch {
        throw new Error(`audit log line ${index + 1} is not valid JSON`);
      }
    });
}

export class FileSink implements AuditSink {
  constructor(private readonly path: string) {
    mkdirSync(dirname(path), { recursive: true });
  }
  lastHash(): string | undefined {
    if (!existsSync(this.path)) return undefined;
    const events = parseAuditLog(readFileSync(this.path, "utf8"));
    const last = events.at(-1);
    if (last && typeof last.hash !== "string") {
      throw new Error(`audit log ${this.path} ends with an event that has no hash`);
    }
    return last?.hash;
  }
  write(line: string): void {
    appendFileSync(this.path, line + "\n", "utf8");
  }
}

export class MemorySink implements AuditSink {
  readonly lines: string[] = [];
  write(line: string): void {
    this.lines.push(line);
  }
  lastHash(): string | undefined {
    const last = this.lines.at(-1);
    return last ? (JSON.parse(last) as AuditEvent).hash : undefined;
  }
}

const GENESIS = "0".repeat(64);
const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

/** Stable JSON so the same arguments always hash the same way. */
function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
}

export interface RecordInput {
  caller: Pick<CallerContext, "principalId" | "tenantId" | "role">;
  tool: string;
  args: unknown;
  outcome: AuditOutcome;
  resultCount?: number;
  reason?: string;
  durationMs: number;
}

export class AuditLogger {
  private prevHash: string;

  constructor(
    private readonly sink: AuditSink,
    private readonly now: () => Date = () => new Date(),
  ) {
    // Continue an existing log instead of starting a second chain from genesis,
    // which would make every restart look like tampering to verifyChain().
    this.prevHash = sink.lastHash?.() ?? GENESIS;
  }

  record(input: RecordInput): AuditEvent {
    const body = {
      eventId: randomUUID(),
      timestamp: this.now().toISOString(),
      principalId: input.caller.principalId,
      tenantId: input.caller.tenantId,
      role: input.caller.role,
      tool: input.tool,
      argsHash: sha256(canonical(input.args)),
      outcome: input.outcome,
      resultCount: input.resultCount,
      reason: input.reason,
      durationMs: input.durationMs,
      prevHash: this.prevHash,
    };
    const event: AuditEvent = { ...body, hash: sha256(canonical(body)) };
    this.sink.write(JSON.stringify(event));
    this.prevHash = event.hash;
    return event;
  }
}

/** Returns the index of the first tampered event, or -1 if the chain is intact. */
export function verifyChain(events: readonly AuditEvent[]): number {
  let prev = GENESIS;
  for (const [i, event] of events.entries()) {
    const { hash, ...body } = event;
    if (event.prevHash !== prev || sha256(canonical(body)) !== hash) return i;
    prev = hash;
  }
  return -1;
}
