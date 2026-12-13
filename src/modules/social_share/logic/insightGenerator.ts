import type { AggregatedStats } from '../../../core/models/domain';
import type { IntegrityReport } from '../../../core/telemetry';
import {
  formatCompactTokens,
  formatCurrencyUsd,
  formatExactNumber,
  formatPercent,
} from '../../../core/utils/formatters';

export type BuilderGrade = 'S+' | 'S' | 'A+' | 'A' | 'B+';

export interface WrappedInsights {
  readonly editionMasthead: string;
  readonly builderGrade: BuilderGrade;
  readonly gradeLabel: string;
  readonly gradeSummary: string;
  readonly memeLines: readonly string[];
  readonly heroSentence: string;
  readonly cadenceSentence: string;
  readonly stackSentence: string;
  readonly efficiencySentence: string;
  readonly estimatedLinesOfCode: number;
  readonly weekendSharePct: number;
  readonly peakRhythmTag: string;
}

/**
 * Computes a deterministic developer grade, witty telemetry-backed meme lines,
 * and extra personal stats from local agent logs. Pure function — zero UI imports.
 */
export function buildWrappedInsights(
  stats: AggregatedStats,
  integrity: IntegrityReport,
  hideCosts: boolean
): WrappedInsights {
  const activeDays = Math.max(1, integrity.deduplicatedActiveDays);
  const novelCount = Math.max(1, Math.round(stats.totalTokens / 115_000));
  const estimatedLinesOfCode = Math.max(
    1,
    Math.round(stats.outputTokens / 14)
  );

  // Weekend shipping ratio
  let weekendTokens = 0;
  let totalDailyTokens = 0;
  for (const [iso, day] of Object.entries(stats.dailyMap)) {
    const dt = new Date(`${iso}T00:00:00Z`);
    const dow = dt.getUTCDay();
    totalDailyTokens += day.totalTokens;
    if (dow === 0 || dow === 6) weekendTokens += day.totalTokens;
  }
  const weekendSharePct =
    totalDailyTokens > 0 ? Math.round((weekendTokens / totalDailyTokens) * 100) : 0;

  // Compute deterministic Builder Grade (S+, S, A+, A, B+)
  const score =
    Math.min(40, (activeDays / 220) * 40) +
    Math.min(25, (stats.longestStreakDays / 25) * 25) +
    Math.min(20, (integrity.cleanCacheHitRatePct / 70) * 20) +
    Math.min(15, (stats.totalTokens / 150_000_000) * 15);

  let builderGrade: BuilderGrade = 'B+';
  let gradeLabel = 'Rising Agent Dev';
  if (score >= 86) {
    builderGrade = 'S+';
    gradeLabel = 'Certified Context Legend';
  } else if (score >= 72) {
    builderGrade = 'S';
    gradeLabel = 'Relentless Shipper';
  } else if (score >= 56) {
    builderGrade = 'A+';
    gradeLabel = 'High-Signal Architect';
  } else if (score >= 38) {
    builderGrade = 'A';
    gradeLabel = 'Steady Co-Pilot';
  }

  const gradeSummary = `Grade ${builderGrade} · ${gradeLabel}`;

  // Lead agent and peak hour context
  const lead = stats.agents[0];
  const agentCount = stats.agents.length;
  const peakHour = stats.peakHour;
  const isNight = peakHour >= 21 || peakHour <= 4;
  const isEarly = peakHour >= 5 && peakHour <= 9;
  const peakRhythmTag = isNight
    ? 'After-Hours Shipper'
    : isEarly
    ? 'Dawn Sprint Builder'
    : 'Daylight Flow';

  const locShort = formatCompactTokens(estimatedLinesOfCode);
  const cachePct = Math.round(integrity.cleanCacheHitRatePct);

  // 5 personalized, witty / meme developer lines derived directly from user telemetry
  const memeLines: string[] = [
    `Your agents wrote ~${locShort} lines of code. Your keyboard mostly supervised.`,
    isNight
      ? `Peak velocity at ${stats.peakHourLabel}. Sleep is just uncached latency.`
      : isEarly
      ? `Shipping at ${stats.peakHourLabel} before Slack even wakes up.`
      : `Peak flow at ${stats.peakHourLabel}. Zero 3AM panic, pure merged PRs.`,
    agentCount >= 3 && lead
      ? `${agentCount} coding agents in rotation, led by ${lead.label}. Zero loyalty, maximum shipping.`
      : lead
      ? `${lead.label} carried ${Math.round(lead.sharePct)}% of your year. True ride-or-die.`
      : `${formatCompactTokens(stats.totalTokens)} tokens shipped — still zero comments in main.ts.`,
    cachePct >= 50
      ? `${cachePct}% prompt cache hit rate — your context window basically pays rent.`
      : `${formatExactNumber(novelCount)} paperback novels of tokens. Still no README updated.`,
    stats.longestStreakDays >= 7
      ? `${stats.longestStreakDays}-day coding streak. Even your git graph needs a vacation.`
      : `${activeDays} active days in 2026 — Grade ${builderGrade} energy, zero burnout.`,
  ];

  const heroSentence = `You paired through ${formatCompactTokens(stats.totalTokens)} tokens — roughly ${formatExactNumber(novelCount)} paperback novels of code across ${activeDays} active days.`;

  const cadenceSentence = isNight
    ? `While most engineers logged off, you hit peak velocity at ${stats.peakHourLabel}.`
    : isEarly
    ? `First to the terminal — your sharpest coding sprints peaked at ${stats.peakHourLabel}.`
    : `Steady daylight flow: your busiest agent sessions peaked right at ${stats.peakHourLabel}.`;

  const stackSentence =
    agentCount === 0
      ? 'Ready to scan your local AI coding agents.'
      : agentCount === 1 && lead
      ? `Deep specialist: ${lead.label} carried ${Math.round(lead.sharePct)}% of your 2026 output.`
      : lead
      ? `Multi-IDE conductor: ${agentCount} coding agents in rotation, led by ${lead.label} (${Math.round(lead.sharePct)}%).`
      : `${agentCount} coding agents active in 2026.`;

  const cachedSavingsUsd =
    integrity.totalApiEquivalentUsd > 0 && integrity.cleanCacheHitRatePct > 0
      ? integrity.totalApiEquivalentUsd * (integrity.cleanCacheHitRatePct / 100) * 0.75
      : 0;

  const efficiencySentence = hideCosts
    ? `${formatPercent(integrity.cleanCacheHitRatePct)} prompt cache reuse across ~${locShort} lines generated.`
    : cachedSavingsUsd >= 1
    ? `${formatPercent(integrity.cleanCacheHitRatePct)} cache hit rate — saving ~${formatCurrencyUsd(cachedSavingsUsd)} in context reuse.`
    : `${formatPercent(integrity.cleanCacheHitRatePct)} cache hit rate across ~${locShort} lines generated.`;

  return {
    editionMasthead: '2026 Year in Code',
    builderGrade,
    gradeLabel,
    gradeSummary,
    memeLines,
    heroSentence,
    cadenceSentence,
    stackSentence,
    efficiencySentence,
    estimatedLinesOfCode,
    weekendSharePct,
    peakRhythmTag,
  };
}
