---
name: ai-agents-wrapped
description: >-
  Runs a 100% local, read-only scan of your 2026 AI coding agent telemetry
  (Claude Code, OpenAI Codex CLI, Google Antigravity, Cursor) and opens your
  interactive AgentPass 2026 Wrapped story on 127.0.0.1 without uploading any
  prompts, source code, or secrets.
---

# AgentWrapped (`AgentPass 2026`) — Local AI Agents Wrapped Skill

Repository: https://github.com/abdullahsajid0/AgentWrapped

When the user asks to generate their **2026 AI Agents Wrapped** or **AgentPass 2026**:

1. **Strict Privacy Boundary**: Never read, print, summarize, or upload raw user prompts, assistant messages, API keys, or source diffs. Only invoke the read-only local scanner.
2. **Run the Zero-Upload 1-Line Local Scanner**:
   ```bash
   npx -y github:abdullahsajid0/AgentWrapped
   ```
   - Or export directly to a specific file without opening a browser:
     ```bash
     npx -y github:abdullahsajid0/AgentWrapped --out my-2026-wrapped.json
     ```
3. **Supported Flags**:
   - `--year 2026` — Filter events to the target calendar year.
   - `--no-redact` — Keep workspace folder basenames unmasked instead of `Project A`, `Project B`.
   - `--no-cost` — Hide API-equivalent USD values in the preview.
   - `--json` — Print the sanitized JSON summary directly to stdout.
4. **Data Coverage Notes**:
   - **Claude Code**: Deduplicates streamed turns by `message.id`. Note that Claude Code CLI auto-deletes transcripts older than 30 days by default (`"cleanupPeriodDays": 365` in `~/.claude/settings.json` preserves full-year history).
   - **OpenAI Codex CLI**: Computes incremental deltas from cumulative `total_token_usage` and subtracts nested `cached_input_tokens` from fresh input.
   - **Google Antigravity**: Reads SQLite `.db` Protobuf trajectories read-only.
   - **Cursor**: Opens `state.vscdb` read-only with WAL `immutable=1` fallback and transparently marks `mixed` / `estimated` token provenance.
