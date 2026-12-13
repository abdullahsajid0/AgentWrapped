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
  /** Active meme/quip line or user's custom line */
  activeLine: string;
}

/**
 * Live editorial print preview matching the exact exported PNG for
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
  const displayQuote = activeLine.trim() || insights.memeLines[0];

  if (format === 'x') {
    return (
      <div
        className="relative mx-auto w-full max-w-[580px] overflow-hidden rounded-2xl p-6 shadow-sm sm:p-7"
        style={{
          backgroundColor: theme.bg,
          color: theme.ink,
          border: `1px solid ${theme.border}`,
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="font-poster text-sm font-extrabold tracking-tight">
              {insights.editionMasthead}
            </span>
            <span
              className="rounded-md px-2 py-0.5 font-mono text-[10px] font-bold tracking-wide"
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

        <div className="mt-4 grid grid-cols-12 items-center gap-4">
          <div className="col-span-7">
            <div className="flex items-center gap-2">
              <p
                className="font-poster text-sm font-bold leading-snug"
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

            <p className="mt-1 font-poster text-5xl font-extrabold leading-[0.95] tracking-[-0.04em] tabular-nums sm:text-[3.4rem]">
              {formatCompactTokens(stats.totalTokens)}
            </p>

            <p
              className="mt-2 font-poster text-[12px] font-medium leading-snug"
              style={{ color: theme.ink }}
            >
              “{displayQuote}”
            </p>

            <dl
              className="mt-4 grid grid-cols-4 gap-2 pt-3"
              style={{ borderTop: `1px solid ${theme.border}` }}
            >
              <div>
                <dt className="font-mono text-[9px]" style={{ color: theme.mutedInk }}>
                  DAYS
                </dt>
                <dd className="mt-0.5 font-mono text-xs font-bold tabular-nums">{activeDays}</dd>
              </div>
              <div>
                <dt className="font-mono text-[9px]" style={{ color: theme.mutedInk }}>
                  STREAK
                </dt>
                <dd className="mt-0.5 font-mono text-xs font-bold tabular-nums">
                  {stats.longestStreakDays}d
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[9px]" style={{ color: theme.mutedInk }}>
                  CACHE
                </dt>
                <dd className="mt-0.5 font-mono text-xs font-bold tabular-nums">
                  {formatPercent(cacheHitRatePct)}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[9px]" style={{ color: theme.mutedInk }}>
                  EST. LOC
                </dt>
                <dd className="mt-0.5 font-mono text-xs font-bold tabular-nums">
                  {formatCompactTokens(insights.estimatedLinesOfCode)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="relative col-span-5 aspect-square">
            <TokenSignatureSculpture stats={stats} theme={theme.sculpture} />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-[9px] tracking-widest" style={{ color: theme.mutedInk }}>
                PEAK
              </span>
              <span className="font-mono text-[11px] font-bold">{stats.peakHourLabel}</span>
            </div>
          </div>
        </div>

        <div
          className="mt-4 flex items-center justify-between pt-2.5 font-mono text-[10px]"
          style={{
            color: theme.mutedInk,
            borderTop: `1px solid ${theme.border}`,
          }}
        >
          <span>{displayName}</span>
          <span>npx agentpass@latest</span>
        </div>
      </div>
    );
  }

  const isTikTok = format === 'tiktok';

  return (
    <div
      className={`relative mx-auto flex flex-col justify-between overflow-hidden rounded-2xl shadow-sm transition-colors duration-200 ${
        isTikTok ? 'w-full max-w-[340px] p-5' : 'w-full max-w-[430px] p-6'
      }`}
      style={{
        backgroundColor: theme.bg,
        color: theme.ink,
        border: `1px solid ${theme.border}`,
        aspectRatio: isTikTok ? '9 / 16' : '4 / 5',
      }}
    >
      {/* Top editorial masthead + Grade + IDE icon strip */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-poster text-[13px] font-extrabold tracking-tight">
              {insights.editionMasthead}
            </span>
            <span
              className="rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wide"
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

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <p
            className="font-poster text-sm font-bold leading-snug sm:text-[15px]"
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

        <p className="mt-1 font-poster text-[3.1rem] font-extrabold leading-[0.94] tracking-[-0.04em] tabular-nums sm:text-[3.5rem]">
          {formatCompactTokens(stats.totalTokens)}
        </p>

        {/* Personalized witty / custom poster line */}
        <p
          className="mt-2 rounded-lg px-2.5 py-1.5 font-poster text-[11px] font-medium leading-snug"
          style={{
            backgroundColor: theme.surfaceTint,
            color: theme.ink,
          }}
        >
          “{displayQuote}”
        </p>
      </div>

      {/* Center generative risograph sculpture */}
      <div
        className={`relative mx-auto aspect-square ${
          isTikTok ? 'my-1 w-[190px]' : 'my-0.5 w-[158px]'
        }`}
      >
        <TokenSignatureSculpture stats={stats} theme={theme.sculpture} />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-[8px] tracking-widest" style={{ color: theme.mutedInk }}>
            PEAK
          </span>
          <span className="mt-0.5 font-mono text-[10px] font-bold">{stats.peakHourLabel}</span>
        </div>
      </div>

      {/* Bottom agent stack with icons + 4-column key metrics */}
      <div>
        <div className="space-y-1">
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
            <dd className="mt-0.5 font-mono text-[11px] font-bold tabular-nums">{activeDays}</dd>
          </div>
          <div>
            <dt className="font-mono text-[8px]" style={{ color: theme.mutedInk }}>
              STREAK
            </dt>
            <dd className="mt-0.5 font-mono text-[11px] font-bold tabular-nums">
              {stats.longestStreakDays}d
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[8px]" style={{ color: theme.mutedInk }}>
              CACHE
            </dt>
            <dd className="mt-0.5 font-mono text-[11px] font-bold tabular-nums">
              {formatPercent(cacheHitRatePct)}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[8px]" style={{ color: theme.mutedInk }}>
              EST. LOC
            </dt>
            <dd className="mt-0.5 font-mono text-[11px] font-bold tabular-nums">
              {formatCompactTokens(insights.estimatedLinesOfCode)}
            </dd>
          </div>
        </dl>

        <div
          className="mt-2.5 flex items-center justify-between font-mono text-[9px]"
          style={{ color: theme.mutedInk }}
        >
          <span className="truncate pr-2">{displayName}</span>
          <span className="shrink-0">npx agentpass@latest</span>
        </div>
      </div>
    </div>
  );
}
