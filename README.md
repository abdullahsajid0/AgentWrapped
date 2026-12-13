# AgentWrapped 2026

> **Spotify Wrapped for your AI coding agents — 100% on-device.**

Turn your local **Claude Code**, **OpenAI Codex CLI**, **Google Antigravity**, **Cursor**, **Gemini CLI**, **Windsurf**, and **OpenCode** logs into crisp, shareable **2026 Year in Code** posters, 8-slide PDF decks, and carousel packs for **TikTok / Reels (9:16)**, **LinkedIn (4:5)**, and **X (16:9)**.

![Local-First](https://img.shields.io/badge/Privacy-100%25_Local_Scan-126E4D?style=flat-square)
![Agents](https://img.shields.io/badge/Supported_Agents-7_IDEs_%26_CLIs-1841C4?style=flat-square)
![Node](https://img.shields.io/badge/Node-%3E%3D22.5.0-171614?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-React_19_%2B_Express-57534E?style=flat-square)

**Repository:** [github.com/abdullahsajid0/AgentWrapped](https://github.com/abdullahsajid0/AgentWrapped)

---

## Why AgentWrapped?

- **Zero prompt or code uploads:** Local JSONL and SQLite logs are opened strictly read-only. Prompts, assistant messages, diffs, and API keys are discarded immediately in memory.
- **No manual screenshots or spreadsheets:** One terminal command scans all 7 coding agents, masks workspace names (`Project A`, `Project B`), saves `my-2026-wrapped.json`, and opens your interactive preview on `127.0.0.1`.
- **Built for sharing:** Export high-resolution single posters, full 8-slide PDF carousels (upload directly to LinkedIn as a swipeable document), or 8-slide `.zip` PNG packs with tailored captions.

---

## 30-Second Quick Start

### Option A: Zero-Install Terminal Scan (Recommended)

Run directly from GitHub (no clone or npm install required):

```bash
npx -y github:abdullahsajid0/AgentWrapped
```

Or via npm once published:

```bash
npx @abdullahsajid0/agent-wrap@latest
```

The scanner:
1. Reads your local 2026 agent logs strictly read-only.
2. Saves a sanitized `my-2026-wrapped.json` file to your Desktop (or current directory).
3. Starts an ephemeral preview server on `127.0.0.1` and opens your 2026 Wrapped in your browser.

### Option B: Web App Drag & Drop

Open the web app, copy the tailored CLI command if needed, or drag and drop `my-2026-wrapped.json` (or raw `.json` / `.jsonl` / `.csv` session files) directly into the Home studio. Everything parses in your browser.

> **Node.js note:** Node 20+ works for JSON/JSONL agents. **Node 22.5+** enables built-in `node:sqlite` for reading Google Antigravity `.db` and Cursor `state.vscdb` databases without native C++ build steps.

---

## Supported AI Coding Agents

| Agent | `--agents` ID | Default Local Log Path(s) | Accounting & Provenance |
| :--- | :--- | :--- | :--- |
| **Claude Code** | `claude-code` | `~/.claude/projects/`, `~/.config/claude/projects/`, desktop `local-agent-mode-sessions` | Exact tokens & cache (`fresh + cache_read + cache_creation`); deduplicates streamed chunks by `message.id` + `requestId` (notes 30-day CLI cleanup window) |
| **OpenAI Codex CLI** | `codex` | `~/.codex/sessions/`, `~/.codex/archived_sessions/` (`CODEX_HOME`) | Exact incremental deltas from cumulative totals; subtracts nested cached input tokens |
| **Google Antigravity** | `antigravity` | `~/.gemini/antigravity/conversations/*.db`, `antigravity-cli/conversations/*.db` | Pure-JS Protobuf decoder over read-only SQLite `.db` trajectories |
| **Cursor** | `cursor` | `.../Cursor/User/globalStorage/state.vscdb` | Read-only SQLite scan with WAL `immutable=1` fallback; `mixed` / `estimated` provenance excluded from cache hit rate |
| **Gemini CLI** | `gemini-cli` | `~/.gemini/tmp/` | Exact token & cache counts from local JSON/JSONL session logs |
| **Windsurf** | `windsurf` | `~/.codeium/windsurf/` | Estimated token counts from local JSON/JSONL logs |
| **OpenCode** | `opencode` | `~/.local/share/opencode/` | Exact token counts from local JSON/JSONL logs |

---

## What You Get

- **Studio Poster & 8-Slide Carousel Preview**
  - **4 Print Editions:** *Ultramarine* (`#1841C4`), *Sunprint* (`#F5B82E`), *Botanical* (`#124734`), and *Broadsheet* (`#FFFFFF`).
  - **3 Native Social Aspect Ratios:** **TikTok / Reels** (`9:16` · `1080×1920`), **LinkedIn Post** (`4:5` · `1080×1350`), and **X / Share Card** (`16:9` · `1200×630`).
  - **Deterministic Builder Grade & Usage Summary:** Computed locally (`S+` to `B+`) with telemetry-backed highlights (peak streak, after-hours cadence, cache reuse, and stack mix) plus official brand marks for every IDE.
- **One-Click Local Exports**
  - **Single Poster PNG & Card PDF** — High-res editorial card (or gallery-framed 1-page PDF) with your generative 24h × 12m risograph signature.
  - **Full 8-Slide Story PDF** — Gallery-framed 8-page deck ready to upload to LinkedIn as a swipeable Document Carousel.
  - **8-Slide Carousel PNG Pack (`.zip`)** — Individual PNGs (`01-scale.png` through `08-summary.png`) for TikTok Photo Mode, Instagram, or X threads.
  - **Dynamic Platform Captions** — Auto-generated copy tailored to your actual stack, top model, peak hour, and target platform (TikTok, LinkedIn, or X).
- **Interactive 8-Slide Story & Stack Comparison**
  - Keyboard (`←` / `→` / `Space`), touch-swipe, and auto-play walkthrough across Scale, Agents, 365-Day Heatmap, Circadian Rhythm, Models & Cache Economics, Tool DNA, Archetype, and Coverage Receipt.
  - **Compare Stack:** Side-by-side comparison against the built-in benchmark (`peer26a`) or any shared `/s/:slug` link.
  - **Optional Web Share Links:** Opt-in `POST /api/wraps` publishes a redacted summary (strict `4 KB` limit) with a dynamic `1200×630` SVG Open Graph card (`/api/og/:slug`) and instant revocation via `DELETE /api/wraps/:slug`.

---

## CLI Options Reference

```bash
# Scan only Claude Code + Codex CLI
npx -y github:abdullahsajid0/AgentWrapped --agents claude-code,codex

# Hide API-equivalent USD estimates & write JSON directly without opening a browser
npx -y github:abdullahsajid0/AgentWrapped --no-cost --out my-2026-wrapped.json
```

| Flag | Description | Default |
| :--- | :--- | :--- |
| `--year <YYYY>` | Target calendar year to aggregate | `2026` |
| `--agents <list>` | Comma-separated agent IDs (`claude-code,codex,antigravity,cursor,gemini-cli,windsurf,opencode`) | All 7 agents |
| `--since <YYYY-MM-DD>` | Custom start date filter | `<year>-01-01` |
| `--until <YYYY-MM-DD>` | Custom end date filter | `<year>-12-31` |
| `--no-redact` | Keep workspace folder basenames instead of `Project A`, `Project B` | Redacted |
| `--no-cost` | Hide API-equivalent USD estimates in the JSON and UI | Visible |
| `--out <path>` | Write sanitized JSON summary to `<path>` and exit | Desktop (`my-2026-wrapped.json`) |
| `--json` | Print sanitized JSON summary to stdout and exit | `false` |
| `--no-open` | Save the JSON summary without launching the local preview browser | Opens browser |
| `-h, --help` | Print CLI help and exit | — |

---

## Privacy & Security Architecture

1. **Read-only local scanning:** Log files and SQLite databases are opened read-only; no agent files or settings are modified.
2. **In-memory sanitization:** Prompts, chat transcripts, tool arguments, and source code diffs are never serialized into `my-2026-wrapped.json` or sent to the web UI.
3. **Loopback isolation:** When launched via the CLI, the preview server binds strictly to `127.0.0.1` on an OS-assigned ephemeral port, passes a random per-run hex token via URL fragment (`#token=...`), and verifies it with `crypto.timingSafeEqual`.
4. **Opt-in public links:** Publishing a `/s/:slug` summary is strictly opt-in, capped at `4 KB`, excludes workspace paths and prompts entirely, and returns a one-time `deleteToken` (stored as a SHA-256 hash) for immediate revocation.

---

## Production Deployment

AgentWrapped runs as a single Node.js + Express server serving the Vite-built frontend (`dist/`), dynamic Open Graph SVG endpoint (`/api/og/:slug`), and opt-in wrap share API (`/api/wraps`).

### 1. Build and Start

```bash
git clone https://github.com/abdullahsajid0/AgentWrapped.git
cd AgentWrapped
npm install
npm run build
npm start
```

### 2. Environment Variables

| Variable | Description | Default |
| :--- | :--- | :--- |
| `PORT` | HTTP listen port (`0.0.0.0`) | `3000` |
| `NODE_ENV` | Set to `production` when running `npm start` | `development` in `npm run dev` |
| `APP_URL` | Public base URL (e.g. `https://agentwrapped.example.com`) used to generate absolute `og:image` URLs on `/s/:slug` pages | Relative `/api/og/:slug` |

### 3. Hosting Notes (Railway, Render, Fly.io, VPS)

- **Build command:** `npm install && npm run build`
- **Start command:** `npm start`
- **Health check:** `GET /api/health` returns `200 OK` with `{ "ok": true, "wrapsCount": <number> }`.
- **Persistence:** Published `/s/:slug` snapshots are persisted in `.data/wraps.json` (up to 2,000 entries). Mount a persistent volume at `/app/.data` if you want shared links to survive container restarts.

---

## Local Development

```bash
git clone https://github.com/abdullahsajid0/AgentWrapped.git
cd AgentWrapped
npm install
npm run dev      # Start Vite + Express dev server on http://localhost:3000
npm run lint     # Type-check with TypeScript (tsc --noEmit)
npm test         # Run unit test suite (node:test via tsx)
npm run build    # Bundle CLI (bin/agent-wrapped.mjs) and web app (dist/)
```
