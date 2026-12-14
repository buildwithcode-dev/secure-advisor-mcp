import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { AuditLogger, MemorySink, type AuditEvent } from "../src/audit/logger.js";
import { resolveCaller } from "../src/auth/context.js";
import { demoKeys } from "../src/auth/keys.js";
import { seedClients } from "../src/data/seed.js";
import { ClientStore } from "../src/data/store.js";
import { readFileSync } from "node:fs";
import { createServer } from "../src/server.js";

/** Spin up the real server and a real MCP client, connected in memory. */
async function connect(apiKey: string) {
  const sink = new MemorySink();
  const server = createServer({
    store: new ClientStore(seedClients),
    audit: new AuditLogger(sink),
    caller: resolveCaller(apiKey, demoKeys),
  });
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const res = await client.callTool({ name, arguments: args });
    const text = (res.content as { type: string; text: string }[])[0]!.text;
    return { isError: res.isError === true, text, data: res.isError ? undefined : JSON.parse(text) };
  };
  const events = () => sink.lines.map((l) => JSON.parse(l) as AuditEvent);
  return { client, call, events };
}

describe("MCP server", () => {
  it("reports the package name and version to clients", async () => {
    const { client } = await connect("demo-advisor-key");
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(client.getServerVersion()).toMatchObject({ name: pkg.name, version: pkg.version });
  });

  it("lists the four tools", async () => {
    const { client } = await connect("demo-advisor-key");
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "get_client_profile",
      "get_portfolio_summary",
      "list_clients",
      "search_clients",
    ]);
  });

  it("scopes an advisor to their own clients", async () => {
    const { call } = await connect("demo-advisor-key");
    const res = await call("list_clients");
    expect(res.data.map((c: { clientId: string }) => c.clientId)).toEqual(["cl_1001"]);

    const other = await call("get_client_profile", { clientId: "cl_1002" });
    expect(other.isError).toBe(true);
    expect(other.text).toBe("client not found: cl_1002");
  });

  it("masks PII for advisors but not for compliance", async () => {
    const advisor = await connect("demo-advisor-key");
    const masked = await advisor.call("get_client_profile", { clientId: "cl_1001" });
    expect(masked.data.ssn).toBe("***-**-3456");

    const compliance = await connect("demo-compliance-key");
    const full = await compliance.call("get_client_profile", { clientId: "cl_1001" });
    expect(full.data.ssn).toBe("900-12-3456");
  });

  it("never crosses tenants", async () => {
    const { call } = await connect("demo-assistant-key");
    const res = await call("get_client_profile", { clientId: "cl_1001" });
    expect(res.isError).toBe(true);
  });

  it("denies a tool the caller has no scope for, and audits it", async () => {
    const { call, events } = await connect("demo-assistant-key");
    const res = await call("get_portfolio_summary", { clientId: "cl_2001" });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("portfolio:read");
    expect(events().at(-1)).toMatchObject({ tool: "get_portfolio_summary", outcome: "denied" });
  });

  it("writes one audit event per call", async () => {
    const { call, events } = await connect("demo-advisor-key");
    await call("list_clients");
    await call("search_clients", { query: "college" });
    await call("get_portfolio_summary", { clientId: "cl_1001" });
    expect(events().map((e) => [e.tool, e.outcome])).toEqual([
      ["list_clients", "allowed"],
      ["search_clients", "allowed"],
      ["get_portfolio_summary", "allowed"],
    ]);
  });
});
