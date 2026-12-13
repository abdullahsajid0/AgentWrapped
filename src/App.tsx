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
import { WrappedStoryView } from './modules/wrapped_story';
import { SessionLedgerView } from './modules/session_ledger';
import { ExportModal } from './modules/passport_export';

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

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [activeTab, setActiveTab] = useState<AppTab>('passport');
  const [profile, setProfile] = useState<HolderProfile>(initial.profile);
  const [sources, setSources] = useState<ImportSource[]>(initial.sources);
  const [records, setRecords] = useState<SessionRecord[]>(initial.records);
  const [hideCosts, setHideCosts] = useState<boolean>(false);
  const [exportOpen, setExportOpen] = useState(false);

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

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F4EE] text-[#181715]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenExport={() => setExportOpen(true)}
      />

      <main className="flex-1">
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
            hideCosts={hideCosts}
            onToggleHideCosts={() => setHideCosts((v) => !v)}
            onOpenPassport={() => setActiveTab('passport')}
            onOpenExport={() => setExportOpen(true)}
            onGoToImport={() => setActiveTab('import')}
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
      </main>

      <footer className="border-t border-stone-200/80 py-6 text-center text-xs text-stone-500">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6 lg:px-8">
          <span>AgentPass 2026 · Local-First Developer Passport</span>
          <span>All log parsing and rendering runs locally on your device</span>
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
