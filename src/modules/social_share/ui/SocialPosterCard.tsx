import type { AggregatedStats, HolderProfile } from '../../../core/models/domain';
import { formatCompactTokens, formatPercent } from '../../../core/utils/formatters';
import { TokenSignatureSculpture } from '../../../core/ui/GenerativeSignature';
import { AgentIcon } from '../../../core/ui/AgentIcons';
import {
  PRINT_EDITIONS,
  type PrintEditionId,
  type SocialFormat,
} from '../models/types';
import type { WrappedInsights } from '../logic/insightGenerator';

interface SocialPosterCardProps {
  format: SocialFormat;
  edition: PrintEditionId;
  profile: HolderProfile;
  stats: AggregatedStats;
  activeDays: number;
  cacheHitRatePct: number;
  archetypeTitle: string;
  insights: WrappedInsights;
  /** Usage-derived summary line */
  activeLine?: string;
}

/**
 * Live minimal editorial print preview matching the exported PNG for
 * TikTok/Reels (9:16), LinkedIn (4:5), and X (16:9).
 */
export function SocialPosterCard({
  format,
  edition,
  profile,
  stats,
  activeDays,
  cacheHitRatePct,
  archetypeTitle,
  insights,
  activeLine,
}: SocialPosterCardProps) {
  const theme = PRINT_EDITIONS[edition];
  const displayName = profile.fullName.trim() || 'Your 2026 Wrapped';
  const handle = profile.handle.trim() ? `@${profile.handle.replace(/^@/, '')}` : '';
  const usedAgents = stats.agents.slice(0, 4);
  const summaryLine = activeLine?.trim() || insights.usageSummaryLine;

  if (format === 'x') {
    return (
      <div
        className="aw-poster-shadow relative mx-auto w-full max-w-[580px] overflow-hidden rounded-2xl p-6 transition-colors duration-200 sm:p-7"
        style={{
          backgroundColor: theme.bg,
          color: theme.ink,
          border: `1px solid ${theme.border}`,
        }}
      >
        {/* Inner registration frame matching exported PNG */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-xl"
          style={{ border: `1px solid ${theme.border}`, opacity: 0.65 }}
        />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="font-poster text-[13px] font-bold tracking-[-0.02em]">
              {insights.editionMasthead}
            </span>
            <span
              className="rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide"
              style={{
                backgroundColor: theme.surfaceTint,
                color: theme.accent,
                border: `1px solid ${theme.border}`,
              }}
            >
              GRADE {insights.builderGrade}
            </span>
          </div>
          <span className="font-mono text-[11px]" style={{ color: theme.mutedInk }}>
            {handle || 'ON-DEVICE'}
          </span>
        </div>

        <div className="relative z-10 mt-4 grid grid-cols-12 items-center gap-4">
          <div className="col-span-7">
            <div className="flex items-center gap-2">
              <p
                className="font-poster text-xs font-semibold uppercase tracking-[0.06em]"
                style={{ color: theme.accent }}
              >
                {archetypeTitle}
              </p>
              <div className="flex items-center gap-1" aria-label="IDEs used">
                {usedAgents.map((a) => (
                  <span
                    key={a.agent}
                    title={a.label}
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full"
                    style={{ backgroundColor: theme.surfaceTint, color: theme.ink }}
                  >
                    <AgentIcon agent={a.agent} className="h-3 w-3" />
                  </span>
                ))}
              </div>
            </div>

            <p className="mt-1 font-poster text-5xl font-bold leading-[0.94] tracking-[-0.05em] tabular-nums sm:text-[3.5rem]">
              {formatCompactTokens(stats.totalTokens)}
            </p>

            <p
              className="mt-2.5 pl-2.5 font-poster text-[12px] font-normal leading-snug"
              style={{
                color: theme.mutedInk,
                borderLeft: `2px solid ${theme.accent}`,
              }}
            >
              {summaryLine}
            </p>

            <dl
              className="mt-4 grid grid-cols-4 gap-2 pt-3"
              style={{ borderTop: `1px solid ${theme.border}` }}
            >
              <div>
                <dt className="font-mono text-[9px]" style={{ color: theme.mutedInk }}>
                  DAYS
                </dt>
                <dd className="mt-0.5 font-mono text-xs font-semibold tabular-nums">{activeDays}</dd>
              </div>
              <div>
                <dt className="font-mono text-[9px]" style={{ color: theme.mutedInk }}>
                  STREAK
                </dt>
                <dd className="mt-0.5 font-mono text-xs font-semibold tabular-nums">
                  {stats.longestStreakDays}d
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[9px]" style={{ color: theme.mutedInk }}>
                  CACHE
                </dt>
                <dd className="mt-0.5 font-mono text-xs font-semibold tabular-nums">
                  {formatPercent(cacheHitRatePct)}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[9px]" style={{ color: theme.mutedInk }}>
                  EST. LOC
                </dt>
                <dd className="mt-0.5 font-mono text-xs font-semibold tabular-nums">
                  {formatCompactTokens(insights.estimatedLinesOfCode)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="relative col-span-5 aspect-square">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-4 rounded-full opacity-20 blur-2xl"
              style={{ backgroundColor: theme.accent }}
            />
            <TokenSignatureSculpture stats={stats} theme={theme.sculpture} className="relative h-full w-full" />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-[9px] tracking-widest" style={{ color: theme.mutedInk }}>
                PEAK
              </span>
              <span className="font-mono text-[11px] font-semibold">{stats.peakHourLabel}</span>
            </div>
          </div>
        </div>

        <div
          className="relative z-10 mt-4 flex items-center justify-between pt-2.5 font-mono text-[10px]"
          style={{
            color: theme.mutedInk,
            borderTop: `1px solid ${theme.border}`,
          }}
        >
          <span>{displayName}</span>
          <span>npx -y github:abdullahsajid0/AgentWrapped</span>
        </div>
      </div>
    );
  }

  const isTikTok = format === 'tiktok';

  return (
    <div
      className={`aw-poster-shadow relative mx-auto flex flex-col justify-between overflow-hidden rounded-2xl transition-colors duration-200 ${
        isTikTok ? 'w-full max-w-[330px] p-5' : 'w-full max-w-[420px] p-6'
      }`}
      style={{
        backgroundColor: theme.bg,
        color: theme.ink,
        border: `1px solid ${theme.border}`,
        aspectRatio: isTikTok ? '9 / 16' : '4 / 5',
      }}
    >
      {/* Inner registration frame matching exported PNG */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2.5 rounded-xl"
        style={{ border: `1px solid ${theme.border}`, opacity: 0.65 }}
      />

      {/* Top masthead + Grade + IDE icon strip */}
      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-poster text-[12px] font-bold tracking-[-0.02em]">
              {insights.editionMasthead}
            </span>
            <span
              className="rounded-md px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wide"
              style={{
                backgroundColor: theme.surfaceTint,
                color: theme.accent,
                border: `1px solid ${theme.border}`,
              }}
            >
              GRADE {insights.builderGrade}
            </span>
          </div>
          <span className="font-mono text-[10px]" style={{ color: theme.mutedInk }}>
            {handle || 'ON-DEVICE'}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <p
            className="font-poster text-xs font-semibold uppercase tracking-[0.06em]"
            style={{ color: theme.accent }}
          >
            {archetypeTitle}
          </p>
          <div className="flex items-center gap-1" aria-label="IDEs and coding agents used">
            {usedAgents.map((a) => (
              <span
                key={a.agent}
                title={a.label}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full"
                style={{
                  backgroundColor: theme.surfaceTint,
                  color: theme.ink,
                  border: `1px solid ${theme.border}`,
                }}
              >
                <AgentIcon agent={a.agent} className="h-3 w-3" />
              </span>
            ))}
          </div>
        </div>

        <p className="mt-1 font-poster text-[3.1rem] font-bold leading-[0.94] tracking-[-0.05em] tabular-nums sm:text-[3.5rem]">
          {formatCompactTokens(stats.totalTokens)}
        </p>

        {/* Usage-derived telemetry summary */}
        <p
          className="mt-2.5 pl-2.5 font-poster text-[11px] font-normal leading-snug"
          style={{
            color: theme.mutedInk,
            borderLeft: `2px solid ${theme.accent}`,
          }}
        >
          {summaryLine}
        </p>
      </div>

      {/* Center generative risograph sculpture */}
      <div
        className={`relative z-10 mx-auto aspect-square ${
          isTikTok ? 'my-1 w-[192px]' : 'my-0.5 w-[160px]'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-4 rounded-full opacity-20 blur-2xl"
          style={{ backgroundColor: theme.accent }}
        />
        <TokenSignatureSculpture stats={stats} theme={theme.sculpture} className="relative h-full w-full" />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-[8px] tracking-widest" style={{ color: theme.mutedInk }}>
            PEAK
          </span>
          <span className="mt-0.5 font-mono text-[10px] font-semibold">{stats.peakHourLabel}</span>
        </div>
      </div>

      {/* Bottom agent stack with official icons + 4-column key metrics */}
      <div className="relative z-10">
        <div className="space-y-1.5">
          {stats.agents.slice(0, 3).map((agent) => (
            <div key={agent.agent} className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 font-poster font-medium">
                <span
                  className="inline-flex h-4 w-4 items-center justify-center rounded"
                  style={{ backgroundColor: theme.surfaceTint, color: theme.accent }}
                >
                  <AgentIcon agent={agent.agent} className="h-2.5 w-2.5" />
                </span>
                {agent.label}
              </span>
              <span className="font-mono text-[11px] font-semibold tabular-nums">
                {formatPercent(agent.sharePct)}
              </span>
            </div>
          ))}
        </div>

        <dl
          className="mt-3 grid grid-cols-4 gap-1.5 pt-2.5"
          style={{ borderTop: `1px solid ${theme.border}` }}
        >
          <div>
            <dt className="font-mono text-[8px]" style={{ color: theme.mutedInk }}>
              DAYS
            </dt>
            <dd className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums">{activeDays}</dd>
          </div>
          <div>
            <dt className="font-mono text-[8px]" style={{ color: theme.mutedInk }}>
              STREAK
            </dt>
            <dd className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums">
              {stats.longestStreakDays}d
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[8px]" style={{ color: theme.mutedInk }}>
              CACHE
            </dt>
            <dd className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums">
              {formatPercent(cacheHitRatePct)}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[8px]" style={{ color: theme.mutedInk }}>
              EST. LOC
            </dt>
            <dd className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums">
              {formatCompactTokens(insights.estimatedLinesOfCode)}
            </dd>
          </div>
        </dl>

        <div
          className="mt-2.5 flex items-center justify-between font-mono text-[9px]"
          style={{ color: theme.mutedInk }}
        >
          <span className="truncate pr-2">{displayName}</span>
          <span className="shrink-0">npx -y github:abdullahsajid0/AgentWrapped</span>
        </div>
      </div>
    </div>
  );
}
