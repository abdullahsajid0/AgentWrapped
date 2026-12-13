import { useEffect, useState } from 'react';
import { formatCompactTokens, formatCurrencyUsd } from '../../../core/utils/formatters';

export interface PublicWrapSnapshot {
  readonly v: 1;
  readonly year: number;
  readonly handle: string;
  readonly fullName: string;
  readonly archetypeTitle: string;
  readonly archetypeReason: string;
  readonly totalTokens: number;
  readonly totalSessions: number;
  readonly activeDays: number;
  readonly longestStreakDays: number;
  readonly cacheHitRatePct: number;
  readonly peakHour: number;
  readonly hideCosts: boolean;
  readonly apiEquivalentUsd?: number;
  readonly cacheSavingsUsd?: number;
  readonly topAgents: ReadonlyArray<{
    readonly id: string;
    readonly label: string;
    readonly sharePct: number;
    readonly tokens: number;
  }>;
  readonly topModels: ReadonlyArray<{
    readonly name: string;
    readonly tokens: number;
  }>;
  readonly topTools: ReadonlyArray<{
    readonly name: string;
    readonly count: number;
  }>;
  readonly coverage: ReadonlyArray<{
    readonly agent: string;
    readonly days: number;
    readonly quality: 'exact' | 'mixed' | 'estimated';
  }>;
}

interface CompareWrapsViewProps {
  localWrap: PublicWrapSnapshot;
  initialPeerSlug?: string;
  onBack: () => void;
}

function formatHour(h: number): string {
  const hr = ((h % 24) + 24) % 24;
  const suffix = hr >= 12 ? 'PM' : 'AM';
  const hr12 = hr % 12 === 0 ? 12 : hr % 12;
  return `${hr12}:00 ${suffix}`;
}

export function CompareWrapsView({
  localWrap,
  initialPeerSlug = 'peer26a',
  onBack,
}: CompareWrapsViewProps) {
  const [slugInput, setSlugInput] = useState(initialPeerSlug);
  const [activeSlug, setActiveSlug] = useState(initialPeerSlug);
  const [peerWrap, setPeerWrap] = useState<PublicWrapSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/wraps/${encodeURIComponent(activeSlug)}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Wrap slug not found or revoked.');
        }
        const data = (await res.json()) as { payload: PublicWrapSnapshot };
        if (!cancelled) {
          setPeerWrap(data.payload);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPeerWrap(null);
          setError(err instanceof Error ? err.message : 'Unable to load peer wrap.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeSlug]);

  const rows = peerWrap
    ? [
        {
          label: 'Total 2026 Tokens',
          left: formatCompactTokens(localWrap.totalTokens),
          right: formatCompactTokens(peerWrap.totalTokens),
          winner: localWrap.totalTokens >= peerWrap.totalTokens ? 'left' : 'right',
        },
        {
          label: 'Deduplicated Active Days',
          left: `${localWrap.activeDays} / 365`,
          right: `${peerWrap.activeDays} / 365`,
          winner: localWrap.activeDays >= peerWrap.activeDays ? 'left' : 'right',
        },
        {
          label: 'Longest Streak',
          left: `${localWrap.longestStreakDays} days`,
          right: `${peerWrap.longestStreakDays} days`,
          winner: localWrap.longestStreakDays >= peerWrap.longestStreakDays ? 'left' : 'right',
        },
        {
          label: 'Clean Cache Hit Rate',
          left: `${localWrap.cacheHitRatePct.toFixed(1)}%`,
          right: `${peerWrap.cacheHitRatePct.toFixed(1)}%`,
          winner: localWrap.cacheHitRatePct >= peerWrap.cacheHitRatePct ? 'left' : 'right',
        },
        {
          label: 'Peak Coding Hour',
          left: formatHour(localWrap.peakHour),
          right: formatHour(peerWrap.peakHour),
          winner: 'tie',
        },
        {
          label: 'Lead Coding Agent',
          left: localWrap.topAgents[0]?.label ?? '—',
          right: peerWrap.topAgents[0]?.label ?? '—',
          winner: 'tie',
        },
        {
          label: 'API-Equivalent Value',
          left: localWrap.hideCosts
            ? 'Hidden'
            : formatCurrencyUsd(localWrap.apiEquivalentUsd ?? 0),
          right: peerWrap.hideCosts
            ? 'Hidden'
            : formatCurrencyUsd(peerWrap.apiEquivalentUsd ?? 0),
          winner: 'tie',
        },
      ]
    : [];

  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-8">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-medium text-zinc-400 hover:text-white"
          >
            ← Back to 8-Slide Wrapped
          </button>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Head-to-Head Stack Compare
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Compare your 2026 tokens, archetypes, peak hours, and agent roster against any shared wrap slug.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const cleaned = slugInput.trim().toLowerCase().replace(/^.*\/s\//, '');
            if (cleaned) setActiveSlug(cleaned);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={slugInput}
            onChange={(e) => setSlugInput(e.target.value)}
            placeholder="Enter slug (e.g. peer26a)"
            aria-label="Peer wrap slug"
            className="w-44 rounded-lg bg-[#111114] px-3.5 py-2 font-mono text-xs text-white placeholder:text-zinc-500 focus:outline-2 focus:outline-[#FF5526]"
          />
          <button
            type="submit"
            className="min-h-[36px] rounded-lg bg-[#FF5526] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E04419] whitespace-nowrap"
          >
            Compare
          </button>
        </form>
      </div>

      {loading && (
        <div className="rounded-2xl bg-[#111114] p-10 text-center text-sm text-zinc-400">
          Loading peer wrap snapshot…
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl bg-[#111114] p-8 text-center">
          <p className="text-sm font-medium text-red-400">{error}</p>
          <button
            type="button"
            onClick={() => {
              setSlugInput('peer26a');
              setActiveSlug('peer26a');
            }}
            className="mt-4 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#09090B] hover:bg-zinc-200"
          >
            Load Benchmark Peer (peer26a)
          </button>
        </div>
      )}

      {!loading && peerWrap && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-[#111114] p-6">
              <p className="font-mono text-[11px] text-[#FF5526]">
                YOUR 2026 STACK · @{localWrap.handle}
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-bold text-white">
                {localWrap.fullName}
              </h2>
              <p className="mt-2 text-sm font-semibold text-zinc-200">
                {localWrap.archetypeTitle}
              </p>
              <p className="mt-1 text-xs text-zinc-500">{localWrap.archetypeReason}</p>
            </div>

            <div className="rounded-2xl bg-[#111114] p-6">
              <p className="font-mono text-[11px] text-[#3B82F6]">
                PEER WRAP ({activeSlug.toUpperCase()}) · @{peerWrap.handle}
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-bold text-white">
                {peerWrap.fullName}
              </h2>
              <p className="mt-2 text-sm font-semibold text-zinc-200">
                {peerWrap.archetypeTitle}
              </p>
              <p className="mt-1 text-xs text-zinc-500">{peerWrap.archetypeReason}</p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl bg-[#111114]">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-[#18181B] text-xs text-zinc-400">
                  <th className="px-6 py-3.5 font-medium">Metric</th>
                  <th className="px-6 py-3.5 text-right font-mono font-semibold text-[#FF5526]">
                    @{localWrap.handle}
                  </th>
                  <th className="px-6 py-3.5 text-right font-mono font-semibold text-[#3B82F6]">
                    @{peerWrap.handle}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {rows.map((row) => (
                  <tr key={row.label}>
                    <td className="px-6 py-4 text-xs font-medium text-zinc-300">{row.label}</td>
                    <td
                      className={`px-6 py-4 text-right font-mono text-sm tabular-nums ${
                        row.winner === 'left' ? 'font-semibold text-white' : 'text-zinc-400'
                      }`}
                    >
                      {row.left}
                    </td>
                    <td
                      className={`px-6 py-4 text-right font-mono text-sm tabular-nums ${
                        row.winner === 'right' ? 'font-semibold text-white' : 'text-zinc-400'
                      }`}
                    >
                      {row.right}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
