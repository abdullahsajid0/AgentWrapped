import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  FolderArchive,
  Maximize2,
  Play,
  SlidersHorizontal,
  Terminal,
  Upload,
} from 'lucide-react';
import type {
  AggregatedStats,
  AgentId,
  HolderProfile,
  ImportSource,
  SessionRecord,
} from '../../../core/models/domain';
import { buildIntegrityReport } from '../../../core/telemetry';
import { AgentIcon } from '../../../core/ui/AgentIcons';
import { SCANNABLE_AGENTS } from '../../log_ingestion/logic/collectorScript';
import { parseAgentLogText } from '../../log_ingestion';
import {
  buildSocialCaption,
  buildTailoredCliCommand,
  buildWrappedInsights,
  exportCarouselZipPack,
  exportSingleDeckSlidePng,
  exportSinglePosterPdf,
  exportStoryDeckPdf,
  PRINT_EDITIONS,
  renderSocialPosterDataUrl,
  SOCIAL_FORMATS,
  SocialPosterCard,
  StoryCarouselPreview,
  type PrintEditionId,
  type SocialFormat,
} from '../../social_share';

interface WrappedOverviewViewProps {
  profile: HolderProfile;
  stats: AggregatedStats;
  records: readonly SessionRecord[];
  isSampleData: boolean;
  hideCosts: boolean;
  onToggleHideCosts: () => void;
  onUpdateProfile: (next: HolderProfile) => void;
  onAddParsedSource: (source: ImportSource, records: SessionRecord[]) => void;
  onLoadDemoPreset: (preset: 'multi-agent' | 'antigravity-codex') => void;
  onStartStory: () => void;
  onGoToImport: () => void;
}

const ALL_AGENT_IDS: AgentId[] = SCANNABLE_AGENTS.map((a) => a.id);

export function WrappedOverviewView({
  profile,
  stats,
  records,
  isSampleData,
  hideCosts,
  onToggleHideCosts,
  onUpdateProfile,
  onAddParsedSource,
  onLoadDemoPreset,
  onStartStory,
  onGoToImport,
}: WrappedOverviewViewProps) {
  const [selectedAgents, setSelectedAgents] = useState<AgentId[]>(ALL_AGENT_IDS);
  const [cmdSource, setCmdSource] = useState<'npx' | 'github'>('npx');
  const [showCmdOptions, setShowCmdOptions] = useState(false);
  const [demoPreset, setDemoPreset] = useState<'multi-agent' | 'antigravity-codex'>('multi-agent');
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [socialFormat, setSocialFormat] = useState<SocialFormat>('linkedin');
  const [edition, setEdition] = useState<PrintEditionId>('cobalt');
  const [shareMode, setShareMode] = useState<'single' | 'carousel'>('single');
  const [carouselSlide, setCarouselSlide] = useState(0);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const integrity = useMemo(
    () => buildIntegrityReport(records, stats.longestStreakDays),
    [records, stats.longestStreakDays]
  );

  const insights = useMemo(
    () => buildWrappedInsights(stats, integrity, hideCosts),
    [stats, integrity, hideCosts]
  );

  const tailoredCommand = useMemo(
    () =>
      buildTailoredCliCommand({
        source: cmdSource,
        selectedAgents,
        allAgentCount: SCANNABLE_AGENTS.length,
        hideCosts,
      }),
    [cmdSource, selectedAgents, hideCosts]
  );

  const toggleAgent = (id: AgentId) => {
    setSelectedAgents((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((a) => a !== id);
      }
      return [...prev, id];
    });
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(tailoredCommand);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard may be restricted
    }
  };

  const showExportNotice = (msg: string) => {
    setExportNotice(msg);
    window.setTimeout(() => setExportNotice(null), 3200);
  };

  const handleDownloadPoster = () => {
    const spec = SOCIAL_FORMATS.find((f) => f.id === socialFormat) ?? SOCIAL_FORMATS[0];
    const url = renderSocialPosterDataUrl({
      format: socialFormat,
      edition,
      profile,
      stats,
      activeDays: integrity.deduplicatedActiveDays,
      cacheHitRatePct: integrity.cleanCacheHitRatePct,
      archetypeTitle: integrity.archetype.title,
      insights,
      activeLine: insights.usageSummaryLine,
    });
    if (!url) return;
    const handleSlug = (profile.handle || '2026').replace(/[^a-z0-9_-]/gi, '').toLowerCase();
    const a = document.createElement('a');
    a.href = url;
    a.download = `agentwrapped-2026-${handleSlug}-${spec.filenameTag}.png`;
    a.click();
    showExportNotice(`Saved ${spec.shortLabel} poster PNG`);
  };

  const handleDownloadCardPdf = () => {
    const spec = SOCIAL_FORMATS.find((f) => f.id === socialFormat) ?? SOCIAL_FORMATS[1];
    exportSinglePosterPdf({
      format: socialFormat,
      edition,
      profile,
      stats,
      activeDays: integrity.deduplicatedActiveDays,
      cacheHitRatePct: integrity.cleanCacheHitRatePct,
      archetypeTitle: integrity.archetype.title,
      insights,
      activeLine: insights.usageSummaryLine,
    });
    showExportNotice(`Saved ${spec.shortLabel} Card PDF`);
  };

  const handleDownloadFullPdf = () => {
    const res = exportStoryDeckPdf({
      format: socialFormat,
      edition,
      profile,
      stats,
      integrity,
      insights,
      activeLine: insights.usageSummaryLine,
      hideCosts,
    });
    showExportNotice(`Saved ${res.pageCount}-page Story PDF`);
  };

  const handleDownloadCarouselZip = () => {
    const res = exportCarouselZipPack({
      format: socialFormat,
      edition,
      profile,
      stats,
      integrity,
      insights,
      activeLine: insights.usageSummaryLine,
      hideCosts,
    });
    showExportNotice(`Saved ${res.slideCount} PNG slides (.zip)`);
  };

  const handleDownloadCurrentSlidePng = () => {
    exportSingleDeckSlidePng(carouselSlide, {
      format: socialFormat,
      edition,
      profile,
      stats,
      integrity,
      insights,
      activeLine: insights.usageSummaryLine,
      hideCosts,
    });
    showExportNotice(`Saved slide ${carouselSlide + 1} of 8 as PNG`);
  };

  const handleCopyCaption = async () => {
    const caption = buildSocialCaption({
      format: socialFormat,
      stats,
      activeDays: integrity.deduplicatedActiveDays,
      cacheHitRatePct: integrity.cleanCacheHitRatePct,
      archetypeTitle: integrity.archetype.title,
      isCarousel: shareMode === 'carousel',
      builderGrade: insights.builderGrade,
    });
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      // Clipboard may be restricted
    }
  };

  const handleQuickFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    let added = 0;
    try {
      const text = await file.text();
      const sourceId = `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const result = parseAgentLogText(text, sourceId);
      if (result.records.length > 0) {
        onAddParsedSource(
          {
            id: sourceId,
            name: file.name,
            format: result.formatLabel,
            importedAt: new Date().toISOString(),
            recordCount: result.records.length,
            enabled: true,
            kind: 'file',
          },
          result.records
        );
        added = result.records.length;
      }
    } catch {
      // Ignore unreadable file
    }
    if (added > 0) {
      setUploadNotice({
        kind: 'success',
        text: `Loaded ${added.toLocaleString('en-US')} local sessions from ${file.name}.`,
      });
    } else {
      setUploadNotice({
        kind: 'error',
        text: 'Could not parse that file — try my-2026-wrapped.json or open Logs.',
      });
    }
  };

  const activeSpec = SOCIAL_FORMATS.find((f) => f.id === socialFormat) ?? SOCIAL_FORMATS[1];
  const activeEdition = PRINT_EDITIONS[edition];

  return (
    <div className="bg-[#FAFAFA] text-[#111111]">
      <section className="mx-auto max-w-6xl px-5 pt-10 pb-20 sm:px-8 lg:pt-14">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-14">
          {/* LEFT 5 COLS: Clean, unboxed minimal flow */}
          <div className="lg:col-span-5 lg:pt-2">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#737373]">
              <span>2026 Year in Code</span>
              <span aria-hidden="true">·</span>
              <span>100% On-Device</span>
            </div>

            <h1 className="mt-3 text-4xl font-bold leading-[1.04] tracking-[-0.04em] text-[#111111] sm:text-[3rem]">
              Your year in AI code.
            </h1>

            <p className="mt-3.5 max-w-md text-[15px] leading-relaxed text-[#525252]">
              {!isSampleData
                ? insights.heroSentence
                : 'Scan your local coding agents in one line, drop the generated JSON here, and export your 2026 Wrapped.'}
            </p>

            {/* Supported IDE icon strip */}
            <div className="mt-4 flex flex-wrap items-center gap-2 text-[#525252]" aria-label="Supported AI coding agents">
              {SCANNABLE_AGENTS.map((agent) => (
                <span
                  key={agent.id}
                  title={agent.shortName}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E5] bg-white px-2.5 py-1 text-[11px] font-medium text-[#404040]"
                >
                  <AgentIcon agent={agent.id} className="h-3 w-3 text-[#111111]" />
                  <span>{agent.shortName}</span>
                </span>
              ))}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.jsonl,.csv,.txt"
              className="sr-only"
              onChange={(e) => {
                void handleQuickFileUpload(e.target.files);
                e.target.value = '';
              }}
            />

            {/* STEP 1 & 2: Always-visible CLI Scanner + Dropzone */}
            <div className="mt-8 space-y-4">
              {/* 1. Terminal Command */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#525252]">
                    1. Scan locally in your terminal
                  </span>
                  <div className="flex items-center gap-2.5">
                    <div
                      className="inline-flex rounded-md bg-[#EFEFEF] p-0.5 text-[11px]"
                      role="group"
                      aria-label="Choose CLI runner"
                    >
                      <button
                        type="button"
                        onClick={() => setCmdSource('npx')}
                        className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                          cmdSource === 'npx'
                            ? 'bg-white text-[#111111] shadow-xs'
                            : 'text-[#737373] hover:text-[#111111]'
                        }`}
                      >
                        npx
                      </button>
                      <button
                        type="button"
                        onClick={() => setCmdSource('github')}
                        className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                          cmdSource === 'github'
                            ? 'bg-white text-[#111111] shadow-xs'
                            : 'text-[#737373] hover:text-[#111111]'
                        }`}
                      >
                        GitHub
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowCmdOptions((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#737373] hover:text-[#111111]"
                    >
                      <span>Filter</span>
                      {showCmdOptions ? (
                        <ChevronUp className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-[#111111] px-3.5 py-2.5 text-[#FAFAFA]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Terminal className="h-3.5 w-3.5 shrink-0 text-[#A3A3A3]" aria-hidden="true" />
                    <code className="truncate font-mono text-[13px]">{tailoredCommand}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCommand()}
                    className="inline-flex min-h-[30px] shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#E5E5E5] whitespace-nowrap"
                  >
                    {copiedCmd ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#126E4D]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                {showCmdOptions && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 rounded-xl border border-[#E5E5E5] bg-white p-2.5">
                    {SCANNABLE_AGENTS.map((agent) => {
                      const active = selectedAgents.includes(agent.id);
                      return (
                        <button
                          key={agent.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleAgent(agent.id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#111111] text-white'
                              : 'border border-[#E5E5E5] bg-[#FAFAFA] text-[#525252] hover:text-[#111111]'
                          }`}
                        >
                          <AgentIcon agent={agent.id} className="h-3 w-3" />
                          <span>{agent.shortName}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2. Dropzone */}
              <div>
                <span className="text-xs font-medium text-[#525252]">
                  2. Drop your generated JSON
                </span>
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Drop or select your my-2026-wrapped.json file"
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    void handleQuickFileUpload(e.dataTransfer.files);
                  }}
                  className={`mt-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 transition-colors ${
                    dragActive
                      ? 'border-[#1841C4] bg-[#EEF2FF]'
                      : 'border-[#D4D4D4] bg-white hover:border-[#111111]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111111]">
                      Drop <span className="font-mono">my-2026-wrapped.json</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#737373]">
                      JSON, JSONL, or CSV · stays in your browser
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[#1841C4] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#13349F] whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Upload</span>
                  </button>
                </div>
              </div>

              {!isSampleData && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D1FAE5] bg-[#F0FDF4] px-3.5 py-2.5 text-xs text-[#166534]"
                  role="status"
                >
                  <span className="font-mono text-[11px] font-semibold">
                    LOCAL DATA LOADED · {stats.agents.length} IDEs
                  </span>
                  <button
                    type="button"
                    onClick={onStartStory}
                    className="inline-flex items-center gap-1 font-semibold text-[#1841C4] hover:text-[#13349F]"
                  >
                    <span>Play Story</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {uploadNotice && (
                <p
                  className={`text-xs font-medium ${
                    uploadNotice.kind === 'success' ? 'text-[#126E4D]' : 'text-[#C82315]'
                  }`}
                  role="status"
                >
                  {uploadNotice.text}
                </p>
              )}
            </div>

            {/* Highlighted Identity & Personalization Card */}
            {(() => {
              const isDefaultIdentity =
                profile.fullName.trim() === 'John Doe' || profile.handle.trim() === 'johndoe';
              const initials = (profile.fullName.trim() || 'AW')
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0]?.toUpperCase() ?? '')
                .join('');

              return (
                <div
                  className={`mt-6 rounded-2xl border p-4 transition-all ${
                    isDefaultIdentity
                      ? 'border-[#1841C4]/45 bg-[#F8FAFF] shadow-sm'
                      : 'border-[#E5E5E5] bg-white shadow-xs'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                          isDefaultIdentity
                            ? 'bg-[#1841C4] text-white'
                            : 'bg-[#111111] text-white'
                        }`}
                      >
                        {initials || 'AW'}
                      </span>
                      <div>
                        <span className="text-xs font-semibold text-[#111111]">
                          3. Personalize your card
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#111111] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        GRADE {insights.builderGrade}
                      </span>
                      <span className="text-[11px] font-medium text-[#525252]">
                        {insights.gradeLabel}
                      </span>
                    </div>
                  </div>

                  {isDefaultIdentity ? (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#EEF2FF] px-3 py-1.5 text-[11px]">
                      <span className="font-medium text-[#1841C4]">
                        Using demo name — swap in yours before exporting.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateProfile({ ...profile, fullName: '', handle: '' });
                          nameInputRef.current?.focus();
                        }}
                        className="font-semibold text-[#1841C4] underline underline-offset-2 hover:text-[#13349F] whitespace-nowrap"
                      >
                        Clear default
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#126E4D]">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      <span>Card personalized for {profile.fullName.trim() || 'you'}</span>
                    </p>
                  )}

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-[11px] font-semibold text-[#525252]">Your Name</span>
                      <input
                        ref={nameInputRef}
                        type="text"
                        autoComplete="name"
                        value={profile.fullName}
                        onChange={(e) => onUpdateProfile({ ...profile, fullName: e.target.value })}
                        placeholder="Ada Lovelace"
                        className="mt-1 w-full rounded-xl border border-[#D4D4D4] bg-white px-3.5 py-2.5 text-sm font-medium text-[#111111] transition-colors hover:border-[#A3A3A3] focus:border-[#1841C4]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-[#525252]">Your @Handle</span>
                      <div className="mt-1 flex items-center rounded-xl border border-[#D4D4D4] bg-white px-3.5 py-2.5 transition-colors hover:border-[#A3A3A3] focus-within:border-[#1841C4] focus-within:ring-2 focus-within:ring-[#1841C4]">
                        <span className="mr-1 font-mono text-sm font-medium text-[#737373]" aria-hidden="true">
                          @
                        </span>
                        <input
                          type="text"
                          autoComplete="username"
                          value={profile.handle}
                          onChange={(e) =>
                            onUpdateProfile({ ...profile, handle: e.target.value.replace(/^@/, '') })
                          }
                          placeholder="handle"
                          className="w-full bg-transparent font-mono text-sm font-medium text-[#111111] focus:outline-none"
                        />
                      </div>
                    </label>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAEAEA] pt-3">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#525252]">
                      <input
                        type="checkbox"
                        checked={hideCosts}
                        onChange={onToggleHideCosts}
                        className="h-3.5 w-3.5 accent-[#1841C4]"
                      />
                      <span>Hide $ spend</span>
                    </label>

                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={onStartStory}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1841C4] hover:text-[#13349F]"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>8-Slide Story</span>
                      </button>

                      <button
                        type="button"
                        onClick={onGoToImport}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#737373] hover:text-[#111111]"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Logs &amp; Charts</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* RIGHT 7 COLS: Minimal Gallery Wrapped Stage */}
          <div className="lg:col-span-7">
            {/* Compact single-surface studio toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="inline-flex rounded-lg bg-[#EFEFEF] p-0.5"
                  role="tablist"
                  aria-label="Choose single card or full story carousel"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shareMode === 'single'}
                    onClick={() => setShareMode('single')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      shareMode === 'single'
                        ? 'bg-[#111111] text-white'
                        : 'text-[#525252] hover:text-[#111111]'
                    }`}
                  >
                    Card
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shareMode === 'carousel'}
                    onClick={() => setShareMode('carousel')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      shareMode === 'carousel'
                        ? 'bg-[#111111] text-white'
                        : 'text-[#525252] hover:text-[#111111]'
                    }`}
                  >
                    8-Slide Deck
                  </button>
                </div>

                <div
                  className="inline-flex rounded-lg bg-[#EFEFEF] p-0.5"
                  role="tablist"
                  aria-label="Choose social media card size"
                >
                  {SOCIAL_FORMATS.map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      role="tab"
                      aria-selected={socialFormat === fmt.id}
                      onClick={() => setSocialFormat(fmt.id)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        socialFormat === fmt.id
                          ? 'bg-white text-[#111111] shadow-xs'
                          : 'text-[#525252] hover:text-[#111111]'
                      }`}
                    >
                      {fmt.id === 'tiktok' ? '9:16' : fmt.id === 'linkedin' ? '4:5' : '16:9'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Print edition swatches + Fullscreen icon */}
              <div className="flex items-center gap-2.5">
                <span className="hidden font-mono text-[11px] text-[#737373] sm:inline">
                  {activeEdition.label}
                </span>
                <div className="flex items-center gap-1.5" aria-label="Choose print edition theme">
                  {(Object.keys(PRINT_EDITIONS) as PrintEditionId[]).map((id) => {
                    const ed = PRINT_EDITIONS[id];
                    const selected = edition === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setEdition(id)}
                        title={ed.label}
                        aria-label={`${ed.label} print edition`}
                        aria-pressed={selected}
                        className={`h-5 w-5 rounded-full border transition-transform ${
                          selected
                            ? 'scale-110 ring-2 ring-[#111111] ring-offset-2'
                            : 'border-[#D4D4D4] hover:scale-105'
                        }`}
                        style={{ backgroundColor: ed.swatch }}
                      />
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={onStartStory}
                  title="Open fullscreen 8-slide story"
                  aria-label="Open fullscreen 8-slide story"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E5E5] bg-white text-[#525252] transition-colors hover:bg-[#F5F5F5] hover:text-[#111111]"
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Clean Gallery Stage */}
            <div className="aw-preview-stage mt-3.5 flex min-h-[440px] items-center justify-center rounded-2xl border border-[#E5E5E5] p-5 sm:p-8">
              {shareMode === 'single' ? (
                <SocialPosterCard
                  format={socialFormat}
                  edition={edition}
                  profile={profile}
                  stats={stats}
                  activeDays={integrity.deduplicatedActiveDays}
                  cacheHitRatePct={integrity.cleanCacheHitRatePct}
                  archetypeTitle={integrity.archetype.title}
                  insights={insights}
                  activeLine={insights.usageSummaryLine}
                />
              ) : (
                <StoryCarouselPreview
                  format={socialFormat}
                  edition={edition}
                  profile={profile}
                  stats={stats}
                  integrity={integrity}
                  insights={insights}
                  activeLine={insights.usageSummaryLine}
                  hideCosts={hideCosts}
                  activeSlide={carouselSlide}
                  onSlideChange={setCarouselSlide}
                />
              )}
            </div>

            {/* Clean Export Row */}
            {shareMode === 'single' ? (
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={handleDownloadPoster}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#262626] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{activeSpec.shortLabel} PNG</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCardPdf}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#1841C4] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#13349F] whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Card PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyCaption()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#E5E5E5] bg-white px-4 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#F5F5F5] whitespace-nowrap"
                >
                  {copiedCaption ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#126E4D]" aria-hidden="true" />
                      <span>Caption Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Caption</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={handleDownloadFullPdf}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#1841C4] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#13349F] whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>8-Slide PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadCarouselZip}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#262626] whitespace-nowrap"
                  >
                    <FolderArchive className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>PNG Pack (.zip)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyCaption()}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#E5E5E5] bg-white px-4 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#F5F5F5] whitespace-nowrap"
                  >
                    {copiedCaption ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#126E4D]" aria-hidden="true" />
                        <span>Caption Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Caption</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between px-1 text-[11px] text-[#737373]">
                  <span>{activeSpec.label} ({activeSpec.ratioLabel})</span>
                  <button
                    type="button"
                    onClick={handleDownloadCurrentSlidePng}
                    className="font-medium text-[#525252] underline underline-offset-4 hover:text-[#111111]"
                  >
                    Save Slide {carouselSlide + 1} PNG only
                  </button>
                </div>
              </div>
            )}

            {/* Quiet single-line demo switcher below stage */}
            {isSampleData && (
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#737373]">
                <span>Previewing sample data</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDemoPreset('multi-agent');
                      onLoadDemoPreset('multi-agent');
                    }}
                    className={`underline-offset-4 ${
                      demoPreset === 'multi-agent'
                        ? 'font-semibold text-[#111111] underline'
                        : 'hover:text-[#111111]'
                    }`}
                  >
                    5-Agent
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setDemoPreset('antigravity-codex');
                      onLoadDemoPreset('antigravity-codex');
                    }}
                    className={`underline-offset-4 ${
                      demoPreset === 'antigravity-codex'
                        ? 'font-semibold text-[#111111] underline'
                        : 'hover:text-[#111111]'
                    }`}
                  >
                    Antigravity + Codex
                  </button>
                </div>
              </div>
            )}

            {exportNotice && (
              <p className="mt-2.5 text-center font-mono text-xs text-[#126E4D]" role="status">
                {exportNotice}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
