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
import { exportStoryDeckPdf, PRINT_EDITIONS } from '../../social_share';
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

interface SlideTheme {
  readonly id: string;
  readonly label: string;
  readonly bg: string;
  readonly ink: string;
  readonly muted: string;
  readonly accent: string;
  readonly rail: string;
  readonly controlBg: string;
  readonly border: string;
}

const SLIDE_THEMES: readonly SlideTheme[] = [
  {
    id: 'scale',
    label: '01 · Scale',
    bg: '#FFFFFF',
    ink: '#171614',
    muted: '#6B665E',
    accent: '#E03E26',
    rail: '#E03E26',
    controlBg: '#F2EFE9',
    border: '#E2DDD4',
  },
  {
    id: 'roster',
    label: '02 · Agents',
    bg: '#1841C4',
    ink: '#FFFFFF',
    muted: 'rgba(255,255,255,0.74)',
    accent: '#FFD147',
    rail: '#1841C4',
    controlBg: 'rgba(255,255,255,0.14)',
    border: 'rgba(255,255,255,0.18)',
  },
  {
    id: 'heatmap',
    label: '03 · 365 Days',
    bg: '#FAF8F4',
    ink: '#171614',
    muted: '#6B665E',
    accent: '#126E4D',
    rail: '#126E4D',
    controlBg: '#EAE5DC',
    border: '#E2DDD4',
  },
  {
    id: 'circadian',
    label: '04 · Rhythm',
    bg: '#F5B82E',
    ink: '#171614',
    muted: 'rgba(23,22,20,0.68)',
    accent: '#D9381E',
    rail: '#D9381E',
    controlBg: 'rgba(23,22,20,0.09)',
    border: 'rgba(23,22,20,0.14)',
  },
  {
    id: 'models',
    label: '05 · Models',
    bg: '#124734',
    ink: '#F7F5F0',
    muted: 'rgba(247,245,240,0.74)',
    accent: '#CBEF68',
    rail: '#124734',
    controlBg: 'rgba(247,245,240,0.12)',
    border: 'rgba(247,245,240,0.18)',
  },
  {
    id: 'tools',
    label: '06 · Tool DNA',
    bg: '#F7EAE4',
    ink: '#171614',
    muted: '#655A54',
    accent: '#1841C4',
    rail: '#1841C4',
    controlBg: 'rgba(23,22,20,0.07)',
    border: '#E7D5CC',
  },
  {
    id: 'archetype',
    label: '07 · Archetype',
    bg: '#1841C4',
    ink: '#FFFFFF',
    muted: 'rgba(255,255,255,0.76)',
    accent: '#FFD147',
    rail: '#1841C4',
    controlBg: 'rgba(255,255,255,0.14)',
    border: 'rgba(255,255,255,0.18)',
  },
  {
    id: 'receipt',
    label: '08 · Share',
    bg: '#FFFFFF',
    ink: '#171614',
    muted: '#6B665E',
    accent: '#1841C4',
    rail: '#171614',
    controlBg: '#F2EFE9',
    border: '#E2DDD4',
  },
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
    const total = r.inputTokens + r.outputTokens + r.reasoningTokens;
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
  const [navDirection, setNavDirection] = useState<'next' | 'prev'>('next');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [heatmapAgent, setHeatmapAgent] = useState<AgentId | 'all'>('all');
  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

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
      handle: profile.handle || 'you',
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
    setNavDirection('next');
    setSlideIndex((prev) => Math.min(SLIDE_THEMES.length - 1, prev + 1));
  }, []);

  const goPrev = useCallback(() => {
    setNavDirection('prev');
    setSlideIndex((prev) => Math.max(0, prev - 1));
  }, []);

  useEffect(() => {
    if (!isPlaying || isHovered || prefersReducedMotion || compareMode) return;
    const timer = window.setInterval(() => {
      setNavDirection('next');
      setSlideIndex((prev) => {
        if (prev >= SLIDE_THEMES.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 5200);
    return () => window.clearInterval(timer);
  }, [isPlaying, isHovered, prefersReducedMotion, compareMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (compareMode) return;
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, compareMode]);

  const handlePublish = async () => {
    setPublishBusy(true);
    setPublishError(null);
    try {
      const res = await fetch('/api/wraps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(publishSnapshot),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to publish shareable wrap.');
      }
      const shareUrl = `${window.location.origin}${data.sharePath}`;
      setPublished({
        slug: data.slug,
        shareUrl,
        ogImagePath: data.ogImagePath,
        deleteToken: data.deleteToken,
        payloadBytes: data.payloadBytes,
      });
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'Unable to publish right now.');
    } finally {
      setPublishBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (!published) return;
    setRevoking(true);
    setPublishError(null);
    try {
      const res = await fetch(`/api/wraps/${published.slug}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${published.deleteToken}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to revoke published link.');
      }
      setPublished(null);
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'Unable to revoke link.');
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
      // Ignore clipboard restriction
    }
  };

  if (compareMode) {
    return (
      <CompareWrapsView
        mySnapshot={publishSnapshot}
        initialPeerSlug={comparePeerSlug}
        onBack={() => setCompareMode(false)}
      />
    );
  }

  if (records.length === 0) {
    return (
      <section className="mx-auto max-w-2xl px-5 py-16 text-center">
        <h1 className="font-display text-3xl font-bold text-[#171614]">
          No 2026 telemetry loaded yet
        </h1>
        <p className="mt-3 text-sm text-[#57534E]">
          Run <code className="font-mono text-[#171614]">npx -y github:abdullahsajid0/AgentWrapped</code> or upload your
          local logs to view your 8-slide 2026 Wrapped.
        </p>
        <button
          type="button"
          onClick={onGoToImport}
          className="mt-6 rounded-xl bg-[#1841C4] px-6 py-3 text-sm font-semibold text-white hover:bg-[#13349F]"
        >
          Upload Local Logs
        </button>
      </section>
    );
  }

  const maxHourly = Math.max(1, ...stats.hourly.map((h) => h.totalTokens));
  const theme = SLIDE_THEMES[slideIndex];
  const isDarkSlide = theme.bg === '#1841C4' || theme.bg === '#124734';

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-10">
      {/* 8-segment chapter rail with clickable chapter labels */}
      <div className="mb-5" role="tablist" aria-label="Wrapped slides">
        <div className="grid grid-cols-8 gap-2">
          {SLIDE_THEMES.map((s, idx) => {
            const isPast = idx < slideIndex;
            const isCurrent = idx === slideIndex;
            const isAutoAnimating = isCurrent && isPlaying && !isHovered && !prefersReducedMotion;
            const shortLabel = s.label.replace(/^\d+\s*·\s*/, '');
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                aria-label={s.label}
                onClick={() => {
                  setNavDirection(idx >= slideIndex ? 'next' : 'prev');
                  setSlideIndex(idx);
                  setIsPlaying(false);
                }}
                className="group flex flex-col items-stretch text-left"
              >
                <span
                  className="relative h-1.5 w-full overflow-hidden rounded-full transition-colors"
                  style={{
                    backgroundColor: isPast ? theme.rail : '#DFDAD0',
                  }}
                >
                  {isCurrent && (
                    <span
                      key={`fill-${slideIndex}-${isAutoAnimating ? 'play' : 'idle'}`}
                      className={`block h-full w-full rounded-full ${
                        isAutoAnimating ? 'aw-progress-fill' : ''
                      }`}
                      style={{ backgroundColor: theme.rail }}
                    />
                  )}
                </span>
                <span
                  className={`mt-1.5 hidden truncate font-mono text-[10px] transition-colors sm:block ${
                    isCurrent
                      ? 'font-bold text-[#171614]'
                      : 'text-[#6B665E] group-hover:text-[#171614]'
                  }`}
                >
                  {shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Editorial Print Poster Stage */}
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
        className="relative flex min-h-[560px] flex-col justify-between overflow-hidden rounded-[24px] p-7 transition-colors duration-300 sm:p-11"
        style={{
          backgroundColor: theme.bg,
          color: theme.ink,
          border: `1px solid ${theme.border}`,
        }}
      >
        {/* Top bar inside poster */}
        <div
          className="relative z-10 flex flex-wrap items-center justify-between gap-3 text-xs"
          style={{ color: theme.muted }}
        >
          <span className="font-mono font-medium">{theme.label}</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setComparePeerSlug('peer26a');
                setCompareMode(true);
              }}
              className="font-medium underline-offset-4 hover:underline whitespace-nowrap"
              style={{ color: theme.ink }}
            >
              Compare Stack
            </button>
            <button
              type="button"
              onClick={onToggleHideCosts}
              className="font-medium underline-offset-4 hover:underline whitespace-nowrap"
            >
              {hideCosts ? 'Show Spend' : 'Hide Spend'}
            </button>
            {profile.handle && (
              <span className="hidden font-mono sm:inline">@{profile.handle}</span>
            )}
          </div>
        </div>

        {/* SLIDE BODY */}
        <div
          key={slideIndex}
          className={`relative z-10 my-7 flex-1 ${
            navDirection === 'next' ? 'aw-slide-next' : 'aw-slide-prev'
          }`}
        >
          {/* SLIDE 1: Scale & Velocity */}
          {slideIndex === 0 && (
            <div>
              <p className="font-mono text-xs font-semibold" style={{ color: theme.accent }}>
                Your 2026 Scale
              </p>
              <h1 className="mt-2 font-display text-6xl font-extrabold tracking-tight tabular-nums sm:text-7xl lg:text-8xl">
                {formatCompactTokens(stats.totalTokens)}
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-relaxed" style={{ color: theme.muted }}>
                <span className="font-mono font-semibold text-[#171614] tabular-nums">
                  {formatExactNumber(stats.totalTokens)}
                </span>{' '}
                tokens processed across{' '}
                <strong className="text-[#171614]">{stats.agents.length} coding agents</strong> and{' '}
                <strong className="text-[#171614]">
                  {integrity.deduplicatedActiveDays} active days
                </strong>{' '}
                — roughly{' '}
                <strong className="text-[#171614]">
                  {Math.max(1, Math.round(stats.totalTokens / 115_000)).toLocaleString('en-US')}
                </strong>{' '}
                novels worth of context.
              </p>

              <div className="mt-8">
                <div className="mb-2 flex items-center justify-between text-xs text-[#6B665E]">
                  <span>Monthly Token Rhythm</span>
                  <span className="font-mono">Peak: {stats.busiestMonth?.label ?? '—'}</span>
                </div>
                <VelocityHorizonRibbon
                  monthly={stats.monthly}
                  accentHex="#E03E26"
                  labelColor="#6B665E"
                />
              </div>

              <dl className="mt-7 grid grid-cols-2 gap-6 border-t border-[#E8E4DC] pt-6 sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-[#6B665E]">Active Days</dt>
                  <dd className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {integrity.deduplicatedActiveDays}/365
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#6B665E]">Peak Streak</dt>
                  <dd className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {stats.longestStreakDays} days
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#6B665E]">Clean Cache Hit</dt>
                  <dd className="mt-1 font-mono text-2xl font-bold text-[#126E4D] tabular-nums">
                    {formatPercent(integrity.cleanCacheHitRatePct)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#6B665E]">API-Equiv. Value</dt>
                  <dd className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {hideCosts ? 'Hidden' : formatCurrencyUsd(integrity.totalApiEquivalentUsd)}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* SLIDE 2: Agent Roster (Ultramarine Cobalt Print) */}
          {slideIndex === 1 && (
            <div>
              <p className="font-mono text-xs font-semibold" style={{ color: theme.accent }}>
                Your Coding Crew
              </p>
              <h2 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">
                {stats.agents[0]?.label ?? 'Your Lead Agent'} led with{' '}
                {formatPercent(stats.agents[0]?.sharePct ?? 0)}
              </h2>
              <p className="mt-2 text-sm" style={{ color: theme.muted }}>
                Every coding agent you shipped with in 2026, normalized on-device.
              </p>

              <div className="mt-8 space-y-5">
                {stats.agents.slice(0, 5).map((agent, i) => (
                  <div key={agent.agent}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-semibold text-white">
                        <span className="mr-3 font-mono text-xs text-white/60">0{i + 1}</span>
                        {agent.label}
                        <span className="ml-2.5 text-xs font-normal text-white/65">
                          {cleanModelDisplayName(agent.topModel)}
                        </span>
                      </span>
                      <span className="font-mono text-xs text-white/90 tabular-nums">
                        {formatCompactTokens(agent.totalTokens)} · {formatPercent(agent.sharePct)}
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(4, agent.sharePct)}%`,
                          backgroundColor: i === 0 ? '#FFD147' : i === 1 ? '#FF6B4A' : '#FFFFFF',
                          opacity: i >= 2 ? 0.8 - (i - 2) * 0.18 : 1,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 3: 365-Day Contribution Heatmap (Warm Paper + Forest Ink) */}
          {slideIndex === 2 && (
            <div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-[#126E4D]">
                    365-Day Consistency Field
                  </p>
                  <h2 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">
                    {heatmapActiveDays} active days in 2026
                  </h2>
                </div>
                {heatmapPeakCell && (
                  <p className="font-mono text-xs text-[#6B665E]">
                    Biggest day:{' '}
                    <span className="font-semibold text-[#171614]">
                      {formatDateShort(Date.parse(heatmapPeakCell.date))}
                    </span>{' '}
                    ({formatCompactTokens(heatmapPeakCell.tokens)})
                  </p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setHeatmapAgent('all')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    heatmapAgent === 'all'
                      ? 'bg-[#171614] text-white'
                      : 'bg-[#EAE5DC] text-[#57534E] hover:text-[#171614]'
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
                        ? 'bg-[#171614] text-white'
                        : 'bg-[#EAE5DC] text-[#57534E] hover:text-[#171614]'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>

              <div className="mt-6 overflow-x-auto rounded-2xl border border-[#E2DDD4] bg-white p-5">
                <div className="grid min-w-[640px] grid-flow-col grid-rows-7 gap-[4px]">
                  {heatmapCells.map((cell) => {
                    const bg =
                      cell.level === 0
                        ? '#EFECE5'
                        : cell.level === 1
                          ? '#BCE3CE'
                          : cell.level === 2
                            ? '#6DC196'
                            : cell.level === 3
                              ? '#1E8A5E'
                              : '#124734';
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
                <div className="mt-4 flex items-center justify-between font-mono text-[11px] text-[#6B665E]">
                  <span>Jan 1, 2026</span>
                  <span>Longest streak: {stats.longestStreakDays} consecutive days</span>
                  <span>Dec 31, 2026</span>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 4: Circadian Rhythm (Sunprint Marigold) */}
          {slideIndex === 3 && (
            <div>
              <p className="font-mono text-xs font-bold text-[#B32D17]">Circadian Flow</p>
              <h2 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">
                Your peak flow hit at {stats.peakHourLabel}
              </h2>
              <p className="mt-2 text-sm text-[#171614]/75">
                {integrity.midnightSharePct >= 25
                  ? `${Math.round(integrity.midnightSharePct)}% of your sessions ran between 10 PM and 4 AM.`
                  : `${Math.round(weekdaySharePct)}% of your sessions ran on weekdays and ${Math.round(weekendSharePct)}% on weekends.`}
              </p>

              <div className="mt-7 rounded-2xl bg-[#171614]/8 p-6">
                <div className="flex h-44 items-end gap-1.5">
                  {stats.hourly.map((h) => {
                    const pct = Math.max(7, Math.round((h.totalTokens / maxHourly) * 100));
                    const isPeak = h.hour === stats.peakHour;
                    return (
                      <div
                        key={h.hour}
                        className="flex h-full flex-1 flex-col items-center justify-end"
                        title={`${String(h.hour).padStart(2, '0')}:00 — ${formatCompactTokens(h.totalTokens)}`}
                      >
                        <div
                          className="w-full rounded-t-sm"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: isPeak ? '#D9381E' : '#171614',
                            opacity: isPeak ? 1 : 0.25 + (pct / 100) * 0.65,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 flex justify-between font-mono text-[11px] text-[#171614]/70">
                  <span>00:00</span>
                  <span>06:00</span>
                  <span>12:00</span>
                  <span>18:00</span>
                  <span>23:00</span>
                </div>
              </div>

              <dl className="mt-6 grid grid-cols-3 gap-6">
                <div>
                  <dt className="text-xs text-[#171614]/70">Weekdays</dt>
                  <dd className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {formatPercent(weekdaySharePct)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#171614]/70">Weekends</dt>
                  <dd className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {formatPercent(weekendSharePct)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#171614]/70">Late-Night (22–04h)</dt>
                  <dd className="mt-1 font-mono text-2xl font-bold text-[#B32D17] tabular-nums">
                    {formatPercent(integrity.midnightSharePct)}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* SLIDE 5: Models & Cache Economics (Botanical Forest) */}
          {slideIndex === 4 && (
            <div>
              <p className="font-mono text-xs font-semibold text-[#CBEF68]">
                Models &amp; Cache Efficiency
              </p>
              <h2 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">
                {stats.models[0] ? cleanModelDisplayName(stats.models[0].model) : 'Frontier Model'} led your year
              </h2>

              <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  {stats.models.slice(0, 5).map((m, idx) => (
                    <div key={m.model}>
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium text-[#F7F5F0]">
                          <span className="mr-2.5 font-mono text-xs text-white/55">0{idx + 1}</span>
                          {cleanModelDisplayName(m.model)}
                        </span>
                        <span className="font-mono text-xs text-white/80 tabular-nums">
                          {formatCompactTokens(m.totalTokens)}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/12">
                        <div
                          className="h-full rounded-full bg-[#CBEF68]"
                          style={{
                            width: `${Math.max(4, m.sharePct)}%`,
                            opacity: 1 - idx * 0.14,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl bg-white/8 p-6 lg:col-span-5">
                  <p className="font-mono text-xs text-white/70">Clean Cache Hit Rate</p>
                  <p className="mt-2 font-display text-5xl font-bold text-[#CBEF68] tabular-nums">
                    {formatPercent(integrity.cleanCacheHitRatePct)}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-white/75">
                    Measured strictly over cache-reporting agents (excluding Cursor so missing
                    local cache stats never skew your score).
                  </p>

                  {!hideCosts && (
                    <dl className="mt-6 space-y-2 border-t border-white/15 pt-4 text-xs">
                      <div className="flex justify-between">
                        <dt className="text-white/70">API-Equivalent Value</dt>
                        <dd className="font-mono font-semibold text-white tabular-nums">
                          {formatCurrencyUsd(integrity.totalApiEquivalentUsd)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-white/70">Saved via Caching</dt>
                        <dd className="font-mono font-semibold text-[#CBEF68] tabular-nums">
                          {formatCurrencyUsd(integrity.totalCacheSavingsUsd)}
                        </dd>
                      </div>
                    </dl>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 6: Tool DNA (Soft Blush Editorial Paper) */}
          {slideIndex === 5 && (
            <div>
              <p className="font-mono text-xs font-semibold text-[#1841C4]">Agent Tool DNA</p>
              <h2 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">
                {stats.totalToolCalls.toLocaleString('en-US')} autonomous tool actions
              </h2>
              <p className="mt-2 text-sm text-[#655A54]">
                Tool names tallied locally — raw shell arguments and code diffs are never saved.
              </p>

              <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {integrity.toolDna.map((tool, i) => (
                  <div key={tool.name} className="rounded-xl bg-white/75 p-4">
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="font-mono font-semibold text-[#171614]">{tool.name}</span>
                      <span className="font-mono text-xs text-[#655A54] tabular-nums">
                        {tool.count.toLocaleString('en-US')} ({formatPercent(tool.sharePct)})
                      </span>
                    </div>
                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E7D5CC]">
                      <div
                        className="h-full rounded-full bg-[#1841C4]"
                        style={{
                          width: `${Math.max(8, tool.sharePct * 2.2)}%`,
                          opacity: 1 - i * 0.12,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 7: Archetype & Generative Sculpture (Ultramarine Print) */}
          {slideIndex === 6 && (
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <p className="font-mono text-xs font-semibold text-[#FFD147]">
                  Your 2026 Coding Archetype
                </p>
                <h2 className="mt-2 font-display text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
                  {integrity.archetype.title}
                </h2>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-white/85">
                  {integrity.archetype.summary}
                </p>
                <p className="mt-3 font-mono text-xs text-white/70">
                  Deterministic on-device score · {integrity.archetype.triggerReason}
                </p>

                <dl className="mt-8 grid grid-cols-3 gap-6">
                  <div>
                    <dt className="text-xs text-white/65">Sessions</dt>
                    <dd className="mt-1 font-mono text-xl font-bold tabular-nums">
                      {stats.totalSessions.toLocaleString('en-US')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-white/65">Top Tool</dt>
                    <dd className="mt-1 font-mono text-xl font-bold">
                      {integrity.toolDna[0]?.name ?? 'Edit'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-white/65">Peak Hour</dt>
                    <dd className="mt-1 font-mono text-xl font-bold">
                      {stats.peakHourLabel}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="relative mx-auto aspect-square w-full max-w-[270px] lg:col-span-5">
                <TokenSignatureSculpture
                  stats={stats}
                  theme={PRINT_EDITIONS.cobalt.sculpture}
                />
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-[10px] tracking-widest text-white/70">PEAK</span>
                  <span className="mt-0.5 font-mono text-xs font-bold text-white">
                    {stats.peakHourLabel}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 8: Paper Coverage Receipt & TikTok/LinkedIn/X Export */}
          {slideIndex === 7 && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="rounded-2xl border border-dashed border-[#CFCAC0] bg-[#FAF8F4] p-6 font-mono text-xs text-[#171614] lg:col-span-7">
                <div className="flex items-center justify-between border-b border-dashed border-[#D6D0C5] pb-3.5 text-[#6B665E]">
                  <span className="font-bold text-[#171614]">DATA COVERAGE RECEIPT · 2026</span>
                  <span>LOCAL AUDIT</span>
                </div>

                <div className="mt-4 space-y-4">
                  {integrity.coverageReceipt.map((cov) => (
                    <div key={cov.agent}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#171614]">
                          {AGENT_CATALOG[cov.agent].label}
                        </span>
                        <span className="text-[#6B665E]">
                          {cov.tokenQuality.toUpperCase()} · {cov.coverageDays}D
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#6B665E]">
                        {formatDateShort(cov.firstTimestampMs)} → {formatDateShort(cov.lastTimestampMs)}
                      </p>
                      {cov.retentionWarning && (
                        <p className="mt-1 text-[11px] text-[#B45309]">{cov.retentionWarning}</p>
                      )}
                    </div>
                  ))}
                </div>

                {!hideCosts && (
                  <div className="mt-5 flex items-center justify-between border-t border-dashed border-[#D6D0C5] pt-3.5">
                    <span className="text-[#6B665E]">API-EQUIV. VALUE (NOT PLAN COST)</span>
                    <span className="font-bold tabular-nums">
                      {formatCurrencyUsd(integrity.totalApiEquivalentUsd)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-between lg:col-span-5">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#171614]">
                    Share on TikTok, LinkedIn, or X
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
                    Export crisp posters locally, or optionally publish a revocable summary link.
                  </p>

                  <div className="mt-5 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#57534E]">Workspace paths &amp; prompts</span>
                      <span className="font-mono text-[11px] font-semibold text-[#126E4D]">
                        Never included
                      </span>
                    </div>
                    <label className="flex cursor-pointer items-center justify-between">
                      <span className="text-[#57534E]">Hide API-equivalent spend</span>
                      <input
                        type="checkbox"
                        checked={hideCosts}
                        onChange={onToggleHideCosts}
                        className="h-4 w-4 accent-[#1841C4]"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowJsonPreview((v) => !v)}
                    className="mt-3 font-mono text-[11px] text-[#6B665E] underline underline-offset-4 hover:text-[#171614]"
                  >
                    {showJsonPreview
                      ? 'Hide share payload'
                      : `Inspect exact ~${(payloadByteSize / 1024).toFixed(1)} KB payload`}
                  </button>

                  {showJsonPreview && (
                    <pre className="mt-2.5 max-h-36 overflow-auto rounded-xl bg-[#F4F1EA] p-3 font-mono text-[10px] leading-relaxed text-[#171614]">
                      {JSON.stringify(publishSnapshot, null, 2)}
                    </pre>
                  )}

                  {publishError && (
                    <p className="mt-3 text-xs text-[#C82315]">{publishError}</p>
                  )}

                  <div className="mt-5 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const res = exportStoryDeckPdf({
                          format: 'linkedin',
                          profile,
                          stats,
                          integrity,
                          hideCosts,
                        });
                        setPdfNotice(`Saved ${res.pageCount}-page Story PDF (LinkedIn 4:5)`);
                        window.setTimeout(() => setPdfNotice(null), 3200);
                      }}
                      className="min-h-[44px] w-full rounded-xl bg-[#1841C4] px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-[#13349F]"
                    >
                      Download Full 8-Slide Story PDF (Carousel)
                    </button>

                    {pdfNotice && (
                      <p className="font-mono text-[11px] font-medium text-[#126E4D]" role="status">
                        {pdfNotice}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={onOpenExport}
                      className="min-h-[42px] w-full rounded-xl bg-[#171614] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#2F2D29]"
                    >
                      Export Single PNG, Carousel ZIP, or 9:16 PDF
                    </button>

                    {!published ? (
                      <button
                        type="button"
                        disabled={publishBusy}
                        onClick={() => void handlePublish()}
                        className="min-h-[42px] w-full rounded-xl border border-[#DCD7CE] bg-[#FAF9F6] px-4 py-2.5 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#EFECE5] disabled:opacity-50"
                      >
                        {publishBusy ? 'Publishing…' : 'Publish Optional Web Share Link'}
                      </button>
                    ) : (
                      <div className="rounded-xl bg-[#F4F1EA] p-3.5 text-xs">
                        <p className="font-mono text-[11px] font-semibold text-[#126E4D]">
                          Live · /s/{published.slug}
                        </p>
                        <p className="mt-1 truncate font-mono text-[11px] text-[#57534E]">
                          {published.shareUrl}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopyShareUrl()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#171614] px-3 py-1.5 font-medium text-white hover:bg-[#2F2D29]"
                          >
                            {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={revoking}
                            onClick={() => void handleRevoke()}
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-[#C82315] hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{revoking ? 'Revoking…' : 'Revoke'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenOverview}
                  className="mt-5 text-left text-xs font-medium text-[#6B665E] underline underline-offset-4 hover:text-[#171614]"
                >
                  Back to Home Studio
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom slide controls */}
        <div className="relative z-10 flex items-center justify-between gap-4 pt-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap"
              style={{
                backgroundColor: theme.controlBg,
                color: theme.ink,
              }}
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

            <div
              className="hidden items-center gap-1.5 font-mono text-[10px] md:flex"
              style={{ color: theme.muted }}
              aria-hidden="true"
            >
              <kbd className="rounded border px-1.5 py-0.5" style={{ borderColor: theme.border }}>
                ←
              </kbd>
              <kbd className="rounded border px-1.5 py-0.5" style={{ borderColor: theme.border }}>
                →
              </kbd>
              <span>navigate</span>
              <span className="mx-0.5">·</span>
              <kbd className="rounded border px-1.5 py-0.5" style={{ borderColor: theme.border }}>
                Space
              </kbd>
              <span>play</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={slideIndex === 0}
              onClick={goPrev}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold transition-opacity disabled:opacity-35 whitespace-nowrap"
              style={{
                backgroundColor: theme.controlBg,
                color: theme.ink,
              }}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={slideIndex === SLIDE_THEMES.length - 1}
              onClick={goNext}
              className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold transition-opacity disabled:opacity-35 whitespace-nowrap ${
                isDarkSlide
                  ? 'bg-white text-[#171614] hover:bg-white/90'
                  : 'bg-[#171614] text-white hover:bg-[#2F2D29]'
              }`}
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
