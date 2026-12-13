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
import { PassportBookView } from './modules/passport_book';
import { WrappedStoryView, type PublicWrapSnapshot } from './modules/wrapped_story';
import { SessionLedgerView } from './modules/session_ledger';
import { ExportModal } from './modules/passport_export';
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
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [activeTab, setActiveTab] = useState<AppTab>(
    initialRoute.compareSlug ? 'wrapped' : 'passport'
  );
  const [profile, setProfile] = useState<HolderProfile>(initial.profile);
  const [sources, setSources] = useState<ImportSource[]>(initial.sources);
  const [records, setRecords] = useState<SessionRecord[]>(initial.records);
  const [hideCosts, setHideCosts] = useState<boolean>(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Public shared wrap viewer state (/s/:slug)
  const [sharedSlug, setSharedSlug] = useState<string | null>(initialRoute.sharedSlug);
  const [sharedWrap, setSharedWrap] = useState<PublicWrapSnapshot | null>(null);
  const [sharedError, setSharedError] = useState<string | null>(null);
  const [compareSlug, setCompareSlug] = useState<string | null>(initialRoute.compareSlug);

  // Loopback CLI auto-hydration: reads `#token=<hex>` once, strips from address bar, fetches /api/local-summary
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash;
    const match = hash.match(/^#token=([a-f0-9]{32,128})$/i);
    if (!match) return;
    const token = match[1];
    // Immediately strip secret fragment from URL bar (keeps token in memory only)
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
        setActiveTab('wrapped');
      })
      .catch(() => {
        // Ignore when not running under local CLI loopback server
      });
  }, []);

  // Load shared public wrap when visiting /s/:slug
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
    <div className="flex min-h-screen flex-col bg-[#F7F4EE] text-[#181715]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={(tab) => exitSharedView(tab)}
        onOpenExport={() => setExportOpen(true)}
      />

      <main className="flex-1">
        {sharedSlug ? (
          <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
            {sharedError ? (
              <div className="rounded-xl border border-stone-200 bg-white p-8 text-center">
                <h1 className="font-serif text-3xl font-medium text-[#181715]">
                  Shared Wrapped Unavailable
                </h1>
                <p className="mt-2 text-sm text-stone-600">{sharedError}</p>
                <button
                  type="button"
                  onClick={() => exitSharedView('import')}
                  className="mt-6 rounded-md bg-[#1B365D] px-5 py-2.5 text-sm font-semibold text-[#F7F4EE] hover:bg-[#122644]"
                >
                  Create Your Own 2026 Wrapped
                </button>
              </div>
            ) : sharedWrap ? (
              <div className="rounded-xl border border-stone-200 bg-white p-7 sm:p-10">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4 text-xs text-stone-500">
                  <span className="font-mono">PUBLISHED 2026 WRAP · /s/{sharedSlug}</span>
                  <span className="font-mono">@{sharedWrap.handle}</span>
                </div>

                <h1 className="mt-5 font-serif text-4xl font-semibold text-[#181715]">
                  {sharedWrap.fullName} — {formatCompactTokens(sharedWrap.totalTokens)} tokens
                </h1>
                <p className="mt-2 text-base font-medium text-[#1B365D]">
                  {sharedWrap.archetypeTitle}
                </p>
                <p className="mt-1 text-sm text-stone-600">{sharedWrap.archetypeReason}</p>

                <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-stone-200 py-5 sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-stone-500">Active Days</dt>
                    <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">
                      {sharedWrap.activeDays} / 365
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-stone-500">Peak Streak</dt>
                    <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">
                      {sharedWrap.longestStreakDays} days
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-stone-500">Cache Hit Rate</dt>
                    <dd className="mt-1 font-mono text-xl font-semibold text-[#14532D] tabular-nums">
                      {sharedWrap.cacheHitRatePct.toFixed(1)}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-stone-500">API-Equiv. Value</dt>
                    <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">
                      {sharedWrap.hideCosts
                        ? 'Private'
                        : formatCurrencyUsd(sharedWrap.apiEquivalentUsd ?? 0)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => exitSharedView('wrapped', sharedSlug)}
                    className="rounded-md bg-[#1B365D] px-5 py-2.5 text-sm font-semibold text-[#F7F4EE] hover:bg-[#122644]"
                  >
                    Compare With Your Stack
                  </button>
                  <button
                    type="button"
                    onClick={() => exitSharedView('import')}
                    className="rounded-md border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium text-[#181715] hover:border-stone-500"
                  >
                    Generate Your Own Wrapped
                  </button>
                </div>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-stone-500">Loading shared Wrapped...</p>
            )}
          </section>
        ) : (
          <>
            {activeTab === 'passport' && (
              <PassportBookView
                profile={profile}
                stats={stats}
                initialOpen={autostart}
                onUpdateProfile={setProfile}
                onGoToImport={() => setActiveTab('import')}
              />
            )}

            {activeTab === 'wrapped' && FEATURE_FLAGS.ENABLE_WRAPPED_STORY && (
              <WrappedStoryView
                profile={profile}
                stats={stats}
                records={activeRecords}
                hideCosts={hideCosts}
                onToggleHideCosts={() => setHideCosts((v) => !v)}
                onOpenPassport={() => setActiveTab('passport')}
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
                onViewPassport={() => setActiveTab('passport')}
                onViewWrapped={() => setActiveTab('wrapped')}
              />
            )}

            {activeTab === 'ledger' && FEATURE_FLAGS.ENABLE_LEDGER_VIEW && (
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

      <footer className="border-t border-stone-200/80 py-6 text-center text-xs text-stone-500">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span>AgentPass 2026 · Hybrid Local-First AI Agents Wrapped</span>
            <span aria-hidden="true">·</span>
            <a
              href={PROJECT_META.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[#1B365D] underline decoration-stone-300 underline-offset-4 hover:decoration-[#1B365D]"
            >
              github.com/{PROJECT_META.githubSlug}
            </a>
          </div>
          <span>100% local parsing · Opt-in redacted share links with instant revocation</span>
        </div>
      </footer>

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
