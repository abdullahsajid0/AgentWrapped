import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AGENT_CATALOG,
  type AgentId,
  type AggregatedStats,
  type HolderProfile,
  type SessionRecord,
} from '../../../core/models/domain';
import {
  buildIntegrityReport,
  cleanModelDisplayName,
} from '../../../core/telemetry';
import {
  formatCompactTokens,
  formatCurrencyUsd,
  formatExactNumber,
  formatShortDate,
} from '../../../core/utils/formatters';
import { CompareWrapsView, type PublicWrapSnapshot } from './CompareWrapsView';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Download,
  BookOpen,
  Eye,
  EyeOff,
  ShieldCheck,
  Share2,
  Trash2,
  Check,
  Copy,
  GitCompare,
  Terminal,
} from 'lucide-react';

interface WrappedStoryViewProps {
  profile: HolderProfile;
  stats: AggregatedStats;
  records: readonly SessionRecord[];
  hideCosts: boolean;
  onToggleHideCosts: () => void;
  onOpenPassport: () => void;
  onOpenExport: () => void;
  onGoToImport: () => void;
  initialCompareSlug?: string | null;
}

interface PublishedState {
  slug: string;
  shareUrl: string;
  ogImagePath: string;
  deleteToken: string;
  payloadBytes: number;
}

const SLIDE_TITLES = [
  '01. Scale',
  '02. Polyglot Roster',
  '03. 365-Day Heatmap',
  '04. Circadian Rhythm',
  '05. Models & Cache',
  '06. Tool DNA',
  '07. Archetype',
  '08. Honest Receipt & Share',
] as const;

export function WrappedStoryView({
  profile,
  stats,
  records,
  hideCosts,
  onToggleHideCosts,
  onOpenPassport,
  onOpenExport,
  onGoToImport,
  initialCompareSlug,
}: WrappedStoryViewProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [selectedRosterAgent, setSelectedRosterAgent] = useState<AgentId | null>(null);
  const [heatmapAgentFilter, setHeatmapAgentFilter] = useState<'all' | AgentId>('all');
  const [redactProjects, setRedactProjects] = useState(true);
  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const [publishBusy, setPublishBusy] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [published, setPublished] = useState<PublishedState | null>(null);
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);
  const [compareMode, setCompareMode] = useState<boolean>(Boolean(initialCompareSlug));
  const [compareSlug, setCompareSlug] = useState<string>(initialCompareSlug || 'peer26a');

  const pointerStartX = useRef<number | null>(null);
  const totalSlides = SLIDE_TITLES.length;

  const integrity = useMemo(
    () => buildIntegrityReport(records, stats.longestStreakDays),
    [records, stats.longestStreakDays]
  );

  // Respect prefers-reduced-motion & keyboard focus accessibility rules
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced && autoPlay) {
      setAutoPlay(false);
      return;
    }
    if (!autoPlay || hoverPaused) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1 < totalSlides ? prev + 1 : 0));
    }, 5500);
    return () => window.clearInterval(timer);
  }, [autoPlay, hoverPaused, totalSlides]);

  // Keyboard navigation: Left/Right arrows + Space to toggle autoplay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (compareMode) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setAutoPlay(false);
        setSlideIndex((prev) => Math.min(totalSlides - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setAutoPlay(false);
        setSlideIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === ' ' && tag !== 'BUTTON') {
        e.preventDefault();
        setAutoPlay((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [compareMode, totalSlides]);

  // Build compact ~1 KB redacted snapshot for Opt-In Publish & Compare Mode
  const publishSnapshot: PublicWrapSnapshot = useMemo(
    () => ({
      v: 1,
      year: 2026,
      handle: profile.handle,
      fullName: profile.fullName,
      archetypeTitle: integrity.archetype.title,
      archetypeReason: integrity.archetype.triggerReason,
      totalTokens: stats.totalTokens,
      totalSessions: stats.totalSessions,
      activeDays: integrity.deduplicatedActiveDays,
      longestStreakDays: stats.longestStreakDays,
      cacheHitRatePct: Number(integrity.cleanCacheHitRatePct.toFixed(1)),
      peakHour: stats.peakHour,
      hideCosts,
      apiEquivalentUsd: hideCosts ? undefined : Number(integrity.totalApiEquivalentUsd.toFixed(2)),
      cacheSavingsUsd: hideCosts ? undefined : Number(integrity.totalCacheSavingsUsd.toFixed(2)),
      topAgents: stats.agents.slice(0, 5).map((a) => ({
        id: a.agent,
        label: AGENT_CATALOG[a.agent].label,
        sharePct: Number(a.sharePct.toFixed(1)),
        tokens: a.totalTokens,
      })),
      topModels: stats.models.slice(0, 4).map((m) => ({
        name: cleanModelDisplayName(m.model),
        tokens: m.totalTokens,
      })),
      topTools: integrity.toolDna.slice(0, 5).map((t) => ({
        name: t.name,
        count: t.count,
      })),
      coverage: integrity.coverageReceipt.map((c) => ({
        agent: c.agent,
        days: c.coverageDays,
        quality: c.tokenQuality,
      })),
    }),
    [profile, stats, integrity, hideCosts]
  );

  // Build 365-day calendar grid filtered by selected agent (Slide 3)
  const heatmapDays = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const r of records) {
      if (heatmapAgentFilter !== 'all' && r.agent !== heatmapAgentFilter) continue;
      const key = r.timestamp.slice(0, 10);
      byDate.set(key, (byDate.get(key) ?? 0) + r.inputTokens + r.outputTokens + r.reasoningTokens);
    }

    const start = Date.UTC(2026, 0, 1);
    const cells: Array<{ date: string; tokens: number }> = [];
    let maxDay = 1;
    let peakDate = '';
    let peakTokens = 0;
    for (let i = 0; i < 365; i++) {
      const d = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
      const tokens = byDate.get(d) ?? 0;
      if (tokens > maxDay) maxDay = tokens;
      if (tokens > peakTokens) {
        peakTokens = tokens;
        peakDate = d;
      }
      cells.push({ date: d, tokens });
    }
    return { cells, maxDay, peakDate, peakTokens };
  }, [records, heatmapAgentFilter]);

  if (stats.recordCount === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h2 className="font-serif text-3xl font-medium text-[#181715]">
          Your 2026 Agent Wrapped awaits your data.
        </h2>
        <p className="mt-3 text-sm text-stone-600">
          Run our 1-click local scan or drop your files in 3 simple steps to walk through your
          interactive 8-slide year in review.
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

  if (compareMode) {
    return (
      <CompareWrapsView
        mySnapshot={publishSnapshot}
        initialPeerSlug={compareSlug}
        onBack={() => setCompareMode(false)}
      />
    );
  }

  const maxMonthly = Math.max(1, ...stats.monthly.map((m) => m.totalTokens));
  const maxHourly = Math.max(1, ...stats.hourly.map((h) => h.totalTokens));
  const topModels = stats.models.slice(0, 4);
  const focusedAgent =
    stats.agents.find((a) => a.agent === selectedRosterAgent) ?? stats.agents[0];
  const payloadByteSize = new TextEncoder().encode(JSON.stringify(publishSnapshot)).length;

  const handlePublishWrap = async () => {
    setPublishBusy(true);
    setPublishError(null);
    try {
      const res = await fetch('/api/wraps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(publishSnapshot),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setPublishError(errData.error ?? 'Could not publish wrap link.');
        return;
      }
      const data = (await res.json()) as {
        slug: string;
        sharePath: string;
        ogImagePath: string;
        deleteToken: string;
        payloadBytes: number;
      };
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      setPublished({
        slug: data.slug,
        shareUrl: `${origin}${data.sharePath}`,
        ogImagePath: data.ogImagePath,
        deleteToken: data.deleteToken,
        payloadBytes: data.payloadBytes,
      });
    } catch {
      setPublishError('Network unavailable — your local export PNG still works 100% offline.');
    } finally {
      setPublishBusy(false);
    }
  };

  const handleRevokeWrap = async () => {
    if (!published) return;
    setPublishBusy(true);
    setPublishError(null);
    try {
      const res = await fetch(`/api/wraps/${published.slug}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${published.deleteToken}` },
      });
      if (res.ok) {
        setPublished(null);
      } else {
        setPublishError('Could not revoke link.');
      }
    } catch {
      setPublishError('Could not reach server to revoke link.');
    } finally {
      setPublishBusy(false);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!published) return;
    try {
      await navigator.clipboard.writeText(published.shareUrl);
      setCopiedShareUrl(true);
      window.setTimeout(() => setCopiedShareUrl(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <section className="mx-auto max-w-5xl px-4 py-7 sm:px-6 lg:px-8">
      {/* 8-Segment Top Progress Bar */}
      <div className="mb-4 flex items-center gap-1.5" aria-label="Wrapped slide progress">
        {SLIDE_TITLES.map((title, idx) => (
          <button
            key={title}
            type="button"
            onClick={() => {
              setAutoPlay(false);
              setSlideIndex(idx);
            }}
            aria-label={`Jump to slide ${title}`}
            className="group flex-1 py-2 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
          >
            <div
              className={`h-1.5 w-full rounded-full transition-colors ${
                idx <= slideIndex ? 'bg-[#1B365D]' : 'bg-stone-300 group-hover:bg-stone-400'
              }`}
            />
          </button>
        ))}
      </div>

      {/* Main Kinetic Editorial Slide Deck */}
      <div
        onMouseEnter={() => setHoverPaused(true)}
        onMouseLeave={() => setHoverPaused(false)}
        onFocusCapture={() => setAutoPlay(false)}
        onPointerDown={(e) => {
          pointerStartX.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (pointerStartX.current === null) return;
          const dx = e.clientX - pointerStartX.current;
          pointerStartX.current = null;
          if (Math.abs(dx) > 55) {
            setAutoPlay(false);
            if (dx < 0) setSlideIndex((p) => Math.min(totalSlides - 1, p + 1));
            else setSlideIndex((p) => Math.max(0, p - 1));
          }
        }}
        aria-live={autoPlay ? 'off' : 'polite'}
        className="relative overflow-hidden rounded-xl border border-stone-200 bg-white p-6 sm:p-10"
      >
        {/* Top Deck Meta Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
          <span className="font-mono">
            Slide {slideIndex + 1} / {totalSlides} · {SLIDE_TITLES[slideIndex]}
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setCompareSlug('peer26a');
                setCompareMode(true);
              }}
              className="inline-flex items-center gap-1.5 font-medium text-[#1B365D] hover:underline"
            >
              <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Compare Stack</span>
            </button>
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

        {/* Slide Content Area */}
        <div className="mt-7 min-h-[390px]">
          {/* SLIDE 1: Cold Open — Scale */}
          {slideIndex === 0 && (
            <div>
              <p className="text-sm font-medium text-[#1B365D]">Cold Open · Your 2026 Scale</p>
              <div className="mt-3 flex flex-wrap items-baseline gap-4">
                <h1 className="font-serif text-5xl font-semibold tracking-tight text-[#181715] tabular-nums sm:text-7xl">
                  {formatCompactTokens(stats.totalTokens)}
                </h1>
                <span className="font-mono text-sm text-stone-500 tabular-nums">
                  tokens across {stats.agents.length} agent{stats.agents.length === 1 ? '' : 's'}
                </span>
              </div>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-600">
                Across <strong className="text-[#181715]">{formatExactNumber(stats.totalSessions)}</strong>{' '}
                sessions and{' '}
                <strong className="text-[#181715]">{integrity.deduplicatedActiveDays} / 365</strong>{' '}
                deduplicated active days, your multi-agent fleet processed{' '}
                <span className="font-mono text-[#181715] tabular-nums">
                  {formatExactNumber(stats.totalTokens)}
                </span>{' '}
                tokens — roughly{' '}
                <strong className="text-[#181715]">
                  {Math.max(1, Math.round(stats.totalTokens / 115_000)).toLocaleString('en-US')}
                </strong>{' '}
                full-length novels.
              </p>

              {/* Inline 12-Month Momentum Bar Chart */}
              <div className="mt-6 rounded-lg border border-stone-200/90 bg-[#FBF9F4] p-4">
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>Monthly Momentum (Jan – Dec 2026)</span>
                  <span className="font-mono text-[#181715] tabular-nums">
                    Peak: {stats.busiestMonth?.label ?? '—'} ({formatCompactTokens(maxMonthly)})
                  </span>
                </div>
                <div className="mt-3 flex h-16 items-end gap-1.5">
                  {stats.monthly.map((m) => {
                    const pct = Math.max(8, Math.round((m.totalTokens / maxMonthly) * 100));
                    const isPeak = m.totalTokens === maxMonthly && maxMonthly > 0;
                    return (
                      <div key={m.monthIndex} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                        <div
                          className="w-full rounded-t transition-all"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: isPeak ? '#8B3A21' : '#1B365D',
                            opacity: isPeak ? 1 : 0.82,
                          }}
                          title={`${m.label}: ${formatCompactTokens(m.totalTokens)}`}
                        />
                        <span className="font-mono text-[10px] text-stone-500">{m.label.slice(0, 1)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <dl className="mt-6 grid grid-cols-2 gap-5 border-t border-stone-200 pt-5 sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-stone-500">Active Days</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold text-[#181715] tabular-nums">
                    {integrity.deduplicatedActiveDays} / 365
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Longest Streak</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold text-[#181715] tabular-nums">
                    {stats.longestStreakDays} days
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Clean Cache Hit</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold text-[#14532D] tabular-nums">
                    {integrity.cleanCacheHitRatePct.toFixed(1)}%
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">API-Equivalent Value</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold text-[#181715] tabular-nums">
                    {hideCosts ? 'Hidden' : formatCurrencyUsd(integrity.totalApiEquivalentUsd)}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* SLIDE 2: The Polyglot Roster */}
          {slideIndex === 1 && focusedAgent && (
            <div>
              <p className="text-sm font-medium text-[#1B365D]">The Polyglot Roster</p>
              <h2 className="mt-2 font-serif text-4xl font-semibold text-[#181715] sm:text-5xl">
                {AGENT_CATALOG[focusedAgent.agent].label} led your stack.
              </h2>
              <p className="mt-3 max-w-2xl text-sm text-stone-600">
                Click any agent below to inspect its exact share of your 2026 engineering volume.
              </p>

              {/* Proportional Segmented Bar */}
              <div className="mt-6 flex h-5 w-full overflow-hidden rounded-md bg-stone-200">
                {stats.agents.map((a) => (
                  <button
                    key={a.agent}
                    type="button"
                    onClick={() => setSelectedRosterAgent(a.agent)}
                    title={`${AGENT_CATALOG[a.agent].label}: ${a.sharePct.toFixed(1)}%`}
                    style={{
                      width: `${Math.max(3, a.sharePct)}%`,
                      backgroundColor: AGENT_CATALOG[a.agent].accentHex,
                      opacity: focusedAgent.agent === a.agent ? 1 : 0.72,
                    }}
                    className="h-full transition-opacity hover:opacity-100"
                  />
                ))}
              </div>

              {/* Interactive Per-Agent Roster Cards */}
              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {stats.agents.map((a) => {
                  const meta = AGENT_CATALOG[a.agent];
                  const active = focusedAgent.agent === a.agent;
                  return (
                    <button
                      key={a.agent}
                      type="button"
                      onClick={() => setSelectedRosterAgent(a.agent)}
                      className={`rounded-lg border p-4 text-left transition-colors ${
                        active
                          ? 'border-[#1B365D] bg-[#F5F7FA]'
                          : 'border-stone-200 bg-[#FBF9F4] hover:border-stone-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm font-semibold text-[#181715]">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: meta.accentHex }}
                          />
                          {meta.label}
                        </span>
                        <span className="font-mono text-xs font-semibold text-[#1B365D] tabular-nums">
                          {a.sharePct.toFixed(1)}%
                        </span>
                      </div>
                      <p className="mt-2 font-mono text-lg font-semibold text-[#181715] tabular-nums">
                        {formatCompactTokens(a.totalTokens)}
                      </p>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {a.sessions} sessions · {cleanModelDisplayName(a.topModel)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* SLIDE 3: Interactive 365-Day Contribution Heatmap */}
          {slideIndex === 2 && (
            <div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[#1B365D]">365-Day Contribution Heatmap</p>
                  <h2 className="mt-1 font-serif text-3xl font-semibold text-[#181715] sm:text-4xl">
                    {integrity.deduplicatedActiveDays} active days across 2026
                  </h2>
                </div>
                {heatmapDays.peakDate && (
                  <p className="font-mono text-xs text-stone-600 tabular-nums">
                    Peak day: <strong className="text-[#8B3A21]">{formatShortDate(heatmapDays.peakDate)}</strong>{' '}
                    ({formatCompactTokens(heatmapDays.peakTokens)})
                  </p>
                )}
              </div>

              {/* Per-Agent Filter Buttons */}
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setHeatmapAgentFilter('all')}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                    heatmapAgentFilter === 'all'
                      ? 'border-[#181715] bg-[#181715] text-[#F7F4EE]'
                      : 'border-stone-300 bg-white text-stone-600 hover:border-stone-500'
                  }`}
                >
                  All Agents
                </button>
                {stats.agents.map((a) => (
                  <button
                    key={a.agent}
                    type="button"
                    onClick={() => setHeatmapAgentFilter(a.agent)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                      heatmapAgentFilter === a.agent
                        ? 'border-[#1B365D] bg-[#1B365D] text-[#F7F4EE]'
                        : 'border-stone-300 bg-white text-stone-600 hover:border-stone-500'
                    }`}
                  >
                    {AGENT_CATALOG[a.agent].label}
                  </button>
                ))}
              </div>

              {/* 53-Column x 7-Row GitHub-Style Calendar Grid */}
              <div className="mt-5 overflow-x-auto rounded-lg border border-stone-200 bg-[#FBF9F4] p-4">
                <div className="grid min-w-[640px] grid-flow-col grid-rows-7 gap-1">
                  {heatmapDays.cells.map((cell) => {
                    const intensity =
                      cell.tokens === 0
                        ? 0
                        : Math.min(4, Math.ceil((cell.tokens / heatmapDays.maxDay) * 4));
                    const bg =
                      intensity === 0
                        ? '#EBE6DB'
                        : intensity === 1
                          ? '#BDD0E4'
                          : intensity === 2
                            ? '#6B91BE'
                            : intensity === 3
                              ? '#2D5587'
                              : '#1B365D';
                    return (
                      <div
                        key={cell.date}
                        title={`${cell.date}: ${formatCompactTokens(cell.tokens)} tokens`}
                        style={{ backgroundColor: bg }}
                        className="h-3 w-3 rounded-[2px]"
                      />
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px] text-stone-500">
                  <span>Jan 1, 2026</span>
                  <span>Longest streak: {stats.longestStreakDays} consecutive days</span>
                  <span>Dec 31, 2026</span>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 4: Circadian Rhythm */}
          {slideIndex === 3 && (
            <div>
              <p className="text-sm font-medium text-[#1B365D]">Circadian Rhythm</p>
              <h2 className="mt-2 font-serif text-4xl font-semibold text-[#181715] sm:text-5xl">
                Peak focus hits at{' '}
                {stats.peakHour % 12 === 0 ? 12 : stats.peakHour % 12}:00{' '}
                {stats.peakHour >= 12 ? 'PM' : 'AM'}.
              </h2>
              <p className="mt-3 max-w-2xl text-sm text-stone-600">
                You logged <strong className="text-[#181715]">{integrity.midnightSessions}</strong>{' '}
                late-night sessions between 22:00 and 04:00 ({integrity.midnightSharePct.toFixed(0)}% of
                your year), with a{' '}
                <strong className="text-[#181715]">
                  {Math.round(
                    (integrity.weekdaySessions /
                      Math.max(1, integrity.weekdaySessions + integrity.weekendSessions)) *
                      100
                  )}
                  % weekday /{' '}
                  {Math.round(
                    (integrity.weekendSessions /
                      Math.max(1, integrity.weekdaySessions + integrity.weekendSessions)) *
                      100
                  )}
                  % weekend
                </strong>{' '}
                cadence.
              </p>

              {/* 24-Hour Activity Histogram */}
              <div className="mt-6 rounded-lg border border-stone-200 bg-[#FBF9F4] p-5">
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>24-Hour Token Intensity (00:00 – 23:00)</span>
                  <span className="font-mono text-[#8B3A21]">
                    Late-night window highlighted (22:00–04:00)
                  </span>
                </div>
                <div className="mt-4 flex h-28 items-end gap-1">
                  {stats.hourly.map((h) => {
                    const pct = Math.max(6, Math.round((h.totalTokens / maxHourly) * 100));
                    const isPeak = h.hour === stats.peakHour;
                    const isLateNight = h.hour >= 22 || h.hour < 4;
                    return (
                      <div key={h.hour} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                        <div
                          title={`${String(h.hour).padStart(2, '0')}:00 — ${formatCompactTokens(h.totalTokens)}`}
                          style={{
                            height: `${pct}%`,
                            backgroundColor: isPeak
                              ? '#8B3A21'
                              : isLateNight
                                ? '#3B5998'
                                : '#1B365D',
                            opacity: isPeak ? 1 : isLateNight ? 0.85 : 0.45,
                          }}
                          className="w-full rounded-t"
                        />
                        {h.hour % 3 === 0 ? (
                          <span className="font-mono text-[10px] text-stone-500">
                            {String(h.hour).padStart(2, '0')}
                          </span>
                        ) : (
                          <span className="h-[14px]" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 5: Model Arena & Cache Economics */}
          {slideIndex === 4 && (
            <div>
              <p className="text-sm font-medium text-[#1B365D]">Model Arena &amp; Cache Economics</p>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-4">
                <h2 className="font-serif text-4xl font-semibold text-[#181715]">
                  {integrity.cleanCacheHitRatePct.toFixed(1)}% prompt cache hit rate
                </h2>
                {!hideCosts && (
                  <p className="font-mono text-sm font-semibold text-[#14532D] tabular-nums">
                    Saved {formatCurrencyUsd(integrity.totalCacheSavingsUsd)} via prompt caching
                  </p>
                )}
              </div>
              <p className="mt-2 text-xs text-stone-500">
                Calculated strictly across your {integrity.cacheReportingAgentCount} cache-reporting
                agents (Cursor is excluded from the cache denominator because it omits local cache buckets).
              </p>

              <div className="mt-6 space-y-3.5">
                {topModels.map((m, idx) => (
                  <div key={m.model} className="rounded-lg border border-stone-200 bg-[#FBF9F4] p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-[#181715]">
                        0{idx + 1}. {cleanModelDisplayName(m.model)}
                      </span>
                      <span className="font-mono text-sm font-semibold text-[#1B365D] tabular-nums">
                        {formatCompactTokens(m.totalTokens)}{' '}
                        <span className="text-xs font-normal text-stone-500">
                          ({m.sharePct.toFixed(1)}%)
                        </span>
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-200">
                      <div
                        className="h-full rounded-full bg-[#1B365D]"
                        style={{ width: `${Math.max(4, m.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 6: Agent Tool DNA */}
          {slideIndex === 5 && (
            <div>
              <p className="text-sm font-medium text-[#1B365D]">Agent Tool DNA</p>
              <h2 className="mt-2 font-serif text-4xl font-semibold text-[#181715]">
                {integrity.toolDna[0]?.name ?? 'Edit'} was your signature instrument.
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-stone-600">
                Tool names are extracted locally while discarding all arguments, file paths, and command flags.
              </p>

              <div className="mt-6 space-y-4">
                {integrity.toolDna.map((tool, i) => (
                  <div key={tool.name}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 font-mono font-semibold text-[#181715]">
                        <Terminal className="h-3.5 w-3.5 text-[#1B365D]" aria-hidden="true" />
                        {tool.name}
                      </span>
                      <span className="font-mono text-xs text-stone-600 tabular-nums">
                        {formatExactNumber(tool.count)} calls ({tool.sharePct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-stone-200">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(5, tool.sharePct)}%`,
                          backgroundColor: i === 0 ? '#8B3A21' : '#1B365D',
                          opacity: Math.max(0.45, 1 - i * 0.12),
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 7: Deterministic Engineering Archetype */}
          {slideIndex === 6 && (
            <div>
              <p className="text-sm font-medium text-[#1B365D]">Your 2026 Engineering Archetype</p>
              <h2 className="mt-3 font-serif text-4xl font-semibold text-[#181715] sm:text-6xl">
                {integrity.archetype.title}
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-600">
                {integrity.archetype.summary}
              </p>
              <p className="mt-3 font-mono text-xs text-[#8B3A21]">
                Computed deterministically on-device: {integrity.archetype.triggerReason}
              </p>

              <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {stats.stamps
                  .filter((s) => s.earned)
                  .slice(0, 6)
                  .map((stamp) => (
                    <div
                      key={stamp.id}
                      className="rounded-lg border border-stone-200 bg-[#FBF9F4] p-3.5"
                    >
                      <p className="font-mono text-[10px] font-semibold uppercase text-[#1B365D]">
                        {stamp.portCode} · Unlocked
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#181715]">{stamp.title}</p>
                      <p className="mt-0.5 text-xs text-stone-500">{stamp.evidenceValue}</p>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* SLIDE 8: The Honest Data Coverage Receipt & Share Studio */}
          {slideIndex === 7 && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left 7 Cols: Monospace Thermal Data Coverage Receipt */}
              <div className="rounded-xl border border-stone-300 bg-[#FBF9F4] p-5 font-mono text-xs text-[#181715] lg:col-span-7">
                <div className="flex items-center justify-between border-b border-dashed border-stone-400 pb-3">
                  <span className="font-semibold tracking-wider uppercase">
                    DATA COVERAGE RECEIPT · 2026
                  </span>
                  <span className="text-stone-500">LOCAL AUDIT</span>
                </div>

                <div className="mt-3 space-y-3">
                  {integrity.coverageReceipt.map((cov) => (
                    <div
                      key={cov.agent}
                      className="border-b border-dashed border-stone-300 pb-2.5 last:border-b-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{AGENT_CATALOG[cov.agent].label}</span>
                        <span className="uppercase text-[#1B365D]">
                          {cov.tokenQuality} · {cov.coverageDays}d
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-stone-500">
                        Window: {formatShortDate(new Date(cov.firstTimestampMs).toISOString())} →{' '}
                        {formatShortDate(new Date(cov.lastTimestampMs).toISOString())}
                      </p>
                      {cov.retentionWarning && (
                        <p className="mt-1 text-[11px] text-[#8B3A21]">
                          Note: {cov.retentionWarning}
                        </p>
                      )}
                      {cov.recommendation && (
                        <p className="mt-0.5 text-[11px] text-stone-600">
                          Tip: {cov.recommendation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-dashed border-stone-400 pt-3 text-[11px] text-stone-600">
                  <span>API-EQUIV. VALUE (NOT PLAN COST)</span>
                  <span className="font-semibold text-[#181715]">
                    {hideCosts ? 'HIDDEN' : formatCurrencyUsd(integrity.totalApiEquivalentUsd)}
                  </span>
                </div>
              </div>

              {/* Right 5 Cols: Opt-In Share & Publish Studio */}
              <div className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-5 lg:col-span-5">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-[#181715]">
                    Share &amp; Publish Studio
                  </h2>
                  <p className="mt-1 text-xs text-stone-500">
                    Nothing leaves your device unless you explicitly click Publish below.
                  </p>

                  {/* Privacy Switches */}
                  <div className="mt-4 space-y-2 border-y border-stone-200 py-3 text-xs">
                    <label className="flex cursor-pointer items-center justify-between">
                      <span className="text-stone-700">Mask workspace names (Project A)</span>
                      <input
                        type="checkbox"
                        checked={redactProjects}
                        onChange={(e) => setRedactProjects(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#1B365D]"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between">
                      <span className="text-stone-700">Hide API-equivalent spend</span>
                      <input
                        type="checkbox"
                        checked={hideCosts}
                        onChange={onToggleHideCosts}
                        className="h-3.5 w-3.5 accent-[#1B365D]"
                      />
                    </label>
                  </div>

                  {/* Inspect Redacted JSON Toggle */}
                  <button
                    type="button"
                    onClick={() => setShowJsonPreview((v) => !v)}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#1B365D] underline"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {showJsonPreview
                        ? 'Hide redacted JSON payload'
                        : `Inspect exact ~${(payloadByteSize / 1024).toFixed(1)} KB payload`}
                    </span>
                  </button>

                  {showJsonPreview && (
                    <pre className="mt-2 max-h-36 overflow-auto rounded-md bg-[#181715] p-3 font-mono text-[10px] text-stone-200">
                      {JSON.stringify(publishSnapshot, null, 2)}
                    </pre>
                  )}

                  {publishError && (
                    <p role="alert" className="mt-2 text-xs font-medium text-red-700">
                      {publishError}
                    </p>
                  )}

                  {/* Publish / Published State */}
                  {!published ? (
                    <div className="mt-4 space-y-2">
                      <button
                        type="button"
                        disabled={publishBusy}
                        onClick={() => void handlePublishWrap()}
                        className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#1B365D] px-4 py-2 text-xs font-semibold text-[#F7F4EE] hover:bg-[#122644] disabled:opacity-50"
                      >
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{publishBusy ? 'Publishing...' : 'Publish Share Link'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={onOpenExport}
                        className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-md border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-[#181715] hover:border-stone-500"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Download Offline PNG Card</span>
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
                      <p className="text-xs font-semibold text-emerald-950">
                        Published ({published.payloadBytes} bytes · dynamic 1200×630 OG card ready)
                      </p>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          readOnly
                          value={published.shareUrl}
                          aria-label="Published share link"
                          className="min-w-0 flex-1 rounded border border-emerald-300 bg-white px-2 py-1 font-mono text-[11px] text-[#181715]"
                        />
                        <button
                          type="button"
                          onClick={handleCopyShareUrl}
                          className="inline-flex items-center gap-1 rounded bg-[#181715] px-2.5 py-1 text-[11px] font-medium text-white"
                        >
                          {copiedShareUrl ? (
                            <>
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setCompareSlug('peer26a');
                            setCompareMode(true);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#1B365D] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1B365D]"
                        >
                          <GitCompare className="h-3 w-3" aria-hidden="true" />
                          <span>Compare Head-to-Head</span>
                        </button>

                        <button
                          type="button"
                          disabled={publishBusy}
                          onClick={() => void handleRevokeWrap()}
                          className="inline-flex items-center gap-1 rounded border border-red-300 bg-white px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Revoke Link</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onOpenPassport}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-stone-600 hover:text-[#181715]"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Full Passport Booklet</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Deck Controls */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5">
          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-md border border-stone-300 px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:border-stone-500"
          >
            {autoPlay ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause Auto-Play</span>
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
              disabled={slideIndex === 0}
              onClick={() => {
                setAutoPlay(false);
                setSlideIndex((prev) => Math.max(0, prev - 1));
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-stone-300 px-3.5 py-1.5 text-xs font-medium text-[#181715] hover:border-stone-500 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={slideIndex === totalSlides - 1}
              onClick={() => {
                setAutoPlay(false);
                setSlideIndex((prev) => Math.min(totalSlides - 1, prev + 1));
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#181715] px-4 py-1.5 text-xs font-medium text-[#F7F4EE] hover:bg-stone-800 disabled:opacity-40"
            >
              <span>Next Slide</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
