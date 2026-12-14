import { readFileSync } from "node:fs";
import { parseAuditLog, verifyChain, type AuditEvent } from "./logger.js";

export interface VerifyReport {
  eventCount: number;
  /** Index of the first event that fails verification, or -1 when the chain is intact. */
  brokenAt: number;
  /** The first failing event, for the operator's report. */
  brokenEvent?: AuditEvent;
}

export function verifyAuditLog(text: string): VerifyReport {
  const events = parseAuditLog(text);
  const brokenAt = verifyChain(events);
  return {
    eventCount: events.length,
    brokenAt,
    brokenEvent: brokenAt === -1 ? undefined : events[brokenAt],
  };
}

export function verifyAuditFile(path: string): VerifyReport {
  return verifyAuditLog(readFileSync(path, "utf8"));
}

export function formatReport(path: string, report: VerifyReport): string {
  if (report.brokenAt === -1) {
    return `OK: ${report.eventCount} audit events in ${path}, hash chain intact`;
  }
  const event = report.brokenEvent;
  const where = event ? ` (eventId ${event.eventId}, ${event.timestamp})` : "";
  return `TAMPERED: chain breaks at line ${report.brokenAt + 1} of ${path}${where}`;
}
