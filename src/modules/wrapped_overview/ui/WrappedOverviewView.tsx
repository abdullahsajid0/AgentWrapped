import { useMemo, useState } from 'react';
import type { AggregatedStats, HolderProfile, SessionRecord } from '../../../core/models/domain';
import { buildIntegrityReport, cleanModelDisplayName } from '../../../core/telemetry';
import { formatCompactTokens, formatPercent } from '../../../core/utils/formatters';
import {
  TokenSignatureSculpture,
  VelocityHorizonRibbon,
  WRAPPED_AGENT_PALETTE,
} from '../../../core/ui/GenerativeSignature';
import { CliQuickStartSection } from '../../cli_guide';

interface WrappedOverviewViewProps {
  profile: HolderProfile;
  stats: AggregatedStats;
  records: readonly SessionRecord[];
  onUpdateProfile: (next: HolderProfile) => void;
  onStartStory: () => void;
  onOpenCliModal: () => void;
  onOpenExport: () => void;
  onGoToImport: () => void;
}

export function WrappedOverviewView({
  profile,
  stats,
  records,
  onUpdateProfile,
  onStartStory,
  onOpenCliModal,
  onOpenExport,
  onGoToImport,
}: WrappedOverviewViewProps) {
  const [editingProfile, setEditingProfile] = useState(false);

  const integrity = useMemo(
    () => buildIntegrityReport(records, stats.longestStreakDays),
    [records, stats.longestStreakDays]
  );

  const leadAgent = stats.agents[0];
  const leadColor = leadAgent ? WRAPPED_AGENT_PALETTE[leadAgent.agent] : '#FF5526';

  return (
    <div className="bg-[#09090B] text-[#FAFAFA]">
      {/* HERO: Full-presence 2-column Graphic Wrapped Poster Showcase */}
      <section className="mx-auto max-w-6xl px-5 pt-10 pb-14 sm:px-8 lg:pt-14 lg:pb-20">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Left 6 Cols: Crisp Editorial Typography */}
          <div className="lg:col-span-6">
            <p className="text-xs font-medium text-zinc-400">
              2026 Year in Agents · 100% On-Device · Zero Prompt Uploads
            </p>

            <h1 className="mt-4 font-display text-4xl font-bold leading-[1.06] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
              Your year in AI coding agents, rendered as data art.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-400">
              Every radial wave, velocity curve, and archetype below is generated directly from
              your local Claude Code, Codex CLI, Antigravity, and Cursor telemetry.
            </p>

            {/* Clean unboxed key figures — zero cards, zero icons */}
            <dl className="mt-9 grid grid-cols-3 gap-6">
              <div>
                <dt className="text-xs text-zinc-500">2026 Volume</dt>
                <dd className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums sm:text-3xl">
                  {formatCompactTokens(stats.totalTokens)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Active Days</dt>
                <dd className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums sm:text-3xl">
                  {integrity.deduplicatedActiveDays}
                  <span className="text-sm font-normal text-zinc-500">/365</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Cache Hit</dt>
                <dd className="mt-1 font-mono text-2xl font-semibold text-[#10B981] tabular-nums sm:text-3xl">
                  {formatPercent(integrity.cleanCacheHitRatePct)}
                </dd>
              </div>
            </dl>

            {/* Primary & Secondary Actions */}
            <div className="mt-9 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onStartStory}
                className="min-h-[46px] rounded-xl bg-[#FF5526] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#E04419] whitespace-nowrap"
              >
                Play 2026 Wrapped
              </button>

              <button
                type="button"
                onClick={onOpenExport}
                className="min-h-[46px] rounded-xl bg-[#18181B] px-5 py-3 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800 whitespace-nowrap"
              >
                Download Poster PNG
              </button>

              <button
                type="button"
                onClick={() => setEditingProfile((v) => !v)}
                className="px-2 py-2 text-xs font-medium text-zinc-400 underline underline-offset-4 transition-colors hover:text-white whitespace-nowrap"
              >
                {editingProfile ? 'Done Editing' : 'Personalize Name'}
              </button>
            </div>

            {editingProfile && (
              <div className="mt-5 grid grid-cols-1 gap-3 rounded-xl bg-[#111114] p-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs text-zinc-400">Display Name</span>
                  <input
                    type="text"
                    value={profile.fullName}
                    onChange={(e) =>
                      onUpdateProfile({ ...profile, fullName: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-2 focus:outline-[#FF5526]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-zinc-400">Handle</span>
                  <input
                    type="text"
                    value={profile.handle}
                    onChange={(e) =>
                      onUpdateProfile({
                        ...profile,
                        handle: e.target.value.replace(/^@/, ''),
                      })
                    }
                    className="mt-1 w-full rounded-lg bg-[#09090B] px-3 py-2 font-mono text-sm text-white focus:outline-2 focus:outline-[#FF5526]"
                  />
                </label>
              </div>
            )}

            <p className="mt-6 text-xs text-zinc-500">
              Showing {stats.recordCount.toLocaleString('en-US')} local records for{' '}
              <span className="text-zinc-300">{profile.fullName}</span> · Run{' '}
              <button
                type="button"
                onClick={onOpenCliModal}
                className="font-mono text-zinc-200 underline underline-offset-4 hover:text-white"
              >
                npx agentpass@latest
              </button>{' '}
              to load your own 2026 logs.
            </p>
          </div>

          {/* Right 6 Cols: Interactive Graphic Wrapped Poster */}
          <div className="lg:col-span-6">
            <button
              type="button"
              onClick={onStartStory}
              aria-label="Open interactive 8-slide 2026 Wrapped story"
              className="group relative block w-full overflow-hidden rounded-[24px] bg-[#111114] p-7 text-left transition-transform duration-300 hover:-translate-y-1 sm:p-9"
            >
              {/* Subtle top metadata line */}
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="font-mono">WRAPPED · 2026</span>
                <span className="font-mono">@{profile.handle}</span>
              </div>

              {/* Bespoke Generative Data Sculpture */}
              <div className="relative mx-auto my-4 aspect-square max-w-[300px]">
                <TokenSignatureSculpture stats={stats} />
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-[10px] tracking-widest text-zinc-400">PEAK</span>
                  <span className="mt-0.5 font-mono text-xs font-semibold text-white">
                    {stats.peakHourLabel}
                  </span>
                </div>
              </div>

              {/* Poster Typography Footer */}
              <div className="mt-2">
                <p
                  className="font-mono text-xs font-medium"
                  style={{ color: leadColor }}
                >
                  {integrity.archetype.title}
                </p>
                <div className="mt-1 flex items-baseline justify-between gap-4">
                  <p className="font-display text-3xl font-bold tracking-tight text-white tabular-nums sm:text-4xl">
                    {formatCompactTokens(stats.totalTokens)}{' '}
                    <span className="text-base font-normal text-zinc-400">tokens</span>
                  </p>
                  <span className="text-xs font-medium text-zinc-400 transition-colors group-hover:text-white whitespace-nowrap">
                    Open Story →
                  </span>
                </div>
                <p className="mt-2 text-xs text-zinc-500">
                  Lead agent: <span className="text-zinc-200">{leadAgent?.label ?? 'Multi-Agent'}</span> ·{' '}
                  {stats.longestStreakDays}-day peak streak
                </p>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* GRAPHIC SNAPSHOT ROW: 3 clean visual canvases — zero clutter, zero icons */}
      <section
        aria-label="2026 visual highlights"
        className="mx-auto max-w-6xl px-5 pb-8 sm:px-8"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Monthly Velocity Ribbon */}
          <div className="rounded-2xl bg-[#111114] p-6 sm:p-7 lg:col-span-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-white">
                Monthly Velocity
              </h2>
              <span className="font-mono text-xs text-zinc-400">
                Peak {stats.busiestMonth?.label ?? '—'}
              </span>
            </div>
            <div className="mt-5">
              <VelocityHorizonRibbon monthly={stats.monthly} accentHex="#FF5526" />
            </div>
          </div>

          {/* Agent Composition Color-Block Architecture */}
          <div className="rounded-2xl bg-[#111114] p-6 sm:p-7 lg:col-span-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-white">
                Agent Mix
              </h2>
              <span className="font-mono text-xs text-zinc-400">
                {stats.agents.length} active
              </span>
            </div>

            {/* Proportional graphic bar */}
            <div className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-zinc-900">
              {stats.agents.map((a) => (
                <div
                  key={a.agent}
                  style={{
                    width: `${Math.max(4, a.sharePct)}%`,
                    backgroundColor: WRAPPED_AGENT_PALETTE[a.agent],
                  }}
                  title={`${a.label}: ${formatPercent(a.sharePct)}`}
                />
              ))}
            </div>

            <ul className="mt-5 space-y-2.5">
              {stats.agents.slice(0, 4).map((a) => (
                <li
                  key={a.agent}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="font-medium text-zinc-200">{a.label}</span>
                  <span className="font-mono text-zinc-400 tabular-nums">
                    {formatPercent(a.sharePct)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Top Models */}
          <div className="rounded-2xl bg-[#111114] p-6 sm:p-7 lg:col-span-3">
            <h2 className="font-display text-lg font-semibold text-white">
              Top Models
            </h2>
            <ul className="mt-5 space-y-3.5">
              {stats.models.slice(0, 4).map((m, idx) => (
                <li key={m.model} className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-medium text-zinc-200">
                    <span className="mr-2 font-mono text-zinc-500">0{idx + 1}</span>
                    {cleanModelDisplayName(m.model)}
                  </span>
                  <span className="font-mono text-xs text-zinc-400 tabular-nums shrink-0">
                    {formatCompactTokens(m.totalTokens)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* DEDICATED ONE-LINE NPX SECTION */}
      <CliQuickStartSection
        onOpenCliModal={onOpenCliModal}
        onGoToImport={onGoToImport}
      />
    </div>
  );
}
