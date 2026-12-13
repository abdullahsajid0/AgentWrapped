import { useState, type ReactNode } from 'react';
import {
  AGENT_CATALOG,
  GENERATED_ASSETS,
  type AggregatedStats,
  type HolderProfile,
  type VisaStamp,
} from '../../../core/models/domain';
import {
  buildMrzLines,
  formatCompactTokens,
  formatCurrencyUsd,
  formatExactNumber,
  formatHourLabel,
  formatShortDate,
} from '../../../core/utils/formatters';
import { Edit3, Check, Lock } from 'lucide-react';

interface SpreadShellProps {
  leftPageNum: string;
  rightPageNum: string;
  leftHeading: string;
  rightHeading: string;
  leftContent: ReactNode;
  rightContent: ReactNode;
}

function PassportSpreadShell({
  leftPageNum,
  rightPageNum,
  leftHeading,
  rightHeading,
  leftContent,
  rightContent,
}: SpreadShellProps) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-stone-300 bg-[#FBF9F4] shadow-sm">
      {/* Archival guilloche paper texture overlay at ultra-subtle opacity */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.14] mix-blend-multiply"
        style={{
          backgroundImage: `url(${GENERATED_ASSETS.archivalPaperGrain})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />

      {/* Center book fold crease on desktop */}
      <div
        aria-hidden="true"
        className="passport-binding-shadow pointer-events-none absolute inset-y-0 left-1/2 hidden w-12 -translate-x-1/2 lg:block"
      />

      <div className="relative z-10 grid grid-cols-1 divide-y divide-stone-200/90 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {/* Left Page */}
        <article className="flex min-h-[540px] flex-col justify-between p-6 sm:p-9 lg:pr-11">
          <div>
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 text-xs text-stone-500">
              <span className="font-medium tracking-wide">{leftHeading}</span>
              <span className="font-mono tabular-nums">Page {leftPageNum}</span>
            </div>
            <div className="mt-6">{leftContent}</div>
          </div>
          <div className="mt-8 flex items-center justify-between border-t border-stone-200/80 pt-3 text-[11px] text-stone-400">
            <span>AgentPass · 2026 Annual Edition</span>
            <span className="font-mono tabular-nums">P-{leftPageNum}</span>
          </div>
        </article>

        {/* Right Page */}
        <article className="flex min-h-[540px] flex-col justify-between p-6 sm:p-9 lg:pl-11">
          <div>
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 text-xs text-stone-500">
              <span className="font-medium tracking-wide">{rightHeading}</span>
              <span className="font-mono tabular-nums">Page {rightPageNum}</span>
            </div>
            <div className="mt-6">{rightContent}</div>
          </div>
          <div className="mt-8 flex items-center justify-between border-t border-stone-200/80 pt-3 text-[11px] text-stone-400">
            <span>On-Device Verified Ledger</span>
            <span className="font-mono tabular-nums">P-{rightPageNum}</span>
          </div>
        </article>
      </div>
    </div>
  );
}

/* ============================================================================
 * SPREAD 1: Identity & Token Economy (Pages 01 - 02)
 * ============================================================================ */
export function IdentityAndTokenSpread({
  profile,
  stats,
  onEditHolder,
}: {
  profile: HolderProfile;
  stats: AggregatedStats;
  onEditHolder: () => void;
}) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);

  const primaryAgentCode = stats.agents[0]?.shortCode ?? 'AGV';
  const [mrz1, mrz2] = buildMrzLines(profile, stats.passportNumber, primaryAgentCode);

  const maxMonthly = Math.max(1, ...stats.monthly.map((m) => m.totalTokens));
  const inputShare = stats.totalTokens > 0 ? (stats.inputTokens / stats.totalTokens) * 100 : 0;
  const outputShare = stats.totalTokens > 0 ? (stats.outputTokens / stats.totalTokens) * 100 : 0;
  const reasoningShare =
    stats.totalTokens > 0 ? (stats.reasoningTokens / stats.totalTokens) * 100 : 0;

  const avatarSrc = profile.customAvatarDataUrl || GENERATED_ASSETS.defaultPortrait;

  return (
    <PassportSpreadShell
      leftPageNum="01"
      rightPageNum="02"
      leftHeading="Holder Identity & Credentials"
      rightHeading="2026 Token Economy"
      leftContent={
        <div>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-stone-500">
                {stats.archetype.classification}
              </p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-[#181715] sm:text-3xl">
                {profile.fullName}
              </h2>
            </div>
            <button
              type="button"
              onClick={onEditHolder}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-500 hover:text-[#181715] whitespace-nowrap shrink-0"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit Holder</span>
            </button>
          </div>

          {/* Portrait + Key Identity Definition Grid */}
          <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start">
            <div className="h-36 w-28 shrink-0 overflow-hidden rounded-md border border-stone-300 bg-stone-100">
              {!avatarFailed ? (
                <img
                  src={avatarSrc}
                  alt={`Passport portrait of ${profile.fullName}`}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#EFECE4] font-serif text-3xl text-[#1B365D]">
                  {profile.fullName.slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>

            <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-[11px] text-stone-500">Handle</dt>
                <dd className="font-mono text-xs font-medium text-[#181715] sm:text-sm">
                  @{profile.handle}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-stone-500">Passport No.</dt>
                <dd className="font-mono text-xs font-medium text-[#181715] tabular-nums sm:text-sm">
                  {stats.passportNumber}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-stone-500">Home Base</dt>
                <dd className="text-xs font-medium text-[#181715] sm:text-sm">
                  {profile.homeCity}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-stone-500">Issue / Valid</dt>
                <dd className="font-mono text-xs font-medium text-[#181715] tabular-nums sm:text-sm">
                  DEC 2026 / 2027
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[11px] text-stone-500">Primary Stack</dt>
                <dd className="text-xs font-medium text-[#181715] sm:text-sm">
                  {profile.primaryStack}
                </dd>
              </div>
            </dl>
          </div>

          {/* 2026 Archetype Note */}
          <div className="mt-6 border-t border-stone-200 pt-4">
            <p className="text-xs text-stone-500">2026 Builder Archetype</p>
            <p className="mt-1 font-serif text-lg font-medium text-[#1B365D]">
              {stats.archetype.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              {stats.archetype.summary}
            </p>
          </div>

          {/* Authentic Machine Readable Zone (MRZ) */}
          <div
            aria-label="Passport Machine Readable Zone"
            className="mt-6 rounded-md border border-stone-200 bg-[#EFECE4]/80 px-3.5 py-3 font-mono text-[10px] leading-relaxed tracking-[0.08em] text-stone-700 overflow-x-auto sm:text-[11px]"
          >
            <div className="whitespace-nowrap">{mrz1}</div>
            <div className="whitespace-nowrap">{mrz2}</div>
          </div>
        </div>
      }
      rightContent={
        <div>
          <p className="text-xs text-stone-500">Total Tokens Processed in 2026</p>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="font-serif text-4xl font-semibold text-[#181715] tabular-nums sm:text-5xl">
              {formatCompactTokens(stats.totalTokens)}
            </span>
            <span className="font-mono text-xs text-stone-500 tabular-nums">
              ({formatExactNumber(stats.totalTokens)} exact)
            </span>
          </div>

          {/* Stacked Proportion Bar */}
          <div className="mt-5">
            <div
              className="flex h-3 w-full overflow-hidden rounded-sm bg-stone-200"
              role="img"
              aria-label={`Token mix: ${inputShare.toFixed(0)}% input, ${outputShare.toFixed(0)}% output, ${reasoningShare.toFixed(0)}% reasoning`}
            >
              <div
                style={{ width: `${inputShare}%` }}
                className="bg-[#1B365D] transition-all duration-300"
                title={`Input: ${formatCompactTokens(stats.inputTokens)}`}
              />
              <div
                style={{ width: `${outputShare}%` }}
                className="bg-[#9A3412] transition-all duration-300"
                title={`Output: ${formatCompactTokens(stats.outputTokens)}`}
              />
              <div
                style={{ width: `${reasoningShare}%` }}
                className="bg-[#14532D] transition-all duration-300"
                title={`Reasoning: ${formatCompactTokens(stats.reasoningTokens)}`}
              />
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <dt className="text-[11px] text-stone-500">Input</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-[#1B365D] tabular-nums">
                  {formatCompactTokens(stats.inputTokens)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-stone-500">Output</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-[#9A3412] tabular-nums">
                  {formatCompactTokens(stats.outputTokens)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-stone-500">Cached</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-[#181715] tabular-nums">
                  {formatCompactTokens(stats.cachedTokens)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-stone-500">Reasoning</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-[#14532D] tabular-nums">
                  {formatCompactTokens(stats.reasoningTokens)}
                </dd>
              </div>
            </dl>
          </div>

          {/* Efficiency & Scale Facts */}
          <dl className="mt-6 grid grid-cols-3 gap-4 border-y border-stone-200 py-4">
            <div>
              <dt className="text-[11px] text-stone-500">Cache Hit Rate</dt>
              <dd className="mt-0.5 font-mono text-lg font-semibold text-[#14532D] tabular-nums">
                {stats.cacheHitRatePct.toFixed(1)}%
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-stone-500">Cache Savings</dt>
              <dd className="mt-0.5 font-mono text-lg font-semibold text-[#181715] tabular-nums">
                {formatCurrencyUsd(stats.estimatedCacheSavingsUsd)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-stone-500">Book Equivalent</dt>
              <dd className="mt-0.5 font-mono text-lg font-semibold text-[#181715] tabular-nums">
                {formatExactNumber(stats.equivalentNovels)}
              </dd>
            </div>
          </dl>

          {/* Monthly Velocity Bar Chart */}
          <div className="mt-6">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>Monthly Token Velocity (Jan – Dec 2026)</span>
              <span className="font-mono text-[#181715] tabular-nums">
                {hoveredMonth !== null
                  ? `${stats.monthly[hoveredMonth].label}: ${formatCompactTokens(stats.monthly[hoveredMonth].totalTokens)}`
                  : stats.busiestMonth
                    ? `Peak: ${stats.busiestMonth.label} (${formatCompactTokens(stats.busiestMonth.tokens)})`
                    : 'No data'}
              </span>
            </div>

            <div className="mt-3 flex h-32 items-end gap-1.5 sm:gap-2">
              {stats.monthly.map((m) => {
                const heightPct = Math.max(4, Math.round((m.totalTokens / maxMonthly) * 100));
                const isPeak = stats.busiestMonth?.label === m.label && m.totalTokens > 0;
                return (
                  <button
                    key={m.label}
                    type="button"
                    onMouseEnter={() => setHoveredMonth(m.monthIndex)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    onFocus={() => setHoveredMonth(m.monthIndex)}
                    onBlur={() => setHoveredMonth(null)}
                    aria-label={`${m.label} 2026: ${formatCompactTokens(m.totalTokens)} tokens`}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                  >
                    <div
                      style={{ height: `${m.totalTokens === 0 ? 4 : heightPct}%` }}
                      className={`w-full rounded-t-xs transition-colors ${
                        isPeak
                          ? 'bg-[#9A3412]'
                          : 'bg-[#1B365D]/80 group-hover:bg-[#1B365D]'
                      }`}
                    />
                    <span className="font-mono text-[10px] text-stone-500">{m.label.slice(0, 1)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      }
    />
  );
}

/* ============================================================================
 * SPREAD 2: Agent Fleet & Models (Pages 03 - 04)
 * ============================================================================ */
export function AgentFleetSpread({ stats }: { stats: AggregatedStats }) {
  return (
    <PassportSpreadShell
      leftPageNum="03"
      rightPageNum="04"
      leftHeading="Active Coding Agent Fleet"
      rightHeading="Models & Workspaces Ledger"
      leftContent={
        <div>
          <p className="text-xs text-stone-500">
            {stats.agents.length} agent{stats.agents.length === 1 ? '' : 's'} registered ·{' '}
            {formatExactNumber(stats.totalSessions)} sessions ·{' '}
            {formatExactNumber(stats.totalToolCalls)} tool calls
          </p>

          <div className="mt-5 space-y-4">
            {stats.agents.map((item, idx) => {
              const meta = AGENT_CATALOG[item.agent];
              return (
                <div key={item.agent} className="border-b border-stone-200/80 pb-4 last:border-b-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <span className="font-mono text-xs text-stone-400 tabular-nums">
                        0{idx + 1}
                      </span>
                      <span className="font-serif text-base font-medium text-[#181715] truncate">
                        {item.label}
                      </span>
                      <span className="font-mono text-[11px] text-stone-500">
                        {item.shortCode}
                      </span>
                    </div>
                    <div className="text-right font-mono text-sm font-semibold text-[#181715] tabular-nums shrink-0">
                      {formatCompactTokens(item.totalTokens)}
                    </div>
                  </div>

                  {/* Proportional Share Bar */}
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-xs bg-stone-200/80">
                    <div
                      style={{
                        width: `${Math.max(2, item.sharePct)}%`,
                        backgroundColor: meta.accentHex,
                      }}
                      className="h-full"
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                    <span>
                      {item.sharePct.toFixed(1)}% share · Top: {item.topModel}
                    </span>
                    <span className="font-mono tabular-nums">
                      {item.sessions} sessions · {item.cacheRatePct.toFixed(0)}% cache
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      }
      rightContent={
        <div className="space-y-7">
          {/* Top Models Table */}
          <div>
            <h3 className="font-serif text-lg font-medium text-[#181715]">
              Most Trusted Models
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-2 font-medium">Model</th>
                    <th className="py-2 font-medium">Agent</th>
                    <th className="py-2 text-right font-medium">Share</th>
                    <th className="py-2 text-right font-medium">Tokens</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/70">
                  {stats.models.slice(0, 6).map((m) => (
                    <tr key={m.model}>
                      <td className="py-2.5 font-mono font-medium text-[#181715]">{m.model}</td>
                      <td className="py-2.5 text-stone-600">
                        {AGENT_CATALOG[m.primaryAgent].label}
                      </td>
                      <td className="py-2.5 text-right font-mono text-stone-600 tabular-nums">
                        {m.sharePct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-[#181715] tabular-nums">
                        {formatCompactTokens(m.totalTokens)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Top Workspaces / Projects */}
          <div>
            <h3 className="font-serif text-lg font-medium text-[#181715]">
              Primary Workspaces Stamped
            </h3>
            <div className="mt-3 divide-y divide-stone-200/70">
              {stats.projects.slice(0, 5).map((proj) => (
                <div key={proj.project} className="flex items-center justify-between py-2.5 text-xs">
                  <div className="min-w-0 pr-3">
                    <p className="font-mono font-medium text-[#181715] truncate">{proj.project}</p>
                    <p className="text-stone-500">
                      {AGENT_CATALOG[proj.primaryAgent].label} · {proj.sessions} sessions ·{' '}
                      {formatExactNumber(proj.toolCalls)} tool calls
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-[#181715] tabular-nums shrink-0">
                    {formatCompactTokens(proj.totalTokens)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      }
    />
  );
}

/* ============================================================================
 * SPREAD 3: Visa Stamps & Endorsements (Pages 05 - 06)
 * ============================================================================ */
function StampSealButton({
  stamp,
  selected,
  onSelect,
}: {
  stamp: VisaStamp;
  selected: boolean;
  onSelect: () => void;
}) {
  const borderRadiusClass =
    stamp.shape === 'circle'
      ? 'rounded-full h-40 w-40'
      : stamp.shape === 'octagon'
        ? 'rounded-2xl h-34 w-full max-w-[205px]'
        : stamp.shape === 'shield'
          ? 'rounded-t-md rounded-b-3xl h-34 w-full max-w-[205px]'
          : 'rounded-md h-34 w-full max-w-[205px]';

  return (
    <div className="flex min-h-[168px] items-center justify-center">
      <button
        type="button"
        onClick={onSelect}
        style={{
          transform: `rotate(${stamp.rotationDeg}deg)`,
          borderColor: stamp.earned ? stamp.inkHex : '#A8A29E',
          color: stamp.earned ? stamp.inkHex : '#78716C',
        }}
        className={`group relative flex flex-col items-center justify-center border-2 p-2.5 text-center transition-all hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B365D] ${borderRadiusClass} ${
          stamp.earned ? 'border-solid bg-white/45' : 'border-dashed opacity-55'
        } ${selected ? 'ring-2 ring-[#1B365D] ring-offset-2 ring-offset-[#FBF9F4]' : ''}`}
      >
        <div
          style={{ borderColor: stamp.earned ? `${stamp.inkHex}55` : '#D6D3D1' }}
          className={`flex h-full w-full flex-col items-center justify-center border px-2 py-2 ${
            stamp.shape === 'circle'
              ? 'rounded-full'
              : stamp.shape === 'octagon'
                ? 'rounded-xl'
                : stamp.shape === 'shield'
                  ? 'rounded-t-sm rounded-b-[20px]'
                  : 'rounded-sm'
          }`}
        >
          <span className="font-mono text-[10px] font-semibold tracking-[0.14em]">
            {stamp.portCode}
          </span>
          <span className="mt-1 font-serif text-sm font-semibold leading-tight">
            {stamp.title}
          </span>
          <span className="mt-1 text-[10px] opacity-80">{stamp.subtitle}</span>
          <span className="mt-1.5 inline-flex items-center gap-1 font-mono text-[9px] tracking-wider uppercase">
            {stamp.earned ? (
              <>
                <Check className="h-2.5 w-2.5" aria-hidden="true" />
                <span>{stamp.earnedDate}</span>
              </>
            ) : (
              <>
                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                <span>Pending</span>
              </>
            )}
          </span>
        </div>
      </button>
    </div>
  );
}

export function VisaStampsSpread({ stats }: { stats: AggregatedStats }) {
  const [selectedStampId, setSelectedStampId] = useState<string>(stats.stamps[0]?.id ?? '');
  const selectedStamp =
    stats.stamps.find((s) => s.id === selectedStampId) ?? stats.stamps[0] ?? null;

  const leftStamps = stats.stamps.slice(0, 4);
  const rightStamps = stats.stamps.slice(4, 8);

  return (
    <div className="space-y-4">
      <PassportSpreadShell
        leftPageNum="05"
        rightPageNum="06"
        leftHeading="Customs & Volume Visas"
        rightHeading="Craft & Cadence Endorsements"
        leftContent={
          <div>
            <p className="text-xs text-stone-500">
              Select any visa seal to inspect your qualifying local telemetry.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-5 sm:gap-6">
              {leftStamps.map((stamp) => (
                <StampSealButton
                  key={stamp.id}
                  stamp={stamp}
                  selected={selectedStamp?.id === stamp.id}
                  onSelect={() => setSelectedStampId(stamp.id)}
                />
              ))}
            </div>
          </div>
        }
        rightContent={
          <div>
            <p className="text-xs text-stone-500">
              {stats.earnedStampCount} of {stats.stamps.length} official 2026 endorsements cleared.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-5 sm:gap-6">
              {rightStamps.map((stamp) => (
                <StampSealButton
                  key={stamp.id}
                  stamp={stamp}
                  selected={selectedStamp?.id === stamp.id}
                  onSelect={() => setSelectedStampId(stamp.id)}
                />
              ))}
            </div>
          </div>
        }
      />

      {selectedStamp && (
        <div className="flex flex-col justify-between gap-3 rounded-lg border border-stone-200 bg-white px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-xs text-stone-500">
              <span className="font-mono font-semibold text-[#181715]">
                {selectedStamp.portCode}
              </span>
              <span aria-hidden="true">·</span>
              <span>{selectedStamp.earned ? 'Cleared & Stamped' : 'Threshold Not Yet Reached'}</span>
            </div>
            <p className="mt-1 font-serif text-lg font-medium text-[#181715]">
              {selectedStamp.title}
            </p>
            <p className="text-xs text-stone-600">Criteria: {selectedStamp.criteria}</p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[11px] text-stone-500">Your Local Evidence</p>
            <p className="font-mono text-sm font-semibold text-[#1B365D] tabular-nums">
              {selectedStamp.evidenceValue}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * SPREAD 4: Activity Rhythm & 52-Week Heatmap (Pages 07 - 08)
 * ============================================================================ */
export function ActivityRhythmSpread({ stats }: { stats: AggregatedStats }) {
  const [hoveredDay, setHoveredDay] = useState<{ date: string; tokens: number } | null>(null);

  // Build 52 weeks × 7 days grid covering 2026
  const startOfYear = Date.UTC(2026, 0, 1);
  const startDow = new Date(startOfYear).getUTCDay(); // 0 = Sun
  const cells: Array<{ date: string; level: 0 | 1 | 2 | 3 | 4; tokens: number; week: number; dow: number }> = [];

  for (let dayOffset = 0; dayOffset < 365; dayOffset++) {
    const d = new Date(startOfYear + dayOffset * 86_400_000);
    const ymd = d.toISOString().slice(0, 10);
    const activity = stats.dailyMap[ymd];
    const gridPos = dayOffset + startDow;
    cells.push({
      date: ymd,
      level: activity?.level ?? 0,
      tokens: activity?.totalTokens ?? 0,
      week: Math.floor(gridPos / 7),
      dow: gridPos % 7,
    });
  }

  const levelColors = ['#EBE7DF', '#C7D3E3', '#7E9CC0', '#3B6294', '#1B365D'];
  const maxHourTokens = Math.max(1, ...stats.hourly.map((h) => h.totalTokens));

  return (
    <PassportSpreadShell
      leftPageNum="07"
      rightPageNum="08"
      leftHeading="2026 Daily Dispatch Heatmap"
      rightHeading="Circadian Coding Rhythm"
      leftContent={
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs text-stone-500">Active Building Days</p>
              <p className="font-serif text-3xl font-semibold text-[#181715] tabular-nums">
                {stats.activeDays} days
              </p>
            </div>
            <div className="text-right font-mono text-xs text-stone-600 tabular-nums">
              {hoveredDay
                ? `${formatShortDate(hoveredDay.date)} · ${formatCompactTokens(hoveredDay.tokens)}`
                : stats.busiestDay
                  ? `Peak Day: ${formatShortDate(stats.busiestDay.date)}`
                  : 'Hover any cell'}
            </div>
          </div>

          {/* 52-Week SVG Heatmap */}
          <div className="mt-6 overflow-x-auto pb-2">
            <svg
              viewBox="0 0 540 94"
              className="w-full min-w-[420px]"
              role="img"
              aria-label="2026 daily coding agent activity heatmap"
            >
              {cells.map((c) => (
                <rect
                  key={c.date}
                  x={c.week * 10 + 4}
                  y={c.dow * 11 + 8}
                  width={8}
                  height={8}
                  rx={1.5}
                  fill={levelColors[c.level]}
                  className="cursor-pointer transition-opacity hover:opacity-80"
                  onMouseEnter={() => setHoveredDay({ date: c.date, tokens: c.tokens })}
                  onMouseLeave={() => setHoveredDay(null)}
                >
                  <title>{`${c.date}: ${formatCompactTokens(c.tokens)} tokens`}</title>
                </rect>
              ))}
            </svg>
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-stone-500">
            <span>Jan 2026</span>
            <div className="flex items-center gap-1.5">
              <span>Quiet</span>
              {levelColors.map((hex) => (
                <span
                  key={hex}
                  style={{ backgroundColor: hex }}
                  className="inline-block h-2.5 w-2.5 rounded-[2px]"
                  aria-hidden="true"
                />
              ))}
              <span>Peak</span>
            </div>
            <span>Dec 2026</span>
          </div>

          {/* Key Streak & Peak Records */}
          <dl className="mt-7 grid grid-cols-2 gap-4 border-t border-stone-200 pt-5">
            <div>
              <dt className="text-xs text-stone-500">Longest Streak</dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-[#181715] tabular-nums">
                {stats.longestStreakDays} days
              </dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500">Busiest Single Day</dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-[#9A3412] tabular-nums">
                {stats.busiestDay ? formatCompactTokens(stats.busiestDay.tokens) : '—'}
              </dd>
              {stats.busiestDay && (
                <p className="text-[11px] text-stone-500">
                  {formatShortDate(stats.busiestDay.date)}
                </p>
              )}
            </div>
          </dl>
        </div>
      }
      rightContent={
        <div>
          <p className="text-xs text-stone-500">Peak Agent Hour (UTC)</p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <h3 className="font-serif text-3xl font-semibold text-[#181715]">
              {stats.peakHourLabel}
            </h3>
            <span className="text-xs text-stone-500">
              {stats.peakHour >= 21 || stats.peakHour <= 3
                ? 'Late-Night Shipping Window'
                : stats.peakHour <= 11
                  ? 'Morning Architecture Window'
                  : 'Afternoon Deep-Work Window'}
            </span>
          </div>

          {/* 24-Hour Circadian Bar Chart */}
          <div className="mt-7">
            <div className="flex h-36 items-end gap-1">
              {stats.hourly.map((hb) => {
                const hPct = Math.max(4, Math.round((hb.totalTokens / maxHourTokens) * 100));
                const isPeak = hb.hour === stats.peakHour && hb.totalTokens > 0;
                return (
                  <div
                    key={hb.hour}
                    className="flex h-full flex-1 flex-col items-center justify-end"
                    title={`${formatHourLabel(hb.hour)}: ${formatCompactTokens(hb.totalTokens)} tokens`}
                  >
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

          {/* Annual Summary Narrative */}
          <div className="mt-7 border-t border-stone-200 pt-5 text-sm leading-relaxed text-stone-600">
            <p>
              Across <strong className="font-semibold text-[#181715]">{stats.activeDays}</strong>{' '}
              active days in 2026, your busiest month was{' '}
              <strong className="font-semibold text-[#181715]">
                {stats.busiestMonth?.label ?? '—'}
              </strong>{' '}
              with{' '}
              <span className="font-mono font-semibold text-[#181715] tabular-nums">
                {stats.busiestMonth ? formatCompactTokens(stats.busiestMonth.tokens) : '0'}
              </span>{' '}
              tokens processed. Your API compute equivalent reached{' '}
              <span className="font-mono font-semibold text-[#181715] tabular-nums">
                {formatCurrencyUsd(stats.estimatedValueUsd)}
              </span>
              .
            </p>
          </div>
        </div>
      }
    />
  );
}
