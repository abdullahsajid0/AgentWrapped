import { useEffect, useMemo, useState } from 'react';
import { FEATURE_FLAGS } from './core/feature_flags';
import type { HolderProfile, ImportSource, SessionRecord } from './core/models/domain';
import { readLocalStorage, writeLocalStorage } from './core/storage/localStore';
import { TopNav, type AppTab } from './core/ui/TopNav';
import { aggregateSessionRecords } from './modules/analytics_engine';
import {
  createDemoBundle,
  DEFAULT_HOLDER_PROFILE,
  ImportStudio,
} from './modules/log_ingestion';
import { WrappedOverviewView } from './modules/wrapped_overview';
import { WrappedStoryView, type PublicWrapSnapshot } from './modules/wrapped_story';
import { SessionLedgerView } from './modules/session_ledger';
import { ExportModal } from './modules/passport_export';
import { CliCommandModal } from './modules/cli_guide';
import { formatCompactTokens, formatCurrencyUsd } from './core/utils/formatters';
import { PROJECT_META } from './core/config/projectMeta';

const STORAGE_KEYS = {
  profile: 'agentpass_2026_profile_v1',
  sources: 'agentpass_2026_sources_v1',
  records: 'agentpass_2026_records_v1',
} as const;

interface InitialAppState {
  profile: HolderProfile;
  sources: ImportSource[];
  records: SessionRecord[];
}

function loadInitialState(): InitialAppState {
  const savedProfile = readLocalStorage<HolderProfile | null>(STORAGE_KEYS.profile, null);
  const savedSources = readLocalStorage<ImportSource[] | null>(STORAGE_KEYS.sources, null);
  const savedRecords = readLocalStorage<SessionRecord[] | null>(STORAGE_KEYS.records, null);

  if (savedSources !== null && savedRecords !== null) {
    return {
      profile: savedProfile ?? DEFAULT_HOLDER_PROFILE,
      sources: savedSources,
      records: savedRecords,
    };
  }

  const demo = createDemoBundle('multi-agent');
  return {
    profile: savedProfile ?? DEFAULT_HOLDER_PROFILE,
    sources: [demo.source],
    records: demo.records,
  };
}

function detectInitialRoute(): {
  sharedSlug: string | null;
  compareSlug: string | null;
} {
  if (typeof window === 'undefined') return { sharedSlug: null, compareSlug: null };
  const p = window.location.pathname;
  const shareMatch = p.match(/^\/s\/([a-z0-9]{6,12})$/i);
  if (shareMatch) return { sharedSlug: shareMatch[1].toLowerCase(), compareSlug: null };
  const cmpMatch = p.match(/^\/compare\/([a-z0-9]{6,12})\/([a-z0-9]{6,12})$/i);
  if (cmpMatch) return { sharedSlug: null, compareSlug: cmpMatch[2].toLowerCase() };
  return { sharedSlug: null, compareSlug: null };
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const initialRoute = useMemo(() => detectInitialRoute(), []);

  const [activeTab, setActiveTab] = useState<AppTab>(
    initialRoute.compareSlug ? 'story' : 'overview'
  );
  const [profile, setProfile] = useState<HolderProfile>(initial.profile);
  const [sources, setSources] = useState<ImportSource[]>(initial.sources);
  const [records, setRecords] = useState<SessionRecord[]>(initial.records);
  const [hideCosts, setHideCosts] = useState<boolean>(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [cliModalOpen, setCliModalOpen] = useState(false);

  const [sharedSlug, setSharedSlug] = useState<string | null>(initialRoute.sharedSlug);
  const [sharedWrap, setSharedWrap] = useState<PublicWrapSnapshot | null>(null);
  const [sharedError, setSharedError] = useState<string | null>(null);
  const [compareSlug, setCompareSlug] = useState<string | null>(initialRoute.compareSlug);

  // Loopback CLI auto-hydration: reads `#token=<hex>` once, strips fragment, fetches /api/local-summary
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash;
    const match = hash.match(/^#token=([a-f0-9]{32,128})$/i);
    if (!match) return;
    const token = match[1];
    window.history.replaceState(null, '', window.location.pathname + window.location.search);

    fetch('/api/local-summary', {
      headers: { 'X-AgentPass-Token': token },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { records?: SessionRecord[]; noCost?: boolean } | null) => {
        if (!data || !Array.isArray(data.records)) return;
        const source: ImportSource = {
          id: 'local-cli-scan',
          name: 'Local CLI Telemetry Scan (127.0.0.1)',
          format: 'Hybrid CLI Scan',
          importedAt: new Date().toISOString(),
          recordCount: data.records.length,
          enabled: true,
          kind: 'file',
        };
        setSources([source]);
        setRecords(data.records);
        if (data.noCost) setHideCosts(true);
        setActiveTab('story');
      })
      .catch(() => {
        // Ignore outside loopback CLI server
      });
  }, []);

  useEffect(() => {
    if (!sharedSlug) return;
    fetch(`/api/wraps/${sharedSlug}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('This shared Wrapped link was not found or has been revoked.');
        return (await res.json()) as { payload: PublicWrapSnapshot };
      })
      .then((data) => {
        setSharedWrap(data.payload);
        setSharedError(null);
      })
      .catch((err: unknown) => {
        setSharedError(err instanceof Error ? err.message : 'Unable to load shared wrap.');
      });
  }, [sharedSlug]);

  useEffect(() => {
    writeLocalStorage(STORAGE_KEYS.profile, profile);
  }, [profile]);

  useEffect(() => {
    writeLocalStorage(STORAGE_KEYS.sources, sources);
  }, [sources]);

  useEffect(() => {
    writeLocalStorage(STORAGE_KEYS.records, records);
  }, [records]);

  const activeSourceIds = useMemo(
    () => new Set(sources.filter((s) => s.enabled).map((s) => s.id)),
    [sources]
  );

  const activeRecords = useMemo(
    () => records.filter((r) => activeSourceIds.has(r.sourceId)),
    [records, activeSourceIds]
  );

  const stats = useMemo(
    () => aggregateSessionRecords(activeRecords, profile),
    [activeRecords, profile]
  );

  const handleAddParsedSource = (source: ImportSource, newRecords: SessionRecord[]) => {
    setSources((prev) => [source, ...prev]);
    setRecords((prev) => [...newRecords, ...prev]);
  };

  const handleToggleSource = (sourceId: string) => {
    setSources((prev) =>
      prev.map((s) => (s.id === sourceId ? { ...s, enabled: !s.enabled } : s))
    );
  };

  const handleRemoveSource = (sourceId: string) => {
    setSources((prev) => prev.filter((s) => s.id !== sourceId));
    setRecords((prev) => prev.filter((r) => r.sourceId !== sourceId));
  };

  const handleLoadDemoPreset = (preset: 'multi-agent' | 'antigravity-codex') => {
    const bundle = createDemoBundle(preset);
    setSources([bundle.source]);
    setRecords(bundle.records);
  };

  const handleClearAll = () => {
    setSources([]);
    setRecords([]);
  };

  const exitSharedView = (targetTab: AppTab, nextCompareSlug?: string) => {
    setSharedSlug(null);
    setSharedWrap(null);
    setSharedError(null);
    if (nextCompareSlug) setCompareSlug(nextCompareSlug);
    setActiveTab(targetTab);
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#09090B] text-[#FAFAFA]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={(tab) => exitSharedView(tab)}
        onOpenCliModal={() => setCliModalOpen(true)}
      />

      <main className="flex-1">
        {sharedSlug ? (
          <section className="mx-auto max-w-4xl px-5 py-14 sm:px-8">
            {sharedError ? (
              <div className="rounded-2xl bg-[#111114] p-10 text-center">
                <h1 className="font-display text-3xl font-bold text-white">
                  Shared Wrapped Unavailable
                </h1>
                <p className="mt-2 text-sm text-zinc-400">{sharedError}</p>
                <button
                  type="button"
                  onClick={() => exitSharedView('overview')}
                  className="mt-6 rounded-xl bg-[#FF5526] px-6 py-3 text-sm font-semibold text-white hover:bg-[#E04419]"
                >
                  Create Your Own 2026 Wrapped
                </button>
              </div>
            ) : sharedWrap ? (
              <div className="rounded-[24px] bg-[#111114] p-8 sm:p-11">
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
                  <span className="font-mono">PUBLISHED 2026 WRAP · /s/{sharedSlug}</span>
                  <span className="font-mono">@{sharedWrap.handle}</span>
                </div>

                <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                  {sharedWrap.fullName} — {formatCompactTokens(sharedWrap.totalTokens)} tokens
                </h1>
                <p className="mt-2 font-display text-xl font-semibold text-[#FF5526]">
                  {sharedWrap.archetypeTitle}
                </p>
                <p className="mt-1 text-sm text-zinc-400">{sharedWrap.archetypeReason}</p>

                <dl className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-zinc-500">Active Days</dt>
                    <dd className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                      {sharedWrap.activeDays}/365
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500">Peak Streak</dt>
                    <dd className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                      {sharedWrap.longestStreakDays} days
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500">Cache Hit Rate</dt>
                    <dd className="mt-1 font-mono text-2xl font-semibold text-[#10B981] tabular-nums">
                      {sharedWrap.cacheHitRatePct.toFixed(1)}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500">API-Equiv. Value</dt>
                    <dd className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                      {sharedWrap.hideCosts
                        ? 'Private'
                        : formatCurrencyUsd(sharedWrap.apiEquivalentUsd ?? 0)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-9 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => exitSharedView('story', sharedSlug)}
                    className="rounded-xl bg-[#FF5526] px-5 py-3 text-sm font-semibold text-white hover:bg-[#E04419]"
                  >
                    Compare With Your Stack
                  </button>
                  <button
                    type="button"
                    onClick={() => exitSharedView('import')}
                    className="rounded-xl bg-[#18181B] px-5 py-3 text-sm font-medium text-zinc-100 hover:bg-zinc-800"
                  >
                    Generate Your Own Wrapped
                  </button>
                </div>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-zinc-400">Loading shared Wrapped…</p>
            )}
          </section>
        ) : (
          <>
            {activeTab === 'overview' && (
              <WrappedOverviewView
                profile={profile}
                stats={stats}
                records={activeRecords}
                onUpdateProfile={setProfile}
                onStartStory={() => setActiveTab('story')}
                onOpenCliModal={() => setCliModalOpen(true)}
                onOpenExport={() => setExportOpen(true)}
                onGoToImport={() => setActiveTab('import')}
              />
            )}

            {activeTab === 'story' && FEATURE_FLAGS.ENABLE_WRAPPED_STORY && (
              <WrappedStoryView
                profile={profile}
                stats={stats}
                records={activeRecords}
                hideCosts={hideCosts}
                onToggleHideCosts={() => setHideCosts((v) => !v)}
                onOpenOverview={() => setActiveTab('overview')}
                onOpenExport={() => setExportOpen(true)}
                onGoToImport={() => setActiveTab('import')}
                initialCompareSlug={compareSlug}
              />
            )}

            {activeTab === 'import' && (
              <ImportStudio
                sources={sources}
                onAddParsedSource={handleAddParsedSource}
                onToggleSource={handleToggleSource}
                onRemoveSource={handleRemoveSource}
                onLoadDemoPreset={handleLoadDemoPreset}
                onClearAll={handleClearAll}
                onViewOverview={() => setActiveTab('overview')}
                onViewStory={() => setActiveTab('story')}
              />
            )}

            {activeTab === 'activity' && FEATURE_FLAGS.ENABLE_LEDGER_VIEW && (
              <SessionLedgerView
                records={activeRecords}
                stats={stats}
                hideCosts={hideCosts}
                onToggleHideCosts={() => setHideCosts((v) => !v)}
                onGoToImport={() => setActiveTab('import')}
              />
            )}
          </>
        )}
      </main>

      <footer className="py-8 text-xs text-zinc-500">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 sm:flex-row sm:px-8">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span>AgentWrapped 2026</span>
            <span aria-hidden="true">·</span>
            <a
              href={PROJECT_META.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-zinc-400 underline underline-offset-4 hover:text-white"
            >
              github.com/{PROJECT_META.githubSlug}
            </a>
          </div>
          <span>100% local parsing · Opt-in revocable share links</span>
        </div>
      </footer>

      {cliModalOpen && (
        <CliCommandModal
          onClose={() => setCliModalOpen(false)}
          onGoToImport={() => setActiveTab('import')}
        />
      )}

      {exportOpen && FEATURE_FLAGS.ENABLE_PASSPORT_EXPORT && (
        <ExportModal
          profile={profile}
          stats={stats}
          onClose={() => setExportOpen(false)}
        />
      )}
    </div>
  );
}
