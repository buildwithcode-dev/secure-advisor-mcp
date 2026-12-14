# secure-advisor-mcp

![CI](https://github.com/buildwithcode-dev/secure-advisor-mcp/actions/workflows/ci.yml/badge.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

A [Model Context Protocol](https://modelcontextprotocol.io) server that lets AI assistants such as Claude read sensitive client data **safely**: every request is scoped to one tenant, personal data is masked by role, and every tool call lands in a tamper-evident audit log.

The domain is a financial-advisory firm, and all data is synthetic. The patterns apply to any regulated data you want to put in front of an LLM.

## Why this exists

Connecting an LLM to real data raises three questions that a plain API wrapper doesn't answer:

| Question | How this server answers it |
| --- | --- |
| Can the model see another customer's data? | No. The store has no unscoped read, and a cross-tenant id gets the same "not found" as a missing one. |
| Does raw PII end up in the model's context? | Only for callers with the `pii:read` scope. Everyone else gets masked SSNs, birth dates, emails, phones and account numbers. |
| Can we prove who saw what? | Yes. Each call writes a hash-chained JSON Lines event, and editing or deleting a line breaks the chain. |

## Architecture

```mermaid
flowchart LR
    A[MCP client<br/>Claude Desktop, IDE] -- stdio --> B[Guarded tool wrapper]
    B --> C{Scope check}
    C -- denied --> F[Audit log]
    C -- allowed --> D[Tenant-scoped store]
    D --> E[Field masking]
    E --> F
    F --> A
```

```
src/
├── index.ts            # stdio entry point; authenticates once at startup
├── server.ts           # MCP tools + the guarded() wrapper
├── auth/               # hashed API keys -> tenant, role, scopes
├── data/               # types, synthetic seed data, tenant-scoped store
├── security/masking.ts # role-aware PII masking
├── audit/logger.ts     # hash-chained, PII-free audit log
└── tools/portfolio.ts  # allocation maths
test/                   # unit tests + full MCP client/server tests
```

## Tools

| Tool | Scope | Description |
| --- | --- | --- |
| `list_clients` | `clients:read` | Clients the caller may see, with masked contact details |
| `get_client_profile` | `clients:read` | One client's profile and accounts |
| `get_portfolio_summary` | `portfolio:read` | Total value and asset-class allocation |
| `search_clients` | `clients:read` | Search by name or planning notes |

All tools are read-only and advertise `readOnlyHint`.

## Roles in the demo

| API key | Role | Sees |
| --- | --- | --- |
| `demo-advisor-key` | advisor | Only their own clients, PII masked |
| `demo-compliance-key` | compliance | Whole tenant, PII unmasked |
| `demo-assistant-key` | assistant | Another tenant, no portfolio access |

## Getting started

Requires Node.js 20 or later.

```bash
npm install
npm test          # 17 tests
npm run build
MCP_API_KEY=demo-advisor-key npm start
```

### Use it from Claude Desktop

Add this to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "secure-advisor": {
      "command": "node",
      "args": ["/absolute/path/to/secure-advisor-mcp/dist/index.js"],
      "env": { "MCP_API_KEY": "demo-advisor-key" }
    }
  }
}
```

Then ask things like *"Summarize Avery Collins's portfolio allocation."*

### Docker

```bash
docker build -t secure-advisor-mcp .
docker run -i --rm -e MCP_API_KEY=demo-advisor-key secure-advisor-mcp
```

## Audit log

Each line in `logs/audit.jsonl` looks like this:

```json
{
  "timestamp": "2026-12-14T01:19:27.996Z",
  "principalId": "user_adv_01",
  "tenantId": "tenant_northwind",
  "tool": "get_portfolio_summary",
  "argsHash": "eaf6087…",
  "outcome": "allowed",
  "durationMs": 1,
  "prevHash": "0000…",
  "hash": "3b1c…"
}
```

Arguments are stored only as a hash, so the log never becomes a second copy of the PII. Run `verifyChain()` to find the first tampered event.

## Design decisions

- **Authenticate once at startup.** A stdio server serves a single caller, so the key is resolved before any tool can run.
- **One wrapper for every tool.** Scope checks, error mapping and auditing live in `guarded()`, so a new tool can't forget them.
- **Safe error messages.** Only known errors (not found, forbidden) reach the model. Anything else becomes `internal error`.
- **Hashed keys, constant-time compare.** Plaintext keys are never held in memory after startup.

## Roadmap

- Streamable HTTP transport with OAuth 2.1 for multi-user deployments
- PostgreSQL store with row-level security
- Rate limiting per principal

## License

MIT
