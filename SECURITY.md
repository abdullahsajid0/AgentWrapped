# Security & Privacy Policy

## Local-First Privacy Guarantees

AgentWrapped is designed so your raw coding agent telemetry stays on your machine:

- **Read-only local scans:** CLI adapters open JSONL and SQLite files strictly read-only without modifying agent state.
- **In-memory sanitization:** Prompts, chat transcripts, diffs, API keys, and tool arguments are discarded immediately in memory and never written to `my-2026-wrapped.json`.
- **Loopback isolation:** The local preview server binds strictly to `127.0.0.1` on an OS-assigned port, using a per-run random hex token verified with `crypto.timingSafeEqual`.
- **Opt-in public links:** Publishing a `/s/:slug` summary is strictly opt-in, capped at `4 KB`, excludes workspace names and prompts, and returns a one-time `deleteToken` for instant revocation.

## Reporting a Vulnerability

If you discover a security vulnerability (such as a path traversal, XSS, or unintended data exposure):

1. **Do not** open a public GitHub issue with exploit details.
2. Report it privately via [GitHub Security Advisories](https://github.com/abdullahsajid0/AgentWrapped/security/advisories/new) on this repository.
3. Include steps to reproduce, affected files, and impact. We will acknowledge reports promptly and release a fix as soon as possible.
