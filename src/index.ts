#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { AuditLogger, FileSink } from "./audit/logger.js";
import { AuthError, resolveCaller } from "./auth/context.js";
import { runCli } from "./cli.js";
import { demoKeys } from "./auth/keys.js";
import { seedClients } from "./data/seed.js";
import { ClientStore } from "./data/store.js";
import { createServer } from "./server.js";

async function main(): Promise<void> {
  // Authenticate once at startup: a stdio server serves exactly one caller.
  const caller = resolveCaller(process.env.MCP_API_KEY, demoKeys);
  const audit = new AuditLogger(new FileSink(process.env.AUDIT_LOG_PATH ?? "./logs/audit.jsonl"));
  const server = createServer({ store: new ClientStore(seedClients), audit, caller });

  await server.connect(new StdioServerTransport());
  // stdout carries the protocol, so diagnostics go to stderr.
  console.error(`secure-advisor-mcp ready (tenant=${caller.tenantId}, role=${caller.role})`);
}

const exitCode = runCli(process.argv.slice(2), {
  out: (line) => console.log(line),
  err: (line) => console.error(line),
  env: process.env,
});

if (exitCode === undefined) {
  main().catch((err: unknown) => {
    console.error(err instanceof AuthError ? `auth failed: ${err.message}` : err);
    process.exit(1);
  });
} else {
  process.exitCode = exitCode;
}
