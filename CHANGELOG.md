# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-13

### Added

- `verify-audit [path]` CLI subcommand that checks an audit log's hash chain and
  reports the first broken line. Exit codes: 0 intact, 1 tampered, 2 error.
- `--help` CLI flag.
- `MCP_KEYS_FILE`: load hashed API keys from a JSON registry validated with zod.
  Plaintext keys, unknown roles, scopes or fields, duplicate hashes, and advisor keys
  without an `advisorId` are rejected.
- CI builds the Docker image and smoke-tests its entrypoint; Dependabot for npm and
  GitHub Actions.

### Fixed

- `maskTail` returned values no longer than the visible tail (and any value when
  `visible` was 0) unmasked. Such values are now masked in full.
- The audit hash chain restarted from genesis on every process start, so a log
  appended across restarts failed verification. The logger now continues from the
  last stored event and refuses to extend a log whose last line is corrupt.

### Changed

- `serverInfo` reports the name and version from `package.json` instead of a
  hard-coded string.
- Minimum Node.js version raised to 22 (Node 20 is end-of-life); CI tests Node 22 and 24.

## [0.1.0] - 2026-12-13

### Added

- MCP server over stdio with `list_clients`, `get_client_profile`,
  `get_portfolio_summary` and `search_clients`.
- API-key authentication resolving tenant, role and scopes from hashed keys.
- Tenant-scoped client store with synthetic seed data.
- Role-aware field-level PII masking.
- Hash-chained, append-only audit log that stores arguments only as hashes.
- Vitest unit and end-to-end MCP tests, GitHub Actions CI and a multi-stage Dockerfile.

[Unreleased]: https://github.com/buildwithcode-dev/secure-advisor-mcp/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/buildwithcode-dev/secure-advisor-mcp/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/buildwithcode-dev/secure-advisor-mcp/releases/tag/v0.1.0
