import type { AgentId, HolderProfile, ImportSource, SessionRecord } from '../../../core/models/domain';

export const DEFAULT_HOLDER_PROFILE: HolderProfile = {
  fullName: 'Aarav Menon',
  handle: 'aarav_builds',
  homeCity: 'Bengaluru, IN',
  countryCode: 'IND',
  primaryStack: 'TypeScript · Rust · Systems',
  callsign: 'Zero-Latency Architect',
  theme: 'navy',
};

interface SeedPattern {
  agent: AgentId;
  model: string;
  project: string;
  weight: number;
  baseInput: number;
  baseOutput: number;
  cacheRatio: number;
  reasoningRatio: number;
  baseTools: number;
}

const FULL_STACK_PATTERNS: SeedPattern[] = [
  {
    agent: 'antigravity',
    model: 'gemini-3.1-pro',
    project: 'atlas-query-engine',
    weight: 34,
    baseInput: 840_000,
    baseOutput: 128_000,
    cacheRatio: 0.68,
    reasoningRatio: 0.22,
    baseTools: 28,
  },
  {
    agent: 'codex',
    model: 'gpt-5.3-codex',
    project: 'ledger-runtime-rs',
    weight: 26,
    baseInput: 710_000,
    baseOutput: 112_000,
    cacheRatio: 0.61,
    reasoningRatio: 0.29,
    baseTools: 24,
  },
  {
    agent: 'claude-code',
    model: 'claude-opus-4.6',
    project: 'design-system-v4',
    weight: 19,
    baseInput: 690_000,
    baseOutput: 96_000,
    cacheRatio: 0.72,
    reasoningRatio: 0.16,
    baseTools: 31,
  },
  {
    agent: 'gemini-cli',
    model: 'gemini-3-flash',
    project: 'edge-sync-worker',
    weight: 12,
    baseInput: 520_000,
    baseOutput: 78_000,
    cacheRatio: 0.56,
    reasoningRatio: 0.11,
    baseTools: 16,
  },
  {
    agent: 'cursor',
    model: 'claude-sonnet-4.5',
    project: 'studio-mobile-kit',
    weight: 9,
    baseInput: 410_000,
    baseOutput: 68_000,
    cacheRatio: 0.48,
    reasoningRatio: 0.08,
    baseTools: 12,
  },
];

const ANTIGRAVITY_CODEX_PATTERNS: SeedPattern[] = [
  {
    agent: 'antigravity',
    model: 'gemini-3.1-pro',
    project: 'orbit-compiler',
    weight: 56,
    baseInput: 960_000,
    baseOutput: 145_000,
    cacheRatio: 0.71,
    reasoningRatio: 0.25,
    baseTools: 34,
  },
  {
    agent: 'codex',
    model: 'gpt-5.3-codex',
    project: 'sentinel-daemon',
    weight: 44,
    baseInput: 820_000,
    baseOutput: 124_000,
    cacheRatio: 0.63,
    reasoningRatio: 0.32,
    baseTools: 27,
  },
];

function deterministicRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function generateYearRecords(
  sourceId: string,
  patterns: SeedPattern[],
  seedOffset: number
): SessionRecord[] {
  const records: SessionRecord[] = [];
  const startMs = Date.UTC(2026, 0, 2);
  const dayMs = 86_400_000;
  const totalWeight = patterns.reduce((sum, p) => sum + p.weight, 0);

  // Build deterministic 345-day span through Dec 12, 2026
  for (let day = 0; day < 345; day++) {
    const r = deterministicRand(day + seedOffset * 101);

    // Create realistic high-momentum streaks (e.g. a 29-day streak in autumn & 21-day in spring)
    const inAutumnSprint = day >= 260 && day <= 288;
    const inSpringSprint = day >= 92 && day <= 112;
    const active = inAutumnSprint || inSpringSprint || r > 0.34;
    if (!active) continue;

    // 1 to 2 agent log entries on active days
    const entriesToday = r > 0.74 || inAutumnSprint ? 2 : 1;
    for (let slot = 0; slot < entriesToday; slot++) {
      const pickRoll = deterministicRand(day * 17 + slot * 31 + seedOffset) * totalWeight;
      let acc = 0;
      let chosen = patterns[0];
      for (const pat of patterns) {
        acc += pat.weight;
        if (pickRoll <= acc) {
          chosen = pat;
          break;
        }
      }

      const scale = 0.6 + deterministicRand(day * 13 + slot * 7 + seedOffset) * 1.15;
      // Late-evening & late-morning coding distribution (peak around 22:00)
      const hourRoll = deterministicRand(day * 23 + slot * 19 + seedOffset);
      const hour =
        hourRoll < 0.38
          ? 21 + Math.floor(hourRoll * 8) // 21:00 - 23:00
          : hourRoll < 0.68
            ? 10 + Math.floor((hourRoll - 0.38) * 20) // 10:00 - 15:00
            : 16 + Math.floor((hourRoll - 0.68) * 15); // 16:00 - 20:00

      const dateObj = new Date(startMs + day * dayMs);
      dateObj.setUTCHours(hour % 24, Math.floor(deterministicRand(day + slot) * 55), 0, 0);

      // Autumn surge gives realistic year-end ramp
      const monthBoost = day > 240 ? 1.24 : day > 150 ? 1.08 : 0.92;
      const inputTokens = Math.round(chosen.baseInput * scale * monthBoost);
      const outputTokens = Math.round(chosen.baseOutput * scale * monthBoost);
      const cachedTokens = Math.min(
        inputTokens,
        Math.max(0, Math.round(inputTokens * (chosen.cacheRatio + (r - 0.5) * 0.12)))
      );
      const cacheCreationTokens = Math.min(
        Math.max(0, inputTokens - cachedTokens),
        Math.round(inputTokens * 0.11)
      );
      const reasoningTokens = Math.round(outputTokens * chosen.reasoningRatio * 2.1);

      records.push({
        id: `${sourceId}-${day}-${slot}`,
        sourceId,
        agent: chosen.agent,
        model: chosen.model,
        timestamp: dateObj.toISOString(),
        inputTokens,
        outputTokens,
        cachedTokens,
        cacheCreationTokens,
        reasoningTokens,
        sessions: 1 + (r > 0.8 ? 1 : 0),
        toolCalls: Math.max(2, Math.round(chosen.baseTools * scale)),
        project: chosen.project,
      });
    }
  }

  return records;
}

export function createDemoBundle(preset: 'multi-agent' | 'antigravity-codex'): {
  source: ImportSource;
  records: SessionRecord[];
} {
  if (preset === 'antigravity-codex') {
    const sourceId = 'demo-agv-codex-2026';
    const records = generateYearRecords(sourceId, ANTIGRAVITY_CODEX_PATTERNS, 7);
    return {
      source: {
        id: sourceId,
        name: 'Sample 2026 — Antigravity & Codex Duo',
        format: 'Curated Sample Dataset',
        importedAt: '2026-12-13T00:00:00.000Z',
        recordCount: records.length,
        enabled: true,
        kind: 'demo',
      },
      records,
    };
  }

  const sourceId = 'demo-multi-agent-2026';
  const records = generateYearRecords(sourceId, FULL_STACK_PATTERNS, 3);
  return {
    source: {
      id: sourceId,
      name: 'Sample 2026 — Five-Agent Builder Archive',
      format: 'Curated Sample Dataset',
      importedAt: '2026-12-13T00:00:00.000Z',
      recordCount: records.length,
      enabled: true,
      kind: 'demo',
    },
    records,
  };
}
