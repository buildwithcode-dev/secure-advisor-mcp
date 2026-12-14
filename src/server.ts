import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { AuthError, ForbiddenError, requireScope, type CallerContext, type Scope } from "./auth/context.js";
import type { AuditLogger } from "./audit/logger.js";
import { NotFoundError, type ClientStore } from "./data/store.js";
import { maskClient } from "./security/masking.js";
import { summarizePortfolio } from "./tools/portfolio.js";
import { SERVER_NAME, SERVER_VERSION } from "./version.js";

export interface ServerDeps {
  store: ClientStore;
  audit: AuditLogger;
  caller: CallerContext;
}

interface ToolOutput {
  data: unknown;
  count?: number;
}

const json = (data: unknown): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
});

const failure = (message: string): CallToolResult => ({
  isError: true,
  content: [{ type: "text", text: message }],
});

export function createServer({ store, audit, caller }: ServerDeps): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

  /**
   * Every tool runs through this wrapper: scope check, handler, audit record.
   * Errors are mapped to safe messages; internals never reach the model.
   */
  function guarded<A>(tool: string, scope: Scope, handler: (args: A) => ToolOutput) {
    return async (args: A): Promise<CallToolResult> => {
      const started = performance.now();
      const elapsed = () => Math.round(performance.now() - started);
      try {
        requireScope(caller, scope);
        const { data, count } = handler(args);
        audit.record({ caller, tool, args, outcome: "allowed", resultCount: count, durationMs: elapsed() });
        return json(data);
      } catch (err) {
        const denied = err instanceof ForbiddenError || err instanceof AuthError;
        const known = denied || err instanceof NotFoundError;
        const reason = known ? (err as Error).message : "internal error";
        audit.record({ caller, tool, args, outcome: denied ? "denied" : "error", reason, durationMs: elapsed() });
        return failure(reason);
      }
    };
  }

  // Advisors are pinned to their own book of business; other roles see the tenant.
  const advisorFilter = caller.role === "advisor" ? caller.advisorId : undefined;

  const getVisibleClient = (clientId: string) => {
    const client = store.get(caller.tenantId, clientId);
    if (advisorFilter && client.advisorId !== advisorFilter) {
      throw new NotFoundError("client", clientId);
    }
    return client;
  };

  server.registerTool(
    "list_clients",
    {
      title: "List clients",
      description: "List the clients the caller is permitted to see, with masked contact details.",
      inputSchema: {
        limit: z.number().int().min(1).max(100).default(25).describe("Maximum clients to return"),
      },
      annotations: { readOnlyHint: true },
    },
    guarded("list_clients", "clients:read", ({ limit }: { limit: number }) => {
      const clients = store
        .list(caller.tenantId, { advisorId: advisorFilter })
        .slice(0, limit)
        .map((c) => {
          const m = maskClient(c, caller);
          return { clientId: m.clientId, fullName: m.fullName, email: m.email, riskProfile: m.riskProfile };
        });
      return { data: clients, count: clients.length };
    }),
  );

  server.registerTool(
    "get_client_profile",
    {
      title: "Get client profile",
      description: "Fetch one client's profile and accounts. PII is masked unless the caller holds pii:read.",
      inputSchema: { clientId: z.string().min(1).describe("Client id, e.g. cl_1001") },
      annotations: { readOnlyHint: true },
    },
    guarded("get_client_profile", "clients:read", ({ clientId }: { clientId: string }) => ({
      data: maskClient(getVisibleClient(clientId), caller),
      count: 1,
    })),
  );

  server.registerTool(
    "get_portfolio_summary",
    {
      title: "Get portfolio summary",
      description: "Total market value and asset-class allocation across all of a client's accounts.",
      inputSchema: { clientId: z.string().min(1).describe("Client id, e.g. cl_1001") },
      annotations: { readOnlyHint: true },
    },
    guarded("get_portfolio_summary", "portfolio:read", ({ clientId }: { clientId: string }) => ({
      data: summarizePortfolio(getVisibleClient(clientId)),
      count: 1,
    })),
  );

  server.registerTool(
    "search_clients",
    {
      title: "Search clients",
      description: "Search visible clients by name or planning notes.",
      inputSchema: { query: z.string().min(2).max(100).describe("Text to search for") },
      annotations: { readOnlyHint: true },
    },
    guarded("search_clients", "clients:read", ({ query }: { query: string }) => {
      const hits = store.search(caller.tenantId, query, advisorFilter).map((c) => ({
        clientId: c.clientId,
        fullName: c.fullName,
        riskProfile: c.riskProfile,
      }));
      return { data: hits, count: hits.length };
    }),
  );

  return server;
}
