import { useState } from 'react';
import {
  GENERATED_ASSETS,
  PASSPORT_THEMES,
  type AggregatedStats,
  type HolderProfile,
  type PassportThemeId,
} from '../../../core/models/domain';
import { formatCompactTokens } from '../../../core/utils/formatters';
import { ArrowRight, Upload } from 'lucide-react';

interface PassportCoverProps {
  profile: HolderProfile;
  stats: AggregatedStats;
  onOpenPassport: () => void;
  onGoToImport: () => void;
  onChangeTheme: (theme: PassportThemeId) => void;
}

export function PassportCover({
  profile,
  stats,
  onOpenPassport,
  onGoToImport,
  onChangeTheme,
}: PassportCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const theme = PASSPORT_THEMES[profile.theme];

  return (
    <section className="mx-auto max-w-6xl py-4 sm:py-8">
      <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Left: Physical Passport Book Cover */}
        <div className="flex flex-col items-center justify-center lg:col-span-5">
          <button
            type="button"
            onClick={onOpenPassport}
            aria-label="Open 2026 Agent Passport booklet"
            style={{
              backgroundColor: theme.coverBg,
              borderColor: theme.borderHex,
              color: theme.foilText,
            }}
            className="group relative flex aspect-[3/4] w-full max-w-[380px] flex-col justify-between overflow-hidden rounded-r-2xl rounded-l-md border p-7 text-left shadow-xl transition-transform duration-200 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B365D] sm:p-9"
          >
            {/* Subtle book spine crease on left edge */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-black/35 via-white/5 to-transparent"
            />
            {/* Fine debossed inner border */}
            <div
              aria-hidden="true"
              style={{ borderColor: `${theme.foilText}38` }}
              className="pointer-events-none absolute inset-3.5 rounded-r-xl rounded-l-sm border"
            />

            {/* Top Foil Header */}
            <div className="relative z-10 text-center">
              <p className="text-[11px] font-medium tracking-[0.26em] uppercase opacity-90">
                Developer Archive · 2026
              </p>
              <h2 className="mt-2 font-serif text-2xl font-medium tracking-[0.14em] uppercase sm:text-3xl">
                Agent Passport
              </h2>
            </div>

            {/* Center Generated Crest Artwork */}
            <div className="relative z-10 mx-auto my-4 flex h-44 w-44 items-center justify-center overflow-hidden rounded-full sm:h-48 sm:w-48">
              {!imgFailed ? (
                <img
                  src={GENERATED_ASSETS.passportCoverCrest}
                  alt="Embossed gold astrolabe passport emblem"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-full w-full scale-[1.42] object-cover mix-blend-lighten opacity-95 transition-transform duration-300 group-hover:scale-[1.48] [mask-image:radial-gradient(circle,black_60%,transparent_94%)]"
                />
              ) : (
                <svg
                  viewBox="0 0 120 120"
                  className="h-28 w-28"
                  fill="none"
                  stroke={theme.foilText}
                  strokeWidth="1.2"
                  aria-hidden="true"
                >
                  <circle cx="60" cy="60" r="46" />
                  <circle cx="60" cy="60" r="32" strokeDasharray="3 3" />
                  <circle cx="60" cy="60" r="16" />
                  <path d="M60 10v100M10 60h100M25 25l70 70M95 25L25 95" opacity="0.6" />
                </svg>
              )}
            </div>

            {/* Bottom Foil Identity + Biometric e-Passport Symbol */}
            <div className="relative z-10 text-center">
              <p className="font-serif text-base font-medium tracking-wide">{profile.fullName}</p>
              <p className="mt-1 font-mono text-[11px] tracking-[0.18em] opacity-80 tabular-nums">
                {stats.passportNumber}
              </p>
              <div className="mt-4 flex items-center justify-center gap-2 opacity-75" aria-hidden="true">
                <svg width="26" height="16" viewBox="0 0 26 16" fill="none" stroke="currentColor" strokeWidth="1.2">
                  <rect x="1" y="1" width="24" height="14" rx="1.5" />
                  <circle cx="13" cy="8" r="3.2" />
                  <line x1="1" y1="8" x2="9.8" y2="8" />
                  <line x1="16.2" y1="8" x2="25" y2="8" />
                </svg>
              </div>
            </div>
          </button>

          {/* Cover Binding Theme Switcher */}
          <div className="mt-5 grid w-full max-w-[380px] grid-cols-4 gap-1.5">
            {(Object.keys(PASSPORT_THEMES) as PassportThemeId[]).map((id) => {
              const t = PASSPORT_THEMES[id];
              const shortLabel =
                id === 'navy'
                  ? 'Navy'
                  : id === 'obsidian'
                    ? 'Obsidian'
                    : id === 'forest'
                      ? 'Forest'
                      : 'Claret';
              const active = profile.theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={t.label}
                  onClick={() => onChangeTheme(id)}
                  className={`rounded-md border px-2 py-1.5 text-center text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#181715] bg-[#181715] text-[#F7F4EE]'
                      : 'border-stone-300 bg-transparent text-stone-700 hover:border-stone-500'
                  }`}
                >
                  {shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Editorial Dispatch & Quick Summary */}
        <div className="flex flex-col justify-center lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-stone-500">
            <span>2026 Year in Review</span>
            <span aria-hidden="true">·</span>
            <span>100% On-Device Processing</span>
            <span aria-hidden="true">·</span>
            <span>Antigravity, Codex, Claude Code &amp; More</span>
          </div>

          <h1 className="mt-4 font-serif text-4xl font-medium tracking-tight text-[#181715] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
            Your 2026 AI Agent Passport, compiled entirely on your machine.
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-stone-600">
            Create your 2026 Agent Wrapped in 3 simple steps — pick the agents you used, drop a
            folder or run our 1-click local scan, and explore every token, cache hit, and milestone
            inside your browser with zero uploads.
          </p>

          {/* Unboxed 3-Metric Archival Proof Strip */}
          <dl className="mt-8 grid grid-cols-3 gap-6 border-y border-stone-200 py-5">
            <div>
              <dt className="text-xs text-stone-500">2026 Tokens</dt>
              <dd className="mt-1 font-mono text-2xl font-semibold text-[#181715] tabular-nums sm:text-3xl">
                {formatCompactTokens(stats.totalTokens)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500">Active Agents</dt>
              <dd className="mt-1 font-mono text-2xl font-semibold text-[#181715] tabular-nums sm:text-3xl">
                {stats.agents.length}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500">Visas Stamped</dt>
              <dd className="mt-1 font-mono text-2xl font-semibold text-[#181715] tabular-nums sm:text-3xl">
                {stats.earnedStampCount} / {stats.stamps.length}
              </dd>
            </div>
          </dl>

          {/* Primary & Secondary Actions */}
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onOpenPassport}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#1B365D] px-6 py-2.5 text-sm font-semibold text-[#F7F4EE] transition-colors hover:bg-[#122644] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D] whitespace-nowrap shrink-0"
            >
              <span>Open Passport</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onGoToImport}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium text-[#181715] transition-colors hover:border-stone-500 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D] whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4 text-stone-600" aria-hidden="true" />
              <span>Add Your 2026 Data</span>
            </button>
          </div>

          <p className="mt-4 text-xs text-stone-500">
            Showing {stats.recordCount.toLocaleString('en-US')} local activity records · Switch
            to your own data anytime in Add Data.
          </p>
        </div>
      </div>
    </section>
  );
}
