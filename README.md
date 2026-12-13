# AgentWrapped 2026

Turn your local **Claude Code**, **OpenAI Codex CLI**, **Google Antigravity**, **Cursor**, **Gemini CLI**, **Windsurf**, and **OpenCode** logs into a clean, shareable **2026 Year in AI Coding** — built to post on **TikTok / Reels (9:16)**, **LinkedIn (4:5)**, and **X (16:9)**.

Everything runs **100% locally on your PC/Mac**. Prompts, source code, diffs, and API keys are never uploaded.

Repository: **[https://github.com/abdullahsajid0/AgentWrapped](https://github.com/abdullahsajid0/AgentWrapped)**

---

## Simple 3-Step Guide

### Step 1: Run one command in your terminal

Scan all 7 supported coding agents automatically:
```bash
npx agentpass@latest
```

Or run directly from this GitHub repository (no npm publish required):
```bash
npx -y github:abdullahsajid0/AgentWrapped
```

### Step 2: Tailor the command to the agents you actually use

Only scan specific agents:
```bash
# Claude Code + OpenAI Codex CLI only
npx agentpass@latest --agents claude-code,codex

# Google Antigravity + Cursor only
npx agentpass@latest --agents antigravity,cursor

# Hide API-equivalent spend & save JSON directly
npx agentpass@latest --no-cost --out my-2026-wrapped.json
```

Supported `--agents` IDs: `claude-code`, `codex`, `antigravity`, `cursor`, `gemini-cli`, `windsurf`, `opencode`.

*(Node.js 20+ works out of the box; Node.js 22.5+ enables built-in `node:sqlite` for Antigravity `.db` and Cursor `state.vscdb` logs.)*

### Step 3: Export as Single PNG, Full Story PDF, or Carousel Pack

1. Your scan opens automatically on `127.0.0.1` (and saves `my-2026-wrapped.json` on your Desktop so you can drop it into the web app anytime).
2. Type your own name and `@handle`, pick your aspect ratio (**TikTok 9:16**, **LinkedIn 4:5**, or **X 16:9**), and choose how to share:
   - **Single Poster PNG**: One print-edition summary card (**Ultramarine**, **Sunprint**, **Botanical**, or **Broadsheet**).
   - **Full 8-Slide Story PDF**: Upload directly to LinkedIn as a swipeable Document Carousel or keep as an archival 2026 deck.
   - **8-Slide Carousel PNG Pack (`.zip`)**: All 8 individual high-res PNG slides ready for TikTok Photo Mode, Instagram, or X threads.
3. Click **Copy Caption** for ready-to-post copy tailored to your platform.

---

## Privacy & Metric Accuracy

- **Read-Only Local Scan**: Opens local JSONL and SQLite logs strictly read-only without touching agent state.
- **Zero Prompt Uploads**: Prompts, code snippets, and tool arguments are dropped immediately in memory; workspace paths are masked as `Project A`, `Project B`.
- **Clean Accounting**:
  - **Claude Code (`~/.claude/projects/`)**: Deduplicates streamed turns by `message.id` and warns if the default 30-day CLI cleanup clipped older months.
  - **Codex CLI (`~/.codex/sessions/`)**: Computes exact incremental deltas from cumulative totals and subtracts nested cached tokens cleanly.
  - **Antigravity (`~/.gemini/antigravity/`)**: Pure-JS Protobuf decoder over read-only `.db` trajectories.
  - **Cursor (`state.vscdb`)**: Read-only SQLite scan with honest provenance (`exact` / `mixed` / `estimated`) excluded from the prompt-cache hit-rate denominator.

---

## Local Development

```bash
git clone https://github.com/abdullahsajid0/AgentWrapped.git
cd AgentWrapped
npm install
npm run dev      # Start local web app on http://localhost:3000
npm test         # Run unit tests
npm run build    # Bundle CLI + web app
```
