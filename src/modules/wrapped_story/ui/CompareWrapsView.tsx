import { useEffect, useState } from 'react';
import { formatCompactTokens, formatCurrencyUsd } from '../../../core/utils/formatters';
import { ArrowLeft, GitCompare, Search, Sparkles } from 'lucide-react';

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
  mySnapshot: PublicWrapSnapshot;
  initialPeerSlug?: string;
  onBack: () => void;
}

function formatHour(h: number): string {
  const normalized = ((h % 24) + 24) % 24;
  const suffix = normalized >= 12 ? 'PM' : 'AM';
  const h12 = normalized % 12 === 0 ? 12 : normalized % 12;
  return `${h12}:00 ${suffix}`;
}

export function CompareWrapsView({
  mySnapshot,
  initialPeerSlug = 'peer26a',
  onBack,
}: CompareWrapsViewProps) {
  const [peerSlugInput, setPeerSlugInput] = useState(initialPeerSlug);
  const [peer, setPeer] = useState<PublicWrapSnapshot | null>(null);
  const [peerSlugLoaded, setPeerSlugLoaded] = useState<string>(initialPeerSlug);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPeer = async (slug: string) => {
    const clean = slug.trim().toLowerCase().replace(/^.*\/s\//, '');
    if (!/^[a-z0-9]{6,12}$/.test(clean)) {
      setError('Enter a valid 6–12 character wrap slug (e.g. peer26a).');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/wraps/${clean}`);
      if (!res.ok) {
        setError('Wrap link not found or was revoked by its owner.');
        setPeer(null);
      } else {
        const data = (await res.json()) as { slug: string; payload: PublicWrapSnapshot };
        setPeer(data.payload);
        setPeerSlugLoaded(data.slug);
      }
    } catch {
      setError('Could not fetch wrap comparison right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPeer(initialPeerSlug);
  }, [initialPeerSlug]);

  const rows: Array<{
    label: string;
    mine: string;
    theirs: string;
    winner: 'me' | 'them' | 'tie';
  }> = peer
    ? [
        {
          label: 'Total 2026 Tokens',
          mine: formatCompactTokens(mySnapshot.totalTokens),
          theirs: formatCompactTokens(peer.totalTokens),
          winner:
            mySnapshot.totalTokens > peer.totalTokens
              ? 'me'
              : mySnapshot.totalTokens < peer.totalTokens
                ? 'them'
                : 'tie',
        },
        {
          label: 'Deduplicated Active Days',
          mine: `${mySnapshot.activeDays} / 365`,
          theirs: `${peer.activeDays} / 365`,
          winner:
            mySnapshot.activeDays > peer.activeDays
              ? 'me'
              : mySnapshot.activeDays < peer.activeDays
                ? 'them'
                : 'tie',
        },
        {
          label: 'Longest Streak',
          mine: `${mySnapshot.longestStreakDays} days`,
          theirs: `${peer.longestStreakDays} days`,
          winner:
            mySnapshot.longestStreakDays > peer.longestStreakDays
              ? 'me'
              : mySnapshot.longestStreakDays < peer.longestStreakDays
                ? 'them'
                : 'tie',
        },
        {
          label: 'Clean Cache Hit Rate',
          mine: `${mySnapshot.cacheHitRatePct.toFixed(1)}%`,
          theirs: `${peer.cacheHitRatePct.toFixed(1)}%`,
          winner:
            mySnapshot.cacheHitRatePct > peer.cacheHitRatePct
              ? 'me'
              : mySnapshot.cacheHitRatePct < peer.cacheHitRatePct
                ? 'them'
                : 'tie',
        },
        {
          label: 'Peak Coding Hour',
          mine: formatHour(mySnapshot.peakHour),
          theirs: formatHour(peer.peakHour),
          winner: 'tie',
        },
        {
          label: 'Lead Coding Agent',
          mine: mySnapshot.topAgents[0]?.label ?? '—',
          theirs: peer.topAgents[0]?.label ?? '—',
          winner: 'tie',
        },
        ...(!mySnapshot.hideCosts && !peer.hideCosts
          ? [
              {
                label: 'API-Equivalent Value',
                mine: formatCurrencyUsd(mySnapshot.apiEquivalentUsd ?? 0),
                theirs: formatCurrencyUsd(peer.apiEquivalentUsd ?? 0),
                winner: 'tie' as const,
              },
            ]
          : []),
      ]
    : [];

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-[#181715]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to 8-Slide Wrapped</span>
          </button>
          <h1 className="mt-2 font-serif text-3xl font-medium text-[#181715]">
            Head-to-Head Stack Compare
          </h1>
          <p className="mt-1 text-xs text-stone-500">
            Compare your 2026 tokens, archetypes, peak hours, and agent roster against any shared wrap slug.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadPeer(peerSlugInput);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={peerSlugInput}
              onChange={(e) => setPeerSlugInput(e.target.value)}
              placeholder="Friend slug (e.g. peer26a)"
              aria-label="Friend wrap slug"
              className="rounded-md border border-stone-300 bg-white py-2 pr-3 pl-8 font-mono text-xs text-[#181715] focus:border-[#1B365D] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1B365D] px-3.5 py-2 text-xs font-semibold text-[#F7F4EE] hover:bg-[#122644] disabled:opacity-50"
          >
            <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{loading ? 'Loading...' : 'Compare'}</span>
          </button>
        </form>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {error}
        </p>
      )}

      {peer && (
        <div className="mt-6 space-y-6">
          {/* Archetype Face-Off Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-[#1B365D]/30 bg-white p-6">
              <p className="font-mono text-[11px] font-semibold text-[#1B365D] uppercase">
                Your 2026 Stack · @{mySnapshot.handle}
              </p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-[#181715]">
                {mySnapshot.fullName}
              </h2>
              <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-[#1B365D]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{mySnapshot.archetypeTitle}</span>
              </p>
              <p className="mt-1 text-xs text-stone-600">{mySnapshot.archetypeReason}</p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-[#FBF9F4] p-6">
              <p className="font-mono text-[11px] font-semibold text-stone-500 uppercase">
                Peer Wrap ({peerSlugLoaded}) · @{peer.handle}
              </p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-[#181715]">
                {peer.fullName}
              </h2>
              <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-[#8B3A21]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{peer.archetypeTitle}</span>
              </p>
              <p className="mt-1 text-xs text-stone-600">{peer.archetypeReason}</p>
            </div>
          </div>

          {/* Side-by-Side Comparison Ledger */}
          <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-[#FBF9F4] text-xs text-stone-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Metric</th>
                  <th className="px-5 py-3 text-right font-medium text-[#1B365D]">
                    @{mySnapshot.handle}
                  </th>
                  <th className="px-5 py-3 text-right font-medium text-[#8B3A21]">
                    @{peer.handle}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {rows.map((r) => (
                  <tr key={r.label}>
                    <td className="px-5 py-3.5 text-xs font-medium text-stone-600">{r.label}</td>
                    <td
                      className={`px-5 py-3.5 text-right font-mono text-sm tabular-nums ${
                        r.winner === 'me' ? 'font-bold text-[#1B365D]' : 'text-[#181715]'
                      }`}
                    >
                      {r.mine}
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-mono text-sm tabular-nums ${
                        r.winner === 'them' ? 'font-bold text-[#8B3A21]' : 'text-[#181715]'
                      }`}
                    >
                      {r.theirs}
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
