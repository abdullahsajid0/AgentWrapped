import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AGENT_CATALOG,
  type AggregatedStats,
  type AgentId,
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
  formatPercent,
} from '../../../core/utils/formatters';
import {
  TokenSignatureSculpture,
  VelocityHorizonRibbon,
  WRAPPED_AGENT_PALETTE,
} from '../../../core/ui/GenerativeSignature';
import { CompareWrapsView, type PublicWrapSnapshot } from './CompareWrapsView';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Pause,
  Play,
  Trash2,
} from 'lucide-react';

interface WrappedStoryViewProps {
  profile: HolderProfile;
  stats: AggregatedStats;
  records: readonly SessionRecord[];
  hideCosts: boolean;
  onToggleHideCosts: () => void;
  onOpenOverview: () => void;
  onOpenExport: () => void;
  onGoToImport: () => void;
  initialCompareSlug?: string | null;
}

const SLIDE_META = [
  { id: 'scale', label: '01 · Scale', accent: '#FF5526' },
  { id: 'roster', label: '02 · Roster', accent: '#3B82F6' },
  { id: 'heatmap', label: '03 · 365 Days', accent: '#10B981' },
  { id: 'circadian', label: '04 · Rhythm', accent: '#F59E0B' },
  { id: 'models', label: '05 · Models', accent: '#A855F7' },
  { id: 'tools', label: '06 · Tool DNA', accent: '#14B8A6' },
  { id: 'archetype', label: '07 · Archetype', accent: '#FF5526' },
  { id: 'receipt', label: '08 · Receipt & Share', accent: '#3B82F6' },
] as const;

interface PublishedResult {
  slug: string;
  shareUrl: string;
  ogImagePath: string;
  deleteToken: string;
  payloadBytes: number;
}

function build365DayCells(
  records: readonly SessionRecord[],
  filterAgent: AgentId | 'all'
): Array<{ date: string; tokens: number; level: 0 | 1 | 2 | 3 | 4 }> {
  const byDate = new Map<string, number>();
  for (const r of records) {
    if (filterAgent !== 'all' && r.agent !== filterAgent) continue;
    const key = r.timestamp.slice(0, 10);
    const total = r.inputTokens + r.outputTokens + (r.cacheCreationTokens ?? 0) + r.reasoningTokens;
    byDate.set(key, (byDate.get(key) ?? 0) + total);
  }

  const values = Array.from(byDate.values()).sort((a, b) => a - b);
  const p25 = values[Math.floor(values.length * 0.25)] ?? 1;
  const p50 = values[Math.floor(values.length * 0.5)] ?? 2;
  const p75 = values[Math.floor(values.length * 0.75)] ?? 3;

  const cells: Array<{ date: string; tokens: number; level: 0 | 1 | 2 | 3 | 4 }> = [];
  const start = new Date(Date.UTC(2026, 0, 1));
  for (let i = 0; i < 365; i++) {
    const d = new Date(start.getTime() + i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const tok = byDate.get(iso) ?? 0;
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (tok > 0) {
      if (tok <= p25) level = 1;
      else if (tok <= p50) level = 2;
      else if (tok <= p75) level = 3;
      else level = 4;
    }
    cells.push({ date: iso, tokens: tok, level });
  }
  return cells;
}

function formatDateShort(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function WrappedStoryView({
  profile,
  stats,
  records,
  hideCosts,
  onToggleHideCosts,
  onOpenOverview,
  onOpenExport,
  onGoToImport,
  initialCompareSlug = null,
}: WrappedStoryViewProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [heatmapAgent, setHeatmapAgent] = useState<AgentId | 'all'>('all');
  const [redactProjects, setRedactProjects] = useState(true);
  const [showJsonPreview, setShowJsonPreview] = useState(false);

  const [published, setPublished] = useState<PublishedResult | null>(null);
  const [publishBusy, setPublishBusy] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [revoking, setRevoking] = useState(false);

  const [compareMode, setCompareMode] = useState(Boolean(initialCompareSlug));
  const [comparePeerSlug, setComparePeerSlug] = useState(initialCompareSlug || 'peer26a');

  const touchStartX = useRef<number | null>(null);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const integrity = useMemo(
    () => buildIntegrityReport(records, stats.longestStreakDays),
    [records, stats.longestStreakDays]
  );

  const totalDaySessions = integrity.weekdaySessions + integrity.weekendSessions;
  const weekdaySharePct =
    totalDaySessions > 0 ? (integrity.weekdaySessions / totalDaySessions) * 100 : 0;
  const weekendSharePct =
    totalDaySessions > 0 ? (integrity.weekendSessions / totalDaySessions) * 100 : 0;

  const heatmapCells = useMemo(
    () => build365DayCells(records, heatmapAgent),
    [records, heatmapAgent]
  );

  const heatmapActiveDays = useMemo(
    () => heatmapCells.filter((c) => c.tokens > 0).length,
    [heatmapCells]
  );

  const heatmapPeakCell = useMemo(() => {
    let best = heatmapCells[0];
    for (const c of heatmapCells) {
      if (c.tokens > (best?.tokens ?? 0)) best = c;
    }
    return best && best.tokens > 0 ? best : null;
  }, [heatmapCells]);

  const publishSnapshot = useMemo<PublicWrapSnapshot>(() => {
    return {
      v: 1,
      year: 2026,
      handle: profile.handle || 'builder',
      fullName: profile.fullName || '2026 Builder',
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
      topAgents: stats.agents.slice(0, 6).map((a) => ({
        id: a.agent,
        label: a.label,
        sharePct: Number(a.sharePct.toFixed(1)),
        tokens: a.totalTokens,
      })),
      topModels: stats.models.slice(0, 5).map((m) => ({
        name: cleanModelDisplayName(m.model),
        tokens: m.totalTokens,
      })),
      topTools: integrity.toolDna.slice(0, 6).map((t) => ({
        name: t.name,
        count: t.count,
      })),
      coverage: integrity.coverageReceipt.map((c) => ({
        agent: c.agent,
        days: c.coverageDays,
        quality: c.tokenQuality,
      })),
    };
  }, [profile, integrity, stats, hideCosts]);

  const payloadByteSize = useMemo(
    () => new TextEncoder().encode(JSON.stringify(publishSnapshot)).length,
    [publishSnapshot]
  );

  const goNext = useCallback(() => {
    setSlideIndex((prev) => Math.min(SLIDE_META.length - 1, prev + 1));
  }, []);

  const goPrev = useCallback(() => {
    setSlideIndex((prev) => Math.max(0, prev - 1));
  }, []);

  useEffect(() => {
    if (!isPlaying || isHovered || prefersReducedMotion || compareMode) return;
    if (slideIndex >= SLIDE_META.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setSlideIndex((prev) => Math.min(SLIDE_META.length - 1, prev + 1));
    }, 5200);
    return () => window.clearTimeout(timer);
  }, [isPlaying, isHovered, slideIndex, prefersReducedMotion, compareMode]);

  useEffect(() => {
    if (compareMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, compareMode]);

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
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Publish failed (${res.status})`);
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
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'Unable to publish wrap right now.');
    } finally {
      setPublishBusy(false);
    }
  };

  const handleRevokeWrap = async () => {
    if (!published) return;
    setRevoking(true);
    setPublishError(null);
    try {
      const res = await fetch(`/api/wraps/${published.slug}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${published.deleteToken}` },
      });
      if (!res.ok) throw new Error('Could not revoke link.');
      setPublished(null);
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'Revocation failed.');
    } finally {
      setRevoking(false);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!published) return;
    try {
      await navigator.clipboard.writeText(published.shareUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  if (stats.recordCount === 0) {
    return (
      <section className="mx-auto max-w-3xl px-5 py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-white">
          Your 2026 Wrapped is waiting for data
        </h1>
        <p className="mt-3 text-sm text-zinc-400">
          Run our one-line npx scanner or drop local logs to generate your 8-slide Wrapped story.
        </p>
        <button
          type="button"
          onClick={onGoToImport}
          className="mt-6 rounded-xl bg-[#FF5526] px-6 py-3 text-sm font-semibold text-white hover:bg-[#E04419]"
        >
          Import 2026 Activity
        </button>
      </section>
    );
  }

  if (compareMode) {
    return (
      <CompareWrapsView
        localWrap={publishSnapshot}
        initialPeerSlug={comparePeerSlug}
        onBack={() => setCompareMode(false)}
      />
    );
  }

  const maxHourly = Math.max(1, ...stats.hourly.map((h) => h.totalTokens));
  const currentAccent = SLIDE_META[slideIndex].accent;

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-10">
      {/* Minimal 8-segment chapter rail */}
      <div className="mb-6 flex items-center gap-2" role="tablist" aria-label="Wrapped slides">
        {SLIDE_META.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={idx === slideIndex}
            aria-label={s.label}
            onClick={() => {
              setSlideIndex(idx);
              setIsPlaying(false);
            }}
            className="h-1.5 flex-1 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5526]"
            style={{
              backgroundColor: idx <= slideIndex ? currentAccent : '#27272A',
            }}
          />
        ))}
      </div>

      {/* Main Graphic Poster Stage */}
      <div
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
          touchStartX.current = null;
          if (Math.abs(delta) > 48) {
            if (delta < 0) goNext();
            else goPrev();
          }
        }}
        className="relative flex min-h-[560px] flex-col justify-between overflow-hidden rounded-[24px] bg-[#111114] p-7 sm:p-11"
      >
        {/* Subtle top chapter line — zero decorative icons */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
          <span className="font-mono">
            {SLIDE_META[slideIndex].label}
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setComparePeerSlug('peer26a');
                setCompareMode(true);
              }}
              className="font-medium text-zinc-300 transition-colors hover:text-white whitespace-nowrap"
            >
              Compare Stack
            </button>
            <button
              type="button"
              onClick={onToggleHideCosts}
              className="font-medium text-zinc-400 transition-colors hover:text-white whitespace-nowrap"
            >
              {hideCosts ? 'Show Spend' : 'Hide Spend'}
            </button>
            <span className="hidden font-mono text-zinc-500 sm:inline">@{profile.handle}</span>
          </div>
        </div>

        {/* SLIDE CONTENT */}
        <div className="relative z-10 my-7 flex-1">
          {/* SLIDE 1: Scale & Monthly Velocity Ribbon */}
          {slideIndex === 0 && (
            <div>
              <p className="font-mono text-xs text-[#FF5526]">Your 2026 Scale</p>
              <h1 className="mt-3 font-display text-6xl font-extrabold tracking-tight text-white tabular-nums sm:text-7xl lg:text-8xl">
                {formatCompactTokens(stats.totalTokens)}
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-zinc-400">
                <span className="font-mono text-white tabular-nums">
                  {formatExactNumber(stats.totalTokens)}
                </span>{' '}
                tokens processed across{' '}
                <strong className="text-white">{stats.agents.length} coding agents</strong> and{' '}
                <strong className="text-white">
                  {integrity.deduplicatedActiveDays} deduplicated active days
                </strong>{' '}
                — equivalent to{' '}
                <strong className="text-white">
                  {Math.max(1, Math.round(stats.totalTokens / 115_000)).toLocaleString('en-US')}
                </strong>{' '}
                novels.
              </p>

              <div className="mt-8">
                <div className="mb-2 flex items-center justify-between text-xs text-zinc-500">
                  <span>Monthly Token Velocity</span>
                  <span className="font-mono text-zinc-300">
                    Peak: {stats.busiestMonth?.label ?? '—'}
                  </span>
                </div>
                <VelocityHorizonRibbon monthly={stats.monthly} accentHex="#FF5526" />
              </div>

              <dl className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-zinc-500">Active Days</dt>
                  <dd className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                    {integrity.deduplicatedActiveDays}/365
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Longest Streak</dt>
                  <dd className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                    {stats.longestStreakDays} days
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Clean Cache Hit</dt>
                  <dd className="mt-1 font-mono text-2xl font-semibold text-[#10B981] tabular-nums">
                    {formatPercent(integrity.cleanCacheHitRatePct)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">API-Equiv. Value</dt>
                  <dd className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                    {hideCosts ? 'Hidden' : formatCurrencyUsd(integrity.totalApiEquivalentUsd)}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* SLIDE 2: Multi-Agent Roster */}
          {slideIndex === 1 && (
            <div>
              <p className="font-mono text-xs text-[#3B82F6]">Multi-Agent Fleet</p>
              <h2 className="mt-2 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
                {stats.agents[0]?.label ?? 'Your Agent'} led with{' '}
                {formatPercent(stats.agents[0]?.sharePct ?? 0)}
              </h2>
              <p className="mt-2 text-sm text-zinc-400">
                Normalized on-device across every agent you ran in 2026.
              </p>

              {/* Graphic proportional bar */}
              <div className="mt-7 flex h-4 w-full overflow-hidden rounded-full bg-zinc-900">
                {stats.agents.map((a) => (
                  <div
                    key={a.agent}
                    style={{
                      width: `${Math.max(4, a.sharePct)}%`,
                      backgroundColor: WRAPPED_AGENT_PALETTE[a.agent],
                    }}
                  />
                ))}
              </div>

              <div className="mt-8 space-y-5">
                {stats.agents.slice(0, 5).map((agent, i) => {
                  const color = WRAPPED_AGENT_PALETTE[agent.agent];
                  return (
                    <div key={agent.agent}>
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="font-semibold text-white">
                          <span className="mr-3 font-mono text-xs text-zinc-500">0{i + 1}</span>
                          {agent.label}
                          <span className="ml-2.5 text-xs font-normal text-zinc-500">
                            {cleanModelDisplayName(agent.topModel)}
                          </span>
                        </span>
                        <span className="font-mono text-xs text-zinc-300 tabular-nums">
                          {formatCompactTokens(agent.totalTokens)} · {formatPercent(agent.sharePct)}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-900">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(3, agent.sharePct)}%`,
                            backgroundColor: color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SLIDE 3: Interactive 365-Day Heatmap */}
          {slideIndex === 2 && (
            <div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-[#10B981]">365-Day Contribution Field</p>
                  <h2 className="mt-2 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
                    {heatmapActiveDays} active days in 2026
                  </h2>
                </div>
                {heatmapPeakCell && (
                  <p className="font-mono text-xs text-zinc-400">
                    Peak:{' '}
                    <span className="text-white">
                      {formatDateShort(Date.parse(heatmapPeakCell.date))}
                    </span>{' '}
                    ({formatCompactTokens(heatmapPeakCell.tokens)})
                  </p>
                )}
              </div>

              {/* Clean segmented agent filters */}
              <div className="mt-5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setHeatmapAgent('all')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    heatmapAgent === 'all'
                      ? 'bg-white text-[#09090B]'
                      : 'bg-[#18181B] text-zinc-400 hover:text-white'
                  }`}
                >
                  All Agents
                </button>
                {stats.agents.map((a) => (
                  <button
                    key={a.agent}
                    type="button"
                    onClick={() => setHeatmapAgent(a.agent)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      heatmapAgent === a.agent
                        ? 'bg-white text-[#09090B]'
                        : 'bg-[#18181B] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>

              {/* 53-week × 7-day heatmap */}
              <div className="mt-6 overflow-x-auto rounded-2xl bg-[#09090B] p-5">
                <div className="grid min-w-[640px] grid-flow-col grid-rows-7 gap-[4px]">
                  {heatmapCells.map((cell) => {
                    const bg =
                      cell.level === 0
                        ? '#18181B'
                        : cell.level === 1
                          ? '#064E3B'
                          : cell.level === 2
                            ? '#047857'
                            : cell.level === 3
                              ? '#10B981'
                              : '#34D399';
                    return (
                      <div
                        key={cell.date}
                        title={`${cell.date}: ${formatCompactTokens(cell.tokens)} tokens`}
                        className="h-3.5 w-3.5 rounded-[3px]"
                        style={{ backgroundColor: bg }}
                      />
                    );
                  })}
                </div>
                <div className="mt-4 flex items-center justify-between font-mono text-[11px] text-zinc-500">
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
              <p className="font-mono text-xs text-[#F59E0B]">Circadian Rhythm</p>
              <h2 className="mt-2 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
                Peak flow hit at {stats.peakHourLabel}
              </h2>
              <p className="mt-2 text-sm text-zinc-400">
                {integrity.midnightSharePct >= 25
                  ? `${Math.round(integrity.midnightSharePct)}% of your sessions ran between 10 PM and 4 AM.`
                  : `${Math.round(weekdaySharePct)}% of your sessions ran on weekdays, ${Math.round(weekendSharePct)}% on weekends.`}
              </p>

              <div className="mt-8 rounded-2xl bg-[#09090B] p-6">
                <div className="flex h-44 items-end gap-1.5">
                  {stats.hourly.map((h) => {
                    const pct = Math.max(6, Math.round((h.totalTokens / maxHourly) * 100));
                    const isPeak = h.hour === stats.peakHour;
                    return (
                      <div
                        key={h.hour}
                        className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                        title={`${String(h.hour).padStart(2, '0')}:00 — ${formatCompactTokens(h.totalTokens)}`}
                      >
                        <div
                          className="w-full rounded-t-sm"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: isPeak ? '#FF5526' : '#F59E0B',
                            opacity: isPeak ? 1 : 0.35 + (pct / 100) * 0.5,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 flex justify-between font-mono text-[11px] text-zinc-500">
                  <span>00:00</span>
                  <span>06:00</span>
                  <span>12:00</span>
                  <span>18:00</span>
                  <span>23:00</span>
                </div>
              </div>

              <dl className="mt-7 grid grid-cols-3 gap-6">
                <div>
                  <dt className="text-xs text-zinc-500">Weekday Share</dt>
                  <dd className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                    {formatPercent(weekdaySharePct)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Weekend Share</dt>
                  <dd className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                    {formatPercent(weekendSharePct)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Late-Night (22–04h)</dt>
                  <dd className="mt-1 font-mono text-2xl font-semibold text-[#F59E0B] tabular-nums">
                    {formatPercent(integrity.midnightSharePct)}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* SLIDE 5: Model Arena & Cache Economics */}
          {slideIndex === 4 && (
            <div>
              <p className="font-mono text-xs text-[#A855F7]">Model Arena &amp; Cache Economics</p>
              <h2 className="mt-2 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
                {stats.models[0] ? cleanModelDisplayName(stats.models[0].model) : 'Frontier Model'} led your stack
              </h2>

              <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  {stats.models.slice(0, 5).map((m, idx) => (
                    <div key={m.model}>
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium text-white">
                          <span className="mr-2.5 font-mono text-xs text-zinc-500">0{idx + 1}</span>
                          {cleanModelDisplayName(m.model)}
                        </span>
                        <span className="font-mono text-xs text-zinc-300 tabular-nums">
                          {formatCompactTokens(m.totalTokens)}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-900">
                        <div
                          className="h-full rounded-full bg-[#A855F7]"
                          style={{
                            width: `${Math.max(4, m.sharePct)}%`,
                            opacity: 1 - idx * 0.14,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl bg-[#09090B] p-6 lg:col-span-5">
                  <p className="font-mono text-xs text-zinc-500">Clean Prompt Cache Hit Rate</p>
                  <p className="mt-2 font-display text-5xl font-bold text-[#10B981] tabular-nums">
                    {formatPercent(integrity.cleanCacheHitRatePct)}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    Computed strictly over cache-reporting agents (excluding Cursor so missing
                    local cache data never drags down your ratio).
                  </p>

                  {!hideCosts && (
                    <dl className="mt-6 space-y-2.5 pt-4 text-xs">
                      <div className="flex justify-between">
                        <dt className="text-zinc-400">API-Equivalent Value</dt>
                        <dd className="font-mono font-semibold text-white tabular-nums">
                          {formatCurrencyUsd(integrity.totalApiEquivalentUsd)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-zinc-400">Saved via Prompt Caching</dt>
                        <dd className="font-mono font-semibold text-[#10B981] tabular-nums">
                          {formatCurrencyUsd(integrity.totalCacheSavingsUsd)}
                        </dd>
                      </div>
                    </dl>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 6: Tool DNA */}
          {slideIndex === 5 && (
            <div>
              <p className="font-mono text-xs text-[#14B8A6]">Agent Tool DNA</p>
              <h2 className="mt-2 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
                {stats.totalToolCalls.toLocaleString('en-US')} autonomous tool actions
              </h2>
              <p className="mt-2 text-sm text-zinc-400">
                Tool names counted locally; raw shell commands and code diffs are never persisted.
              </p>

              <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {integrity.toolDna.map((tool, i) => (
                  <div key={tool.name} className="rounded-xl bg-[#09090B] p-4">
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="font-mono font-semibold text-white">{tool.name}</span>
                      <span className="font-mono text-xs text-zinc-400 tabular-nums">
                        {tool.count.toLocaleString('en-US')} ({formatPercent(tool.sharePct)})
                      </span>
                    </div>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                      <div
                        className="h-full rounded-full bg-[#14B8A6]"
                        style={{
                          width: `${Math.max(8, tool.sharePct * 2.2)}%`,
                          opacity: 1 - i * 0.1,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 7: Generative Signature & Engineering Archetype (Zero Visa Stamps!) */}
          {slideIndex === 6 && (
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <p className="font-mono text-xs text-[#FF5526]">Your 2026 Archetype</p>
                <h2 className="mt-2 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
                  {integrity.archetype.title}
                </h2>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-300">
                  {integrity.archetype.summary}
                </p>
                <p className="mt-4 font-mono text-xs text-zinc-400">
                  Computed deterministically on-device · {integrity.archetype.triggerReason}
                </p>

                <dl className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-zinc-500">Sessions</dt>
                    <dd className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                      {stats.totalSessions.toLocaleString('en-US')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500">Top Tool</dt>
                    <dd className="mt-1 font-mono text-xl font-semibold text-white">
                      {integrity.toolDna[0]?.name ?? 'Edit'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500">Peak Hour</dt>
                    <dd className="mt-1 font-mono text-xl font-semibold text-white">
                      {stats.peakHourLabel}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mx-auto aspect-square w-full max-w-[280px] lg:col-span-5">
                <TokenSignatureSculpture stats={stats} />
              </div>
            </div>
          )}

          {/* SLIDE 8: Honest Data Coverage Receipt & Share Studio */}
          {slideIndex === 7 && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              {/* Left 7 Cols: High-Contrast Thermal Coverage Receipt */}
              <div className="rounded-2xl bg-[#09090B] p-6 font-mono text-xs text-zinc-200 lg:col-span-7">
                <div className="flex items-center justify-between pb-4 text-zinc-400">
                  <span className="font-semibold text-white">DATA COVERAGE RECEIPT · 2026</span>
                  <span>LOCAL AUDIT</span>
                </div>

                <div className="space-y-4">
                  {integrity.coverageReceipt.map((cov) => (
                    <div key={cov.agent}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">
                          {AGENT_CATALOG[cov.agent].label}
                        </span>
                        <span className="text-zinc-400">
                          {cov.tokenQuality.toUpperCase()} · {cov.coverageDays}D
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        {formatDateShort(cov.firstTimestampMs)} → {formatDateShort(cov.lastTimestampMs)}
                      </p>
                      {cov.retentionWarning && (
                        <p className="mt-1 text-[11px] text-amber-400/90">{cov.retentionWarning}</p>
                      )}
                      {cov.recommendation && (
                        <p className="mt-0.5 text-[11px] text-zinc-400">{cov.recommendation}</p>
                      )}
                    </div>
                  ))}
                </div>

                {!hideCosts && (
                  <div className="mt-6 flex items-center justify-between pt-4 text-white">
                    <span className="text-zinc-400">API-EQUIV. VALUE (NOT PLAN COST)</span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrencyUsd(integrity.totalApiEquivalentUsd)}
                    </span>
                  </div>
                )}
              </div>

              {/* Right 5 Cols: Share & Export Studio */}
              <div className="flex flex-col justify-between lg:col-span-5">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    Share or Export Poster
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    Nothing leaves your device unless you explicitly click Publish below.
                  </p>

                  <div className="mt-5 space-y-3 text-xs">
                    <label className="flex cursor-pointer items-center justify-between">
                      <span className="text-zinc-300">Mask workspace names (Project A)</span>
                      <input
                        type="checkbox"
                        checked={redactProjects}
                        onChange={(e) => setRedactProjects(e.target.checked)}
                        className="h-4 w-4 accent-[#FF5526]"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between">
                      <span className="text-zinc-300">Hide API-equivalent spend</span>
                      <input
                        type="checkbox"
                        checked={hideCosts}
                        onChange={onToggleHideCosts}
                        className="h-4 w-4 accent-[#FF5526]"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowJsonPreview((v) => !v)}
                    className="mt-4 text-xs font-medium text-zinc-300 underline underline-offset-4 hover:text-white"
                  >
                    {showJsonPreview
                      ? 'Hide redacted JSON payload'
                      : `Inspect exact ~${(payloadByteSize / 1024).toFixed(1)} KB payload`}
                  </button>

                  {showJsonPreview && (
                    <pre className="mt-2 max-h-36 overflow-auto rounded-xl bg-[#09090B] p-3 font-mono text-[10px] text-zinc-300">
                      {JSON.stringify(publishSnapshot, null, 2)}
                    </pre>
                  )}

                  {publishError && (
                    <p role="alert" className="mt-2 text-xs font-medium text-red-400">
                      {publishError}
                    </p>
                  )}

                  {!published ? (
                    <div className="mt-6 space-y-2.5">
                      <button
                        type="button"
                        disabled={publishBusy}
                        onClick={() => void handlePublishWrap()}
                        className="min-h-[44px] w-full rounded-xl bg-[#FF5526] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#E04419] disabled:opacity-50"
                      >
                        {publishBusy ? 'Publishing...' : 'Publish Share Link'}
                      </button>

                      <button
                        type="button"
                        onClick={onOpenExport}
                        className="min-h-[44px] w-full rounded-xl bg-[#18181B] px-4 py-2.5 text-xs font-medium text-zinc-100 transition-colors hover:bg-zinc-800"
                      >
                        Download Wrapped Poster PNG
                      </button>
                    </div>
                  ) : (
                    <div className="mt-5 space-y-3 rounded-xl bg-[#09090B] p-4">
                      <p className="text-xs font-medium text-[#10B981]">
                        Published ({published.payloadBytes} bytes · 1200×630 OG card ready)
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={published.shareUrl}
                          aria-label="Published share link"
                          className="w-full rounded-lg bg-[#18181B] px-2.5 py-2 font-mono text-[11px] text-white"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCopyShareUrl()}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#09090B] whitespace-nowrap shrink-0"
                        >
                          {copiedUrl ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setComparePeerSlug('peer26a');
                            setCompareMode(true);
                          }}
                          className="rounded-lg bg-[#18181B] px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 whitespace-nowrap"
                        >
                          Compare Head-to-Head
                        </button>
                        <button
                          type="button"
                          disabled={revoking}
                          onClick={() => void handleRevokeWrap()}
                          className="inline-flex items-center gap-1 rounded-lg bg-red-950/70 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-900/70 whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{revoking ? 'Revoking...' : 'Revoke Link'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onOpenOverview}
                  className="mt-6 text-left text-xs font-medium text-zinc-400 underline underline-offset-4 hover:text-white"
                >
                  Back to Wrapped Overview
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Clean Bottom Slide Controls */}
        <div className="relative z-10 flex items-center justify-between pt-4">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            disabled={prefersReducedMotion}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#18181B] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-40 whitespace-nowrap"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause</span>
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
              onClick={goPrev}
              disabled={slideIndex === 0}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#18181B] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-35 whitespace-nowrap"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={slideIndex === SLIDE_META.length - 1}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#09090B] transition-colors hover:bg-zinc-200 disabled:opacity-35 whitespace-nowrap"
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
