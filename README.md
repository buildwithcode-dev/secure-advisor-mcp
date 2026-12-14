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
├── index.ts            # entry point: CLI subcommands or the stdio server
├── cli.ts              # verify-audit and --help
├── server.ts           # MCP tools + the guarded() wrapper
├── auth/               # hashed API keys -> tenant, role, scopes; key registry loader
├── data/               # types, synthetic seed data, tenant-scoped store
├── security/masking.ts # role-aware PII masking
├── audit/              # hash-chained, PII-free audit log and verification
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

Requires Node.js 22 or later.

```bash
npm install
npm test          # 41 tests
npm run build
MCP_API_KEY=demo-advisor-key npm start
```

Without `MCP_KEYS_FILE` the server uses the built-in demo keys and warns on stderr.

### Key registry

For real deployments, list hashed keys in a JSON file and point `MCP_KEYS_FILE` at it.
Only SHA-256 hashes are accepted. A plaintext key in the file is rejected at startup.

```bash
printf %s "$NEW_KEY" | sha256sum   # hash a key without writing it to disk
```

```json
[
  {
    "keyHash": "<64-char lowercase sha256 hex>",
    "principalId": "user_adv_07",
    "tenantId": "tenant_acme",
    "role": "advisor",
    "advisorId": "adv_07",
    "scopes": ["clients:read", "portfolio:read"]
  }
]
```

The registry is validated before the server starts. Every record needs a known role and
at least one known scope. Unknown fields and duplicate hashes are rejected. Advisor keys
must set `advisorId`: without one, an advisor would see every client in the tenant.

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

Arguments are stored only as a hash, so the log never becomes a second copy of the PII.

The chain continues across restarts: a new process picks up from the last event in the
file. If the last line is corrupt, the server refuses to start rather than extend a
broken log.

Check a log from the command line:

```bash
npx secure-advisor-mcp verify-audit ./logs/audit.jsonl
# OK: 128 audit events in ./logs/audit.jsonl, hash chain intact
```

The exit code is `0` when the chain is intact, `1` when an event was edited, inserted or
deleted, and `2` for usage or read errors. That makes it usable in scheduled compliance
checks. In code, call `verifyChain()` or `verifyAuditFile()`.

## Design decisions

- **Authenticate once at startup.** A stdio server serves a single caller, so the key is resolved before any tool can run.
- **One wrapper for every tool.** Scope checks, error mapping and auditing live in `guarded()`, so a new tool can't forget them.
- **Safe error messages.** Only known errors (not found, forbidden) reach the model. Anything else becomes `internal error`.
- **Hashed keys, constant-time compare.** Plaintext keys are never held in memory after startup.
- **Fail closed on bad configuration.** An invalid key registry or a corrupt audit log stops startup instead of running in a weaker state.
- **Mask completely when in doubt.** A value too short to keep a visible tail is masked in full.

## Roadmap

- Streamable HTTP transport with OAuth 2.1 for multi-user deployments
- PostgreSQL store with row-level security
- Rate limiting per principal

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

MIT
