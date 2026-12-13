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
  Play,
  RotateCcw,
  Shuffle,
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
  onStartStory,
  onGoToImport,
}: WrappedOverviewViewProps) {
  const [selectedAgents, setSelectedAgents] = useState<AgentId[]>(ALL_AGENT_IDS);
  const [cmdSource, setCmdSource] = useState<'npx' | 'github'>('npx');
  const [showCmdOptions, setShowCmdOptions] = useState(false);
  const [showUploadBoxAgain, setShowUploadBoxAgain] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [socialFormat, setSocialFormat] = useState<SocialFormat>('linkedin');
  const [edition, setEdition] = useState<PrintEditionId>('cobalt');
  const [shareMode, setShareMode] = useState<'single' | 'carousel'>('single');
  const [carouselSlide, setCarouselSlide] = useState(0);
  const [memeIndex, setMemeIndex] = useState(0);
  const [customLine, setCustomLine] = useState('');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const integrity = useMemo(
    () => buildIntegrityReport(records, stats.longestStreakDays),
    [records, stats.longestStreakDays]
  );

  const insights = useMemo(
    () => buildWrappedInsights(stats, integrity, hideCosts),
    [stats, integrity, hideCosts]
  );

  const activeMemeLine = insights.memeLines[memeIndex % insights.memeLines.length] ?? insights.memeLines[0];
  const activeLine = customLine.trim() ? customLine : activeMemeLine;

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
      activeLine,
    });
    if (!url) return;
    const handleSlug = (profile.handle || '2026').replace(/[^a-z0-9_-]/gi, '').toLowerCase();
    const a = document.createElement('a');
    a.href = url;
    a.download = `agentwrapped-2026-${handleSlug}-${spec.filenameTag}.png`;
    a.click();
    showExportNotice(`Saved ${spec.shortLabel} poster PNG`);
  };

  const handleDownloadFullPdf = () => {
    const res = exportStoryDeckPdf({
      format: socialFormat,
      edition,
      profile,
      stats,
      integrity,
      insights,
      activeLine,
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
      activeLine,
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
      activeLine,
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
      customLine: activeLine,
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
    let added = 0;
    for (const file of Array.from(files)) {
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
          added += result.records.length;
        }
      } catch {
        // Ignore unreadable file
      }
    }
    if (added > 0) {
      setShowUploadBoxAgain(false);
      setUploadNotice(`Loaded ${added.toLocaleString('en-US')} local sessions into your 2026 Wrapped.`);
    } else {
      setUploadNotice('Could not parse that file — try my-2026-wrapped.json or open Advanced View.');
    }
  };

  const activeSpec = SOCIAL_FORMATS.find((f) => f.id === socialFormat) ?? SOCIAL_FORMATS[1];
  const isReadyMode = !isSampleData && !showUploadBoxAgain;

  return (
    <div className="bg-[#F7F5F0] text-[#171614]">
      <section className="mx-auto max-w-6xl px-5 pt-8 pb-16 sm:px-8 lg:pt-11">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* LEFT 5 COLS: Ultra-Simple 2-Step Home Flow */}
          <div className="lg:col-span-5">
            <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#6B665E]">
              2026 Year in Code · 100% Local on Your PC
            </p>

            <h1 className="mt-2.5 font-display text-4xl font-extrabold leading-[1.06] tracking-tight text-[#171614] sm:text-[2.75rem]">
              {isReadyMode
                ? 'Your 2026 Wrapped is ready.'
                : 'Turn your AI coding logs into art.'}
            </h1>

            <p className="mt-3 text-[15px] leading-relaxed text-[#57534E]">
              {isReadyMode
                ? insights.heroSentence
                : 'Run one local command to scan your coding agents, drop the JSON file here, and download your card or 8-slide carousel.'}
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.jsonl,.csv,.txt"
              multiple
              className="sr-only"
              onChange={(e) => {
                void handleQuickFileUpload(e.target.files);
                e.target.value = '';
              }}
            />

            {/* STEP 1: Simple Terminal + Upload Card (collapses cleanly after upload) */}
            {isReadyMode ? (
              <div className="mt-6 rounded-2xl border border-[#C7E6D5] bg-[#EFFAF3] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#124734]">
                    LOCAL JSON LOADED · {stats.agents.length} IDEs
                  </span>
                  <div className="flex shrink-0 items-center gap-3 text-xs whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="font-semibold text-[#124734] underline underline-offset-4 hover:text-[#0B2E22] whitespace-nowrap"
                    >
                      Replace JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowUploadBoxAgain(true)}
                      className="text-[#4B6B5C] underline underline-offset-4 hover:text-[#124734] whitespace-nowrap"
                    >
                      Command
                    </button>
                  </div>
                </div>

                {/* Detected IDE chips with icons */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {stats.agents.slice(0, 5).map((ag) => (
                    <span
                      key={ag.agent}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#C7E6D5] bg-white px-2.5 py-1 text-xs font-semibold text-[#171614]"
                    >
                      <AgentIcon agent={ag.agent} className="h-3.5 w-3.5 text-[#1841C4]" />
                      <span>{ag.label}</span>
                      <span className="font-mono text-[11px] text-[#6B665E]">
                        {Math.round(ag.sharePct)}%
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-[#E2DDD4] bg-white p-5">
                {/* Step 1: One-line npx command */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#171614]">
                    1. Run this in your terminal
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCmdOptions((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B665E] hover:text-[#171614]"
                  >
                    <span>Filter IDEs</span>
                    {showCmdOptions ? (
                      <ChevronUp className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3 w-3" aria-hidden="true" />
                    )}
                  </button>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl bg-[#1C1B19] px-3.5 py-3 text-[#F7F5F0]">
                  <div className="flex min-w-0 items-center gap-2">
                    <Terminal className="h-3.5 w-3.5 shrink-0 text-[#F5B82E]" aria-hidden="true" />
                    <code className="truncate font-mono text-[13px]">{tailoredCommand}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCommand()}
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg bg-[#F5B82E] px-3 py-1 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#E5A71D] whitespace-nowrap"
                  >
                    {copiedCmd ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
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

                {/* Collapsible IDE & privacy options (hidden by default to stay ultra-clean) */}
                {showCmdOptions && (
                  <div className="mt-3 rounded-xl bg-[#FAF8F4] p-3 border border-[#EAE5DC]">
                    <div className="flex flex-wrap gap-1.5">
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
                                ? 'bg-[#171614] text-white'
                                : 'bg-white text-[#57534E] border border-[#E2DDD4] hover:text-[#171614]'
                            }`}
                          >
                            <AgentIcon agent={agent.id} className="h-3 w-3" />
                            <span>{agent.shortName}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B665E]">
                      <label className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={hideCosts}
                          onChange={onToggleHideCosts}
                          className="h-3.5 w-3.5 accent-[#1841C4]"
                        />
                        <span>Hide spend (--no-cost)</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setCmdSource(cmdSource === 'npx' ? 'github' : 'npx')}
                        className="underline underline-offset-2 hover:text-[#171614]"
                      >
                        {cmdSource === 'npx' ? 'Use GitHub direct' : 'Use npx'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 2: Direct JSON upload dropzone */}
                <div className="mt-4">
                  <span className="text-xs font-semibold text-[#171614]">
                    2. Upload your generated JSON here
                  </span>
                  <div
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
                    className={`mt-2 flex items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3.5 transition-colors ${
                      dragActive
                        ? 'border-[#1841C4] bg-[#EEF2FF]'
                        : 'border-[#CFCAC0] bg-[#FAF8F4]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#171614]">
                        Drop <span className="font-mono">my-2026-wrapped.json</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6B665E]">
                        Previewing John Doe&apos;s demo data · Upload yours to replace it
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-[#1841C4] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#13349F] whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Upload JSON</span>
                    </button>
                  </div>
                </div>

                {!isSampleData && (
                  <button
                    type="button"
                    onClick={() => setShowUploadBoxAgain(false)}
                    className="mt-3 text-[11px] font-medium text-[#6B665E] underline underline-offset-4 hover:text-[#171614]"
                  >
                    Hide command box
                  </button>
                )}

                {uploadNotice && (
                  <p className="mt-2.5 text-xs font-medium text-[#126E4D]" role="status">
                    {uploadNotice}
                  </p>
                )}
              </div>
            )}

            {/* PERSONALIZE CARD: Builder Grade + Name/Handle + Meme / Custom Line */}
            <div className="mt-4 rounded-2xl border border-[#E2DDD4] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[#171614] px-2 py-0.5 font-mono text-[11px] font-bold text-[#F5B82E]">
                    GRADE {insights.builderGrade}
                  </span>
                  <span className="text-xs font-semibold text-[#171614]">
                    {insights.gradeLabel}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[#6B665E]">
                  {isSampleData ? 'DEMO DATA · JOHN DOE' : 'YOUR UPLOADED DATA'}
                </span>
              </div>

              {/* Meme / Custom Quote Line Editor */}
              <div className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="poster-quip-input" className="text-[11px] font-semibold text-[#57534E]">
                    Poster Line / Meme Quip (auto-generated or write yours)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomLine('');
                        setMemeIndex((i) => (i + 1) % insights.memeLines.length);
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-[#F2EFE9] px-2 py-1 text-[11px] font-semibold text-[#171614] transition-colors hover:bg-[#E6E1D7]"
                    >
                      <Shuffle className="h-3 w-3" aria-hidden="true" />
                      <span>Shuffle</span>
                    </button>
                    {customLine.trim() && (
                      <button
                        type="button"
                        onClick={() => setCustomLine('')}
                        title="Reset to auto-generated line"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B665E] hover:text-[#171614]"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>
                <input
                  id="poster-quip-input"
                  type="text"
                  maxLength={120}
                  value={customLine}
                  onChange={(e) => setCustomLine(e.target.value)}
                  placeholder={activeMemeLine}
                  className="mt-1.5 w-full rounded-xl border border-[#DCD7CE] bg-[#FAF9F6] px-3 py-2 text-xs text-[#171614] placeholder:text-[#57534E] focus:border-[#1841C4] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Name & Handle */}
              <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[11px] font-medium text-[#6B665E]">Display Name</span>
                  <input
                    type="text"
                    value={profile.fullName}
                    onChange={(e) => onUpdateProfile({ ...profile, fullName: e.target.value })}
                    placeholder="John Doe"
                    className="mt-1 w-full rounded-xl border border-[#DCD7CE] bg-[#FAF9F6] px-3 py-2 text-xs text-[#171614] focus:border-[#1841C4] focus:bg-white focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium text-[#6B665E]">@Handle</span>
                  <input
                    type="text"
                    value={profile.handle}
                    onChange={(e) =>
                      onUpdateProfile({ ...profile, handle: e.target.value.replace(/^@/, '') })
                    }
                    placeholder="johndoe"
                    className="mt-1 w-full rounded-xl border border-[#DCD7CE] bg-[#FAF9F6] px-3 py-2 font-mono text-xs text-[#171614] focus:border-[#1841C4] focus:bg-white focus:outline-none"
                  />
                </label>
              </div>

              {!isSampleData && profile.fullName.trim() === 'John Doe' && (
                <p className="mt-2 text-[11px] font-medium text-[#1841C4]">
                  Tip: Replace &ldquo;John Doe&rdquo; above with your own name and @handle before downloading.
                </p>
              )}

              {/* Quiet next-step actions: Fullscreen Story + Gated Advanced View */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE5] pt-3.5">
                <button
                  type="button"
                  onClick={onStartStory}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1841C4] hover:text-[#13349F]"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Play 8-Slide Story</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onGoToImport}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B665E] hover:text-[#171614]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Advanced View (Charts &amp; Logs)</span>
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT 7 COLS: Unified Poster & 8-Slide Carousel Studio */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[#E2DDD4] bg-white p-5 sm:p-6">
              {/* Row 1: Single Card vs 8-Slide Carousel + Print Edition Swatches (shared by BOTH!) */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  className="inline-flex rounded-xl bg-[#F2EFE9] p-1"
                  role="tablist"
                  aria-label="Choose single card or full story carousel"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shareMode === 'single'}
                    onClick={() => setShareMode('single')}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      shareMode === 'single'
                        ? 'bg-[#171614] text-white shadow-xs'
                        : 'text-[#6B665E] hover:text-[#171614]'
                    }`}
                  >
                    Single Card
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shareMode === 'carousel'}
                    onClick={() => setShareMode('carousel')}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      shareMode === 'carousel'
                        ? 'bg-[#171614] text-white shadow-xs'
                        : 'text-[#6B665E] hover:text-[#171614]'
                    }`}
                  >
                    8-Slide Carousel / PDF
                  </button>
                </div>

                {/* Print edition swatches style BOTH Single Card and all 8 Carousel Slides */}
                <div className="flex items-center gap-2" aria-label="Choose print edition theme">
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
                        className={`h-6 w-6 rounded-full border transition-transform ${
                          selected
                            ? 'scale-110 ring-2 ring-[#171614] ring-offset-2'
                            : 'border-[#CFCAC0] hover:scale-105'
                        }`}
                        style={{ backgroundColor: ed.swatch }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Row 2: Platform aspect-ratio selector */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div
                  className="inline-flex rounded-xl bg-[#F2EFE9] p-1"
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
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        socialFormat === fmt.id
                          ? 'bg-white text-[#171614] shadow-xs'
                          : 'text-[#6B665E] hover:text-[#171614]'
                      }`}
                    >
                      {fmt.shortLabel}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[11px] text-[#6B665E]">
                  {activeSpec.ratioLabel}
                </span>
              </div>

              {/* Live Preview Canvas */}
              <div className="mt-4 flex min-h-[420px] items-center justify-center rounded-xl bg-[#F4F1EA] p-4 sm:p-6">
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
                    activeLine={activeLine}
                  />
                ) : (
                  <StoryCarouselPreview
                    format={socialFormat}
                    edition={edition}
                    profile={profile}
                    stats={stats}
                    integrity={integrity}
                    insights={insights}
                    activeLine={activeLine}
                    hideCosts={hideCosts}
                    activeSlide={carouselSlide}
                    onSlideChange={setCarouselSlide}
                  />
                )}
              </div>

              {/* Export Actions */}
              {shareMode === 'single' ? (
                <div className="mt-5 space-y-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={handleDownloadPoster}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#171614] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#2F2D29] whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Download {activeSpec.shortLabel} PNG</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadFullPdf}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#1841C4] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#13349F] whitespace-nowrap"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Full 8-Slide Story PDF</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyCaption()}
                    className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#DCD7CE] bg-[#FAF9F6] px-4 py-2 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#EFECE5] whitespace-nowrap"
                  >
                    {copiedCaption ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#126E4D]" aria-hidden="true" />
                        <span>Caption Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy {activeSpec.label} Caption</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="mt-5 space-y-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={handleDownloadFullPdf}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#1841C4] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#13349F] whitespace-nowrap"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Download Full Story PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadCarouselZip}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#171614] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#2F2D29] whitespace-nowrap"
                    >
                      <FolderArchive className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Carousel PNG Pack (.zip)</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={handleDownloadCurrentSlidePng}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#DCD7CE] bg-[#FAF9F6] px-3.5 py-2 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#EFECE5] whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save Slide {carouselSlide + 1} PNG</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyCaption()}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#DCD7CE] bg-[#FAF9F6] px-3.5 py-2 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#EFECE5] whitespace-nowrap"
                    >
                      {copiedCaption ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#126E4D]" aria-hidden="true" />
                          <span>Caption Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy Carousel Caption</span>
                        </>
                      )}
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
        </div>
      </section>
    </div>
  );
}
