import { useEffect, useState } from 'react';
import { formatCompactTokens, formatCurrencyUsd, formatHourLabel } from '../../../core/utils/formatters';

export interface PublicWrapSnapshot {
  v: 1;
  year: number;
  handle: string;
  fullName: string;
  archetypeTitle: string;
  archetypeReason: string;
  totalTokens: number;
  totalSessions: number;
  activeDays: number;
  longestStreakDays: number;
  cacheHitRatePct: number;
  peakHour: number;
  hideCosts: boolean;
  apiEquivalentUsd?: number;
  cacheSavingsUsd?: number;
  topAgents: Array<{ id: string; label: string; sharePct: number; tokens: number }>;
  topModels: Array<{ name: string; tokens: number }>;
  topTools: Array<{ name: string; count: number }>;
  coverage: Array<{ agent: string; days: number; quality: string }>;
}

interface CompareWrapsViewProps {
  mySnapshot: PublicWrapSnapshot;
  initialPeerSlug?: string;
  onBack: () => void;
}

export function CompareWrapsView({
  mySnapshot,
  initialPeerSlug = 'peer26a',
  onBack,
}: CompareWrapsViewProps) {
  const [slugInput, setSlugInput] = useState(initialPeerSlug);
  const [peer, setPeer] = useState<PublicWrapSnapshot | null>(null);
  const [peerSlugLoaded, setPeerSlugLoaded] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPeer = async (rawSlug: string) => {
    const clean = rawSlug.trim().replace(/^.*\/s\//, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
    if (!clean) {
      setError('Enter a shared wrap slug (for example: peer26a).');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/wraps/${clean}`);
      if (!res.ok) {
        throw new Error(`No published wrap found for "${clean}".`);
      }
      const data = (await res.json()) as { slug: string; payload: PublicWrapSnapshot };
      setPeer(data.payload);
      setPeerSlugLoaded(data.slug);
    } catch (err) {
      setPeer(null);
      setError(err instanceof Error ? err.message : 'Unable to load shared wrap.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPeer(initialPeerSlug);
  }, [initialPeerSlug]);

  const rows = peer
    ? [
        {
          label: 'Total 2026 Tokens',
          mine: formatCompactTokens(mySnapshot.totalTokens),
          theirs: formatCompactTokens(peer.totalTokens),
          winner: mySnapshot.totalTokens >= peer.totalTokens ? 'mine' : 'theirs',
        },
        {
          label: 'Active Days',
          mine: `${mySnapshot.activeDays} / 365`,
          theirs: `${peer.activeDays} / 365`,
          winner: mySnapshot.activeDays >= peer.activeDays ? 'mine' : 'theirs',
        },
        {
          label: 'Longest Streak',
          mine: `${mySnapshot.longestStreakDays} days`,
          theirs: `${peer.longestStreakDays} days`,
          winner: mySnapshot.longestStreakDays >= peer.longestStreakDays ? 'mine' : 'theirs',
        },
        {
          label: 'Clean Cache Hit Rate',
          mine: `${mySnapshot.cacheHitRatePct.toFixed(1)}%`,
          theirs: `${peer.cacheHitRatePct.toFixed(1)}%`,
          winner: mySnapshot.cacheHitRatePct >= peer.cacheHitRatePct ? 'mine' : 'theirs',
        },
        {
          label: 'Peak Coding Hour',
          mine: formatHourLabel(mySnapshot.peakHour),
          theirs: formatHourLabel(peer.peakHour),
          winner: 'tie',
        },
        {
          label: 'Lead Coding Agent',
          mine: mySnapshot.topAgents[0]?.label ?? '—',
          theirs: peer.topAgents[0]?.label ?? '—',
          winner: 'tie',
        },
        {
          label: 'API-Equivalent Value',
          mine: mySnapshot.hideCosts
            ? 'Hidden'
            : formatCurrencyUsd(mySnapshot.apiEquivalentUsd ?? 0),
          theirs: peer.hideCosts ? 'Hidden' : formatCurrencyUsd(peer.apiEquivalentUsd ?? 0),
          winner: 'tie',
        },
      ]
    : [];

  return (
    <section className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-medium text-[#6B665E] underline underline-offset-4 hover:text-[#171614]"
          >
            ← Back to 8-Slide Wrapped
          </button>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#171614] sm:text-4xl">
            Compare Your 2026 Stack
          </h1>
          <p className="mt-1.5 text-sm text-[#57534E]">
            Compare your tokens, archetype, and active days side by side against any shared slug.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadPeer(slugInput);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={slugInput}
            onChange={(e) => setSlugInput(e.target.value)}
            placeholder="Paste slug (e.g. peer26a)"
            aria-label="Peer share slug"
            className="w-48 rounded-xl border border-[#DCD7CE] bg-white px-3.5 py-2 font-mono text-xs text-[#171614] focus:border-[#1841C4] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="min-h-[36px] rounded-xl bg-[#1841C4] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#13349F] disabled:opacity-50 whitespace-nowrap"
          >
            {loading ? 'Loading…' : 'Compare'}
          </button>
        </form>
      </div>

      {error && <p className="mt-4 text-xs text-[#C82315]">{error}</p>}

      {peer && (
        <>
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#E2DDD4] bg-white p-6">
              <p className="font-mono text-xs font-semibold text-[#1841C4]">
                YOUR 2026 STACK · @{mySnapshot.handle}
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-[#171614]">
                {mySnapshot.fullName}
              </h2>
              <p className="mt-1 text-sm font-medium text-[#171614]">
                {mySnapshot.archetypeTitle}
              </p>
              <p className="mt-1 text-xs text-[#6B665E]">{mySnapshot.archetypeReason}</p>
            </div>

            <div className="rounded-2xl border border-[#E2DDD4] bg-white p-6">
              <p className="font-mono text-xs font-semibold text-[#126E4D]">
                SHARED STACK ({peerSlugLoaded.toUpperCase()}) · @{peer.handle}
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-[#171614]">
                {peer.fullName}
              </h2>
              <p className="mt-1 text-sm font-medium text-[#171614]">{peer.archetypeTitle}</p>
              <p className="mt-1 text-xs text-[#6B665E]">{peer.archetypeReason}</p>
            </div>
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-[#E2DDD4] bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E8E4DC] bg-[#FAF8F4] text-[#6B665E]">
                  <th className="px-5 py-3.5 font-medium">Metric</th>
                  <th className="px-5 py-3.5 text-right font-mono font-semibold text-[#1841C4]">
                    @{mySnapshot.handle}
                  </th>
                  <th className="px-5 py-3.5 text-right font-mono font-semibold text-[#126E4D]">
                    @{peer.handle}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5]">
                {rows.map((row) => (
                  <tr key={row.label}>
                    <td className="px-5 py-3.5 font-medium text-[#171614]">{row.label}</td>
                    <td
                      className={`px-5 py-3.5 text-right font-mono tabular-nums ${
                        row.winner === 'mine' ? 'font-bold text-[#171614]' : 'text-[#6B665E]'
                      }`}
                    >
                      {row.mine}
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-mono tabular-nums ${
                        row.winner === 'theirs' ? 'font-bold text-[#171614]' : 'text-[#6B665E]'
                      }`}
                    >
                      {row.theirs}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
