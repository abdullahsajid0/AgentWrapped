# Contributing to AgentWrapped

Thank you for helping improve **AgentWrapped 2026**!

## Local Setup

```bash
git clone https://github.com/abdullahsajid0/AgentWrapped.git
cd AgentWrapped
npm install
npm run dev
```

Before opening a pull request, make sure all checks pass:

```bash
npm run lint
npm test
npm run build
```

## Adding a New AI Coding Agent

1. **Register the agent ID & metadata** in `src/core/models/domain.ts` (`AgentId`, `AGENT_CATALOG`) and `src/modules/log_ingestion/logic/collectorScript.ts` (`SCANNABLE_AGENTS`).
2. **Add the official 24×24 SVG icon path** in `src/core/ui/AgentIcons.tsx` (`AGENT_SVG_PATHS`, `AGENT_BRAND_COLOR`).
3. **Implement a read-only local adapter** in `cli/adapters.ts` (and `src/core/telemetry/normalizer.ts` if custom parsing is needed).
   - Never serialize prompts, assistant replies, source code diffs, or tool arguments.
   - Respect `--since`, `--until`, and `--no-redact` (`ProjectRedactor`).
   - Add unit tests covering deduplication, cache-token accounting, and edge cases.

## Pull Request Guidelines

- Keep changes focused and well-scoped.
- Do not commit `.env`, `.data/`, `dist/`, or personal telemetry logs.
- Include test coverage for new parsers or analytics logic.
