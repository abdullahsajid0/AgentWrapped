# AgentWrapped (`AgentPass 2026`)

A 100% local-first **2026 AI Agents Wrapped** & interactive **Developer Passport** for **Claude Code**, **OpenAI Codex CLI**, **Google Antigravity**, **Cursor**, **Gemini CLI**, **OpenCode**, and **Windsurf**.

All log parsing, token normalization, prompt-cache accounting, and archetype scoring happen strictly on your own machine — zero prompts, source code, diffs, or API keys are ever uploaded.

Repository: **[https://github.com/abdullahsajid0/AgentWrapped](https://github.com/abdullahsajid0/AgentWrapped)**

---

## Quick Start

### 1. Run in One Line (`npx` — macOS, Linux & Windows)
```bash
npx -y github:abdullahsajid0/AgentWrapped
```

That's it! It runs our bundled zero-dependency ESM scanner strictly read-only on your machine, discards prompts and source code, saves `my-2026-wrapped.json` to your Desktop (or current directory), and opens a local preview on `127.0.0.1`.

Useful flags:
```bash
npx -y github:abdullahsajid0/AgentWrapped --agents claude-code,codex,antigravity
npx -y github:abdullahsajid0/AgentWrapped --out my-2026-wrapped.json
npx -y github:abdullahsajid0/AgentWrapped --json
```

*(Node.js >= 22.5.0 enables built-in `node:sqlite` for Antigravity `.db` and Cursor `state.vscdb`; Node 20+ still scans JSON/JSONL logs cleanly.)*

### 2. Or Run From a Local Clone
```bash
git clone https://github.com/abdullahsajid0/AgentWrapped.git
cd AgentWrapped
npm install
npm run build
npm run scan
```

### 3. One-Prompt Agent Skill (`SKILL.md`)
Paste into **Claude Code**, **OpenAI Codex CLI**, **Google Antigravity**, or **Cursor**:
> Run my 2026 AI Agents Wrapped locally following https://github.com/abdullahsajid0/AgentWrapped/blob/main/SKILL.md (`npm run scan -- --year 2026 --redact`). Do not read or upload prompts or source code.

---

## Telemetry Accuracy & Metric Integrity

- **Claude Code (`~/.claude/projects/`)**: Deduplicates streamed turns by `message.id`, merges `tool_use` counts across chunks, handles `iterations[]` advisor records, and flags the default 30-day CLI cleanup window (`"cleanupPeriodDays": 365`).
- **OpenAI Codex CLI (`~/.codex/sessions/`)**: Computes incremental deltas from cumulative `total_token_usage`, handles rollbacks safely, and subtracts nested `cached_input_tokens` from fresh input.
- **Google Antigravity (`~/.gemini/antigravity/`)**: Pure-JS Protobuf wire decoder over read-only SQLite `.db` trajectories (with legacy encrypted `.pb` fallback).
- **Cursor (`state.vscdb`)**: Read-only SQLite reader with `immutable=1` WAL fallback and honest 3-tier token provenance (`exact` -> `mixed` -> `estimated`), cleanly excluded from the prompt-cache hit-rate denominator.
- **Data Coverage Receipt**: Every Wrapped ends with a monospace thermal audit receipt showing exact per-agent date windows, provenance quality, and caveats.
- **Opt-In Revocable Share Links**: Sharing uploads only a sanitized `< 4 KB` aggregate snapshot (`POST /api/wraps`), serves an immutable 1200×630 dynamic OG card (`GET /api/og/:slug`), supports Head-to-Head Compare (`/compare/:a/:b`), and supports instant permanent revocation (`DELETE /api/wraps/:slug`).

---

## Development & Tests

```bash
npm run dev      # Express API + Vite dev server on http://localhost:3000
npm test         # Run telemetry, parser, and analytics unit tests
npm run lint     # TypeScript typecheck (tsc --noEmit)
npm run build    # Production bundle
```
