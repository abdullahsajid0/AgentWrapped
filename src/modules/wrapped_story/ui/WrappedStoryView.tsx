import { useEffect, useState } from 'react';
import {
  AGENT_CATALOG,
  type AggregatedStats,
  type HolderProfile,
} from '../../../core/models/domain';
import {
  formatCompactTokens,
  formatCurrencyUsd,
  formatExactNumber,
  formatShortDate,
} from '../../../core/utils/formatters';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Download,
  BookOpen,
  Eye,
  EyeOff,
} from 'lucide-react';

interface WrappedStoryViewProps {
  profile: HolderProfile;
  stats: AggregatedStats;
  hideCosts: boolean;
  onToggleHideCosts: () => void;
  onOpenPassport: () => void;
  onOpenExport: () => void;
  onGoToImport: () => void;
}

export function WrappedStoryView({
  profile,
  stats,
  hideCosts,
  onToggleHideCosts,
  onOpenPassport,
  onOpenExport,
  onGoToImport,
}: WrappedStoryViewProps) {
  const [chapterIndex, setChapterIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);

  const totalChapters = 7;

  useEffect(() => {
    if (!autoPlay) return;
    const timer = window.setInterval(() => {
      setChapterIndex((prev) => (prev + 1 < totalChapters ? prev + 1 : 0));
    }, 5500);
    return () => window.clearInterval(timer);
  }, [autoPlay]);

  if (stats.recordCount === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h2 className="font-serif text-3xl font-medium text-[#181715]">
          Your 2026 Agent Wrapped awaits your logs.
        </h2>
        <p className="mt-3 text-sm text-stone-600">
          Add your 2026 coding agent activity in 3 simple steps to walk through your interactive
          7-chapter year in review.
        </p>
        <button
          type="button"
          onClick={onGoToImport}
          className="mt-6 rounded-md bg-[#1B365D] px-5 py-2.5 text-sm font-semibold text-[#F7F4EE] hover:bg-[#122644]"
        >
          Add Your 2026 Data
        </button>
      </div>
    );
  }

  const topAgent = stats.agents[0];
  const topModels = stats.models.slice(0, 4);
  const topProjects = stats.projects.slice(0, 4);
  const maxMonthly = Math.max(1, ...stats.monthly.map((m) => m.totalTokens));
  const maxHourly = Math.max(1, ...stats.hourly.map((h) => h.totalTokens));

  const chapterTitles = [
    '01. Volume',
    '02. Co-Pilot',
    '03. Models',
    '04. Cache & Cost',
    '05. 5h Sprints',
    '06. Workspaces',
    '07. Archetype',
  ];

  const uncachedInput = Math.max(0, stats.inputTokens - stats.cachedTokens - stats.cacheCreationTokens);
  const cacheBarTotal = Math.max(1, stats.inputTokens);
  const cacheReadPct = (stats.cachedTokens / cacheBarTotal) * 100;
  const cacheWritePct = (stats.cacheCreationTokens / cacheBarTotal) * 100;
  const freshInputPct = (uncachedInput / cacheBarTotal) * 100;

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Chapter Progress Bar */}
      <div className="mb-5 flex items-center gap-1.5" aria-label="Wrapped chapter progress">
        {chapterTitles.map((title, idx) => (
          <button
            key={title}
            type="button"
            onClick={() => setChapterIndex(idx)}
            aria-label={`Jump to chapter ${title}`}
            className="group flex-1 py-2 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
          >
            <div
              className={`h-1.5 w-full rounded-full transition-colors ${
                idx <= chapterIndex ? 'bg-[#1B365D]' : 'bg-stone-300 group-hover:bg-stone-400'
              }`}
            />
          </button>
        ))}
      </div>

      {/* Main Visual Editorial Wrapped Card */}
      <div className="relative overflow-hidden rounded-xl border border-stone-200 bg-white p-7 sm:p-12">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
          <span>
            Chapter {chapterIndex + 1} of {totalChapters} · {chapterTitles[chapterIndex]}
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onToggleHideCosts}
              className="inline-flex items-center gap-1.5 font-medium text-stone-600 hover:text-[#181715]"
            >
              {hideCosts ? (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Show Spend</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hide Spend</span>
                </>
              )}
            </button>
            <span className="font-mono tabular-nums">@{profile.handle} · 2026</span>
          </div>
        </div>

        <div className="mt-8 min-h-[370px]">
          {/* CHAPTER 1: Volume + Monthly Spark Visual */}
          {chapterIndex === 0 && (
            <div>
              <p className="text-sm font-medium text-[#1B365D]">Your 2026 Agent Wrapped</p>
              <div className="mt-3 flex flex-wrap items-baseline gap-4">
                <h1 className="font-serif text-5xl font-semibold tracking-tight text-[#181715] tabular-nums sm:text-7xl">
                  {formatCompactTokens(stats.totalTokens)}
                </h1>
                <span className="font-mono text-sm text-stone-500 tabular-nums">
                  tokens across {stats.agents.length} agent{stats.agents.length === 1 ? '' : 's'}
                </span>
              </div>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-600">
                Across{' '}
                <strong className="font-semibold text-[#181715]">
                  {formatExactNumber(stats.totalSessions)}
                </strong>{' '}
                sessions and{' '}
                <strong className="font-semibold text-[#181715]">{stats.activeDays}</strong> active
                days, your fleet processed{' '}
                <span className="font-mono text-[#181715] tabular-nums">
                  {formatExactNumber(stats.totalTokens)}
                </span>{' '}
                tokens — roughly{' '}
                <strong className="font-semibold text-[#181715]">
                  {formatExactNumber(stats.equivalentNovels)}
                </strong>{' '}
                full-length novels.
              </p>

              {/* Inline 12-Month Velocity Visual */}
              <div className="mt-7 rounded-lg border border-stone-200/90 bg-[#FBF9F4] p-4">
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>Monthly Momentum (Jan – Dec 2026)</span>
                  <span className="font-mono text-[#181715] tabular-nums">
                    Peak: {stats.busiestMonth?.label ?? '—'} (
                    {stats.busiestMonth ? formatCompactTokens(stats.busiestMonth.tokens) : '0'})
                  </span>
                </div>
                <div className="mt-3 flex h-24 items-end gap-1.5">
                  {stats.monthly.map((m) => {
                    const pct = Math.max(5, Math.round((m.totalTokens / maxMonthly) * 100));
                    const isPeak = stats.busiestMonth?.label === m.label && m.totalTokens > 0;
                    return (
                      <div key={m.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                        <div
                          style={{ height: `${m.totalTokens === 0 ? 4 : pct}%` }}
                          className={`w-full rounded-t-xs ${isPeak ? 'bg-[#9A3412]' : 'bg-[#1B365D]/85'}`}
                          title={`${m.label}: ${formatCompactTokens(m.totalTokens)}`}
                        />
                        <span className="font-mono text-[10px] text-stone-500">{m.label.slice(0, 1)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <dl className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-stone-500">Input Context</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-[#181715] tabular-nums">
                    {formatCompactTokens(stats.inputTokens)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Generated Output</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-[#181715] tabular-nums">
                    {formatCompactTokens(stats.outputTokens)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Cache Read</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-[#14532D] tabular-nums">
                    {formatCompactTokens(stats.cachedTokens)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">
                    {hideCosts ? '5-Hour Sprints' : 'Est. Compute Value'}
                  </dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-[#181715] tabular-nums">
                    {hideCosts
                      ? formatExactNumber(stats.blocks.length)
                      : formatCurrencyUsd(stats.estimatedValueUsd)}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* CHAPTER 2: Primary Co-Pilot */}
          {chapterIndex === 1 && topAgent && (
            <div>
              <p className="text-sm font-medium text-[#1B365D]">Your Primary Co-Pilot</p>
              <h2 className="mt-3 font-serif text-4xl font-semibold text-[#181715] sm:text-6xl">
                {topAgent.label}
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-600 sm:text-lg">
                You reached for <strong className="text-[#181715]">{topAgent.label}</strong> more
                than any other agent in 2026 — driving{' '}
                <strong className="font-mono text-[#181715] tabular-nums">
                  {topAgent.sharePct.toFixed(1)}%
                </strong>{' '}
                of your entire token volume across{' '}
                <strong className="font-mono text-[#181715] tabular-nums">
                  {formatExactNumber(topAgent.sessions)}
                </strong>{' '}
                sessions.
              </p>

              <div className="mt-8 space-y-3.5 border-t border-stone-200 pt-6">
                {stats.agents.slice(0, 6).map((a) => (
                  <div key={a.agent} className="flex items-center gap-4">
                    <span className="w-32 text-sm font-medium text-[#181715] truncate">
                      {a.label}
                    </span>
                    <div className="h-3 flex-1 overflow-hidden rounded-xs bg-stone-100">
                      <div
                        style={{
                          width: `${Math.max(3, a.sharePct)}%`,
                          backgroundColor: AGENT_CATALOG[a.agent].accentHex,
                        }}
                        className="h-full"
                      />
                    </div>
                    <span className="w-20 text-right font-mono text-xs font-semibold text-[#181715] tabular-nums">
                      {formatCompactTokens(a.totalTokens)}
                    </span>
                    {!hideCosts && (
                      <span className="hidden w-16 text-right font-mono text-xs text-stone-500 tabular-nums sm:inline">
                        {formatCurrencyUsd(a.costUsd)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CHAPTER 3: Models You Trusted Most */}
          {chapterIndex === 2 && (
            <div>
              <p className="text-sm font-medium text-[#1B365D]">Models You Trusted Most</p>
              <h2 className="mt-3 font-serif text-3xl font-semibold text-[#181715] sm:text-5xl">
                {topModels[0]?.model ?? 'Your Frontier Lineup'}
              </h2>
              <p className="mt-3 max-w-2xl text-base text-stone-600">
                Your top models carried{' '}
                <span className="font-mono font-semibold text-[#181715] tabular-nums">
                  {topModels.reduce((sum, m) => sum + m.sharePct, 0).toFixed(1)}%
                </span>{' '}
                of your 2026 workload.
              </p>

              <div className="mt-7 divide-y divide-stone-200 border-y border-stone-200">
                {topModels.map((m, idx) => (
                  <div key={m.model} className="flex items-center justify-between py-3.5">
                    <div className="flex items-baseline gap-4">
                      <span className="font-serif text-2xl text-stone-400 tabular-nums">
                        0{idx + 1}
                      </span>
                      <div>
                        <p className="font-mono text-sm font-semibold text-[#181715] sm:text-base">
                          {m.model}
                        </p>
                        <p className="text-xs text-stone-500">
                          {AGENT_CATALOG[m.primaryAgent].label} · {m.sessions} sessions
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-base font-semibold text-[#181715] tabular-nums">
                        {formatCompactTokens(m.totalTokens)}
                      </p>
                      <p className="font-mono text-xs text-stone-500 tabular-nums">
                        {m.sharePct.toFixed(1)}%
                        {!hideCosts ? ` · ${formatCurrencyUsd(m.costUsd)}` : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CHAPTER 4: Cache Write vs Cache Read & Cost Efficiency */}
          {chapterIndex === 3 && (
            <div>
              <p className="text-sm font-medium text-[#14532D]">Cache &amp; Context Mastery</p>
              <h2 className="mt-3 font-serif text-5xl font-semibold text-[#181715] tabular-nums sm:text-6xl">
                {stats.cacheHitRatePct.toFixed(1)}% cache reuse
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-600">
                Your agents served{' '}
                <strong className="font-mono text-[#181715] tabular-nums">
                  {formatCompactTokens(stats.cachedTokens)}
                </strong>{' '}
                tokens straight from warm prompt cache and wrote{' '}
                <strong className="font-mono text-[#181715] tabular-nums">
                  {formatCompactTokens(stats.cacheCreationTokens)}
                </strong>{' '}
                tokens into reusable cache blocks
                {!hideCosts ? (
                  <>
                    {' '}
                    — saving an estimated{' '}
                    <strong className="font-mono text-[#14532D] tabular-nums">
                      {formatCurrencyUsd(stats.estimatedCacheSavingsUsd)}
                    </strong>
                    .
                  </>
                ) : (
                  '.'
                )}
              </p>

              {/* Visual 3-Part Input Cache Composition Bar */}
              <div className="mt-7 rounded-lg border border-stone-200 bg-[#FBF9F4] p-4">
                <div className="flex h-4 w-full overflow-hidden rounded-xs bg-stone-200">
                  <div
                    style={{ width: `${cacheReadPct}%` }}
                    className="bg-[#14532D]"
                    title={`Cache Read: ${formatCompactTokens(stats.cachedTokens)}`}
                  />
                  <div
                    style={{ width: `${cacheWritePct}%` }}
                    className="bg-[#78350F]"
                    title={`Cache Write: ${formatCompactTokens(stats.cacheCreationTokens)}`}
                  />
                  <div
                    style={{ width: `${freshInputPct}%` }}
                    className="bg-[#1B365D]"
                    title={`Fresh Input: ${formatCompactTokens(uncachedInput)}`}
                  />
                </div>
                <div className="mt-3 flex flex-wrap gap-6 text-xs text-stone-600">
                  <span>
                    Cache Read:{' '}
                    <strong className="font-mono text-[#14532D] tabular-nums">
                      {cacheReadPct.toFixed(1)}%
                    </strong>
                  </span>
                  <span>
                    Cache Write:{' '}
                    <strong className="font-mono text-[#78350F] tabular-nums">
                      {cacheWritePct.toFixed(1)}%
                    </strong>
                  </span>
                  <span>
                    Fresh Prompt:{' '}
                    <strong className="font-mono text-[#1B365D] tabular-nums">
                      {freshInputPct.toFixed(1)}%
                    </strong>
                  </span>
                </div>
              </div>

              <dl className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-stone-500">
                    {hideCosts ? 'Cache Write Tokens' : 'Total Compute Spend'}
                  </dt>
                  <dd className="mt-1 font-mono text-2xl font-semibold text-[#181715] tabular-nums">
                    {hideCosts
                      ? formatCompactTokens(stats.cacheCreationTokens)
                      : formatCurrencyUsd(stats.estimatedValueUsd)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Reasoning Tokens</dt>
                  <dd className="mt-1 font-mono text-2xl font-semibold text-[#181715] tabular-nums">
                    {formatCompactTokens(stats.reasoningTokens)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Output / Input Ratio</dt>
                  <dd className="mt-1 font-mono text-2xl font-semibold text-[#181715] tabular-nums">
                    {stats.inputTokens > 0
                      ? ((stats.outputTokens / stats.inputTokens) * 100).toFixed(1)
                      : '0.0'}
                    %
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* CHAPTER 5: 5-Hour Sprints, Burn Rate & Circadian Rhythm */}
          {chapterIndex === 4 && (
            <div>
              <p className="text-sm font-medium text-[#9A3412]">
                5-Hour Billing Blocks &amp; Shipping Rhythm
              </p>
              <h2 className="mt-3 font-serif text-4xl font-semibold text-[#181715] sm:text-5xl">
                Peak velocity at {stats.peakHourLabel}
              </h2>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-stone-600">
                You logged{' '}
                <strong className="font-mono text-[#181715] tabular-nums">
                  {formatExactNumber(stats.blocks.length)}
                </strong>{' '}
                five-hour billing windows in 2026, reaching a peak burn rate of{' '}
                <strong className="font-mono text-[#9A3412] tabular-nums">
                  {stats.peakBlock
                    ? `${formatCompactTokens(stats.peakBlock.burnRateTokensPerMin)}/min`
                    : '—'}
                </strong>{' '}
                and an unbroken{' '}
                <strong className="font-mono text-[#181715] tabular-nums">
                  {stats.longestStreakDays}-day
                </strong>{' '}
                streak.
              </p>

              {/* Inline 24-Hour Circadian Mini-Chart */}
              <div className="mt-6 rounded-lg border border-stone-200 bg-[#FBF9F4] p-4">
                <div className="flex h-24 items-end gap-1">
                  {stats.hourly.map((hb) => {
                    const hPct = Math.max(4, Math.round((hb.totalTokens / maxHourly) * 100));
                    const isPeak = hb.hour === stats.peakHour && hb.totalTokens > 0;
                    return (
                      <div key={hb.hour} className="flex h-full flex-1 flex-col items-center justify-end">
                        <div
                          style={{ height: `${hb.totalTokens === 0 ? 4 : hPct}%` }}
                          className={`w-full rounded-t-xs ${
                            isPeak ? 'bg-[#9A3412]' : 'bg-[#1B365D]/75'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex justify-between font-mono text-[10px] text-stone-500">
                  <span>00:00</span>
                  <span>06:00</span>
                  <span>12:00</span>
                  <span>18:00</span>
                  <span>23:00</span>
                </div>
              </div>

              <dl className="mt-6 grid grid-cols-3 gap-6">
                <div>
                  <dt className="text-xs text-stone-500">Heaviest 5h Block</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold text-[#1B365D] tabular-nums">
                    {stats.peakBlock ? formatCompactTokens(stats.peakBlock.totalTokens) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Busiest Single Day</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold text-[#181715] tabular-nums">
                    {stats.busiestDay ? formatShortDate(stats.busiestDay.date) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Longest Streak</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold text-[#181715] tabular-nums">
                    {stats.longestStreakDays} days
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* CHAPTER 6: Workspaces */}
          {chapterIndex === 5 && (
            <div>
              <p className="text-sm font-medium text-[#1B365D]">Your 2026 Workspaces</p>
              <h2 className="mt-3 font-serif text-3xl font-semibold text-[#181715] sm:text-5xl">
                {stats.projects.length} repositories touched
              </h2>
              <p className="mt-3 max-w-2xl text-base text-stone-600">
                Your agents executed{' '}
                <strong className="font-mono text-[#181715] tabular-nums">
                  {formatExactNumber(stats.totalToolCalls)}
                </strong>{' '}
                autonomous tool calls across these primary workspaces.
              </p>

              <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {topProjects.map((proj) => (
                  <div
                    key={proj.project}
                    className="rounded-lg border border-stone-200 bg-[#F7F4EE]/60 p-4"
                  >
                    <p className="font-mono text-sm font-semibold text-[#181715]">{proj.project}</p>
                    <p className="mt-1 text-xs text-stone-500">
                      {AGENT_CATALOG[proj.primaryAgent].label} · {proj.sessions} sessions ·{' '}
                      {formatExactNumber(proj.toolCalls)} tools
                    </p>
                    <div className="mt-3 flex items-baseline justify-between">
                      <p className="font-mono text-lg font-semibold text-[#1B365D] tabular-nums">
                        {formatCompactTokens(proj.totalTokens)} tokens
                      </p>
                      {!hideCosts && (
                        <span className="font-mono text-xs text-stone-500 tabular-nums">
                          {formatCurrencyUsd(proj.costUsd)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CHAPTER 7: Final Archetype & Export */}
          {chapterIndex === 6 && (
            <div>
              <p className="text-sm font-medium text-[#1B365D]">
                {stats.archetype.classification}
              </p>
              <h2 className="mt-3 font-serif text-4xl font-semibold text-[#181715] sm:text-5xl">
                {stats.archetype.title}
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-600 sm:text-lg">
                {stats.archetype.summary}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3 text-sm font-medium text-[#181715]">
                {stats.archetype.traits.map((trait, idx) => (
                  <span key={trait} className="inline-flex items-center gap-3">
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-stone-400">
                        ·
                      </span>
                    )}
                    <span>{trait}</span>
                  </span>
                ))}
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-4 border-t border-stone-200 pt-6">
                <button
                  type="button"
                  onClick={onOpenExport}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#1B365D] px-6 py-2.5 text-sm font-semibold text-[#F7F4EE] hover:bg-[#122644]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Export Passport PNG</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenPassport}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium text-[#181715] hover:bg-stone-50"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  <span>Inspect Full Passport</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 pt-5">
          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            {autoPlay ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause Story</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Auto-Play</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setChapterIndex((i) => Math.max(0, i - 1))}
              disabled={chapterIndex === 0}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-[#181715] hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              onClick={() => setChapterIndex((i) => Math.min(totalChapters - 1, i + 1))}
              disabled={chapterIndex === totalChapters - 1}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#181715] px-4 py-2 text-xs font-semibold text-[#F7F4EE] hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>Next Chapter</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
