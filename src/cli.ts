import { formatReport, verifyAuditFile } from "./audit/verify.js";

export const USAGE = `Usage:
  secure-advisor-mcp                     Start the MCP server on stdio
  secure-advisor-mcp verify-audit [path] Check an audit log's hash chain
                                         (default: $AUDIT_LOG_PATH or ./logs/audit.jsonl)`;

export interface CliIO {
  out: (line: string) => void;
  err: (line: string) => void;
  env: NodeJS.ProcessEnv;
}

/**
 * Run a non-server subcommand. Returns the exit code, or undefined when the
 * arguments mean "start the server".
 */
export function runCli(args: readonly string[], io: CliIO): number | undefined {
  const [command, ...rest] = args;
  if (command === undefined) return undefined;

  if (command === "--help" || command === "-h") {
    io.out(USAGE);
    return 0;
  }

  if (command === "verify-audit") {
    const path = rest[0] ?? io.env.AUDIT_LOG_PATH ?? "./logs/audit.jsonl";
    try {
      const report = verifyAuditFile(path);
      (report.brokenAt === -1 ? io.out : io.err)(formatReport(path, report));
      return report.brokenAt === -1 ? 0 : 1;
    } catch (err) {
      io.err(`verify-audit failed: ${err instanceof Error ? err.message : String(err)}`);
      return 2;
    }
  }

  io.err(`unknown command: ${command}\n${USAGE}`);
  return 2;
}
