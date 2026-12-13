import type { AggregatedStats } from '../../../core/models/domain';
import type { IntegrityReport } from '../../../core/telemetry';
import { cleanModelDisplayName } from '../../../core/telemetry';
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
  /** Primary usage-derived summary line shown automatically on the Wrapped poster */
  readonly usageSummaryLine: string;
  /** Telemetry-backed usage highlights (kept compatible with tests) */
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
 * Computes a deterministic developer grade and authentic telemetry-backed
 * usage highlights directly from local agent logs. Pure function — zero UI imports.
 */
export function buildWrappedInsights(
  stats: AggregatedStats,
  integrity: IntegrityReport,
  hideCosts: boolean
): WrappedInsights {
  const activeDays = Math.max(1, integrity.deduplicatedActiveDays);
  const novelCount = Math.max(1, Math.round(stats.totalTokens / 115_000));
  const estimatedLinesOfCode = Math.max(1, Math.round(stats.outputTokens / 14));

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

  // Lead agent, top model, and peak hour context
  const lead = stats.agents[0];
  const topModel = stats.models[0] ? cleanModelDisplayName(stats.models[0].model) : null;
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

  // 5 authentic, usage-driven telemetry statements (zero generic jokes)
  const memeLines: string[] = [
    lead
      ? `~${locShort} lines of code generated across ${activeDays} active days, led by ${lead.label} (${Math.round(lead.sharePct)}%).`
      : `~${locShort} lines of code generated across ${activeDays} active days in 2026.`,
    isNight
      ? `Peak velocity hit at ${stats.peakHourLabel} — ${Math.round(integrity.midnightSharePct)}% of your sessions ran after hours.`
      : isEarly
      ? `Early-morning builder: peak output hit at ${stats.peakHourLabel} across ${activeDays} active days.`
      : `Focused daylight rhythm peaking at ${stats.peakHourLabel}, with ${weekendSharePct}% of tokens shipped on weekends.`,
    agentCount >= 3 && lead
      ? `${agentCount} coding agents in rotation — ${lead.label} carried ${Math.round(lead.sharePct)}%${topModel ? ` on ${topModel}` : ''}.`
      : lead
      ? `${lead.label} powered ${Math.round(lead.sharePct)}% of your 2026 output${topModel ? `, anchored by ${topModel}` : ''}.`
      : `${formatCompactTokens(stats.totalTokens)} tokens processed across ${stats.totalSessions.toLocaleString('en-US')} sessions.`,
    cachePct >= 50
      ? `${formatPercent(integrity.cleanCacheHitRatePct)} prompt cache reuse across ${formatExactNumber(novelCount)} novels of context.`
      : `${formatExactNumber(novelCount)} novels worth of context processed across ${stats.totalSessions.toLocaleString('en-US')} sessions.`,
    stats.longestStreakDays >= 7
      ? `${stats.longestStreakDays}-day peak streak with ${stats.busiestMonth ? `${stats.busiestMonth.label} as your busiest month` : `${activeDays} active days`}.`
      : `${activeDays} active days in 2026 — ${stats.totalToolCalls.toLocaleString('en-US')} autonomous tool actions logged.`,
  ];

  // Dynamically pick the single sharpest usage-derived summary line for the Wrapped card
  let usageSummaryLine = memeLines[0];
  if (stats.longestStreakDays >= 21 && lead) {
    usageSummaryLine = `${stats.longestStreakDays}-day peak streak across ${activeDays} active days, led by ${lead.label} (${Math.round(lead.sharePct)}%).`;
  } else if (isNight && integrity.midnightSharePct >= 28) {
    usageSummaryLine = `After-hours flow peaking at ${stats.peakHourLabel} — ~${locShort} lines of code across ${activeDays} days.`;
  } else if (cachePct >= 65 && topModel) {
    usageSummaryLine = `${formatPercent(integrity.cleanCacheHitRatePct)} cache reuse on ${topModel} — ~${locShort} lines of code shipped.`;
  } else if (agentCount >= 3 && lead) {
    usageSummaryLine = `${agentCount} agents in rotation, led by ${lead.label} (${Math.round(lead.sharePct)}%) · peak flow at ${stats.peakHourLabel}.`;
  }

  const heroSentence = `${formatCompactTokens(stats.totalTokens)} tokens across ${activeDays} active days — roughly ${formatExactNumber(novelCount)} books of context processed locally.`;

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
    usageSummaryLine,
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
