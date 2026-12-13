import { useEffect, useState } from 'react';
import { FEATURE_FLAGS } from '../../../core/feature_flags';
import type { AggregatedStats, HolderProfile, PassportThemeId } from '../../../core/models/domain';
import { PassportCover } from './PassportCover';
import {
  ActivityRhythmSpread,
  AgentFleetSpread,
  IdentityAndTokenSpread,
  VisaStampsSpread,
} from './PassportSpreads';
import { HolderEditorDrawer } from './HolderEditorDrawer';
import { ChevronLeft, ChevronRight, Upload } from 'lucide-react';

export type PassportPageKey = 'cover' | 'identity' | 'fleet' | 'stamps' | 'rhythm';

interface PassportBookViewProps {
  profile: HolderProfile;
  stats: AggregatedStats;
  initialOpen?: boolean;
  onUpdateProfile: (profile: HolderProfile) => void;
  onGoToImport: () => void;
}

export function PassportBookView({
  profile,
  stats,
  initialOpen = false,
  onUpdateProfile,
  onGoToImport,
}: PassportBookViewProps) {
  const [page, setPage] = useState<PassportPageKey>(initialOpen ? 'identity' : 'cover');
  const [editorOpen, setEditorOpen] = useState(false);

  const pages: Array<{ id: PassportPageKey; label: string; enabled: boolean }> = [
    { id: 'cover', label: 'Cover', enabled: true },
    { id: 'identity', label: '01–02 Identity & Tokens', enabled: true },
    { id: 'fleet', label: '03–04 Agent Fleet', enabled: true },
    { id: 'stamps', label: '05–06 Visa Stamps', enabled: true },
    {
      id: 'rhythm',
      label: '07–08 Activity Rhythm',
      enabled: FEATURE_FLAGS.ENABLE_ACTIVITY_HEATMAP,
    },
  ];
  const visiblePages = pages.filter((p) => p.enabled);
  const currentIdx = visiblePages.findIndex((p) => p.id === page);

  const goPrev = () => {
    if (currentIdx > 0) setPage(visiblePages[currentIdx - 1].id);
  };
  const goNext = () => {
    if (currentIdx < visiblePages.length - 1) setPage(visiblePages[currentIdx + 1].id);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (editorOpen) return;
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleThemeChange = (theme: PassportThemeId) => {
    onUpdateProfile({ ...profile, theme });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {stats.recordCount === 0 && page !== 'cover' ? (
        <div className="mx-auto max-w-2xl rounded-xl border border-stone-200 bg-white p-10 text-center">
          <p className="text-xs font-medium text-stone-500">Unstamped Passport</p>
          <h2 className="mt-2 font-serif text-3xl font-medium text-[#181715]">
            No local agent logs loaded yet.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-stone-600">
            Drop your local Antigravity, Codex CLI, Claude Code, Gemini CLI, or CSV telemetry files
            in Import Logs, or load a sample 2026 archive to preview every spread.
          </p>
          <button
            type="button"
            onClick={onGoToImport}
            className="mt-6 inline-flex items-center gap-2 rounded-md bg-[#1B365D] px-5 py-2.5 text-sm font-semibold text-[#F7F4EE] hover:bg-[#122644]"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Open Import Studio</span>
          </button>
        </div>
      ) : (
        <>
          {page === 'cover' && (
            <PassportCover
              profile={profile}
              stats={stats}
              onOpenPassport={() => setPage('identity')}
              onGoToImport={onGoToImport}
              onChangeTheme={handleThemeChange}
            />
          )}

          {page !== 'cover' && (
            <div className="mx-auto max-w-6xl space-y-5">
              {/* Top Spread Switcher & Navigation Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Passport spreads"
                  className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EFECE4] p-1"
                >
                  {visiblePages.map((p) => {
                    const active = p.id === page;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setPage(p.id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white text-[#181715] shadow-xs'
                            : 'text-stone-600 hover:text-[#181715]'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={goPrev}
                    disabled={currentIdx <= 0}
                    aria-label="Previous passport spread"
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-[#181715] transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    disabled={currentIdx >= visiblePages.length - 1}
                    aria-label="Next passport spread"
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-[#181715] transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {page === 'identity' && (
                <IdentityAndTokenSpread
                  profile={profile}
                  stats={stats}
                  onEditHolder={() => setEditorOpen(true)}
                />
              )}
              {page === 'fleet' && <AgentFleetSpread stats={stats} />}
              {page === 'stamps' && <VisaStampsSpread stats={stats} />}
              {page === 'rhythm' && <ActivityRhythmSpread stats={stats} />}
            </div>
          )}
        </>
      )}

      {editorOpen && (
        <HolderEditorDrawer
          profile={profile}
          onSave={onUpdateProfile}
          onClose={() => setEditorOpen(false)}
        />
      )}
    </div>
  );
}
