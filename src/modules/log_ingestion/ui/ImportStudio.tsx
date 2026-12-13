import { useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  AGENT_CATALOG,
  ALL_AGENT_IDS,
  type AgentId,
  type ImportSource,
  type SessionRecord,
} from '../../../core/models/domain';
import { parseAgentLogText } from '../logic/parsers';
import {
  buildLocalCollectorScript,
  buildOneLineScanCommand,
  SCANNABLE_AGENTS,
} from '../logic/collectorScript';
import { PROJECT_META } from '../../../core/config/projectMeta';
import {
  Upload,
  FolderOpen,
  Copy,
  Check,
  Download,
  Trash2,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Sparkles,
  BookOpen,
} from 'lucide-react';

interface ImportStudioProps {
  sources: readonly ImportSource[];
  onAddParsedSource: (source: ImportSource, records: SessionRecord[]) => void;
  onToggleSource: (sourceId: string) => void;
  onRemoveSource: (sourceId: string) => void;
  onLoadDemoPreset: (preset: 'multi-agent' | 'antigravity-codex') => void;
  onClearAll: () => void;
  onViewPassport: () => void;
  onViewWrapped: () => void;
}

type ExtraInputMode = 'manual' | 'paste';

export function ImportStudio({
  sources,
  onAddParsedSource,
  onToggleSource,
  onRemoveSource,
  onLoadDemoPreset,
  onClearAll,
  onViewPassport,
  onViewWrapped,
}: ImportStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null
  );

  // Step 1: Pick the agents you used in 2026 (defaults to all so the 1-line npx command stays ultra-clean)
  const [selectedAgents, setSelectedAgents] = useState<AgentId[]>(() =>
    SCANNABLE_AGENTS.map((a) => a.id)
  );
  const [copiedCmd, setCopiedCmd] = useState(false);

  // Optional collapsed disclosure for manual entry / paste
  const [showExtraInput, setShowExtraInput] = useState(false);
  const [extraMode, setExtraMode] = useState<ExtraInputMode>('manual');

  // Paste state
  const [pasteText, setPasteText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);

  // Quick manual entry state
  const [manualAgent, setManualAgent] = useState<AgentId>('antigravity');
  const [manualModel, setManualModel] = useState('gemini-3.1-pro');
  const [manualProject, setManualProject] = useState('my-2026-project');
  const [manualDate, setManualDate] = useState('2026-12-01');
  const [manualInput, setManualInput] = useState('1200000');
  const [manualOutput, setManualOutput] = useState('210000');
  const [manualCached, setManualCached] = useState('780000');
  const [manualSessions, setManualSessions] = useState('12');
  const [manualError, setManualError] = useState<string | null>(null);

  const oneLineCommand = useMemo(
    () => buildOneLineScanCommand(selectedAgents),
    [selectedAgents]
  );

  const activeRecordsCount = useMemo(
    () => sources.filter((s) => s.enabled).reduce((acc, s) => acc + s.recordCount, 0),
    [sources]
  );

  const toggleSelectedAgent = (agent: AgentId) => {
    setSelectedAgents((prev) => {
      if (prev.includes(agent)) {
        if (prev.length === 1) return prev;
        return prev.filter((a) => a !== agent);
      }
      return [...prev, agent];
    });
  };

  const ingestFileList = async (files: FileList | File[]) => {
    const fileArray = Array.from(files).filter((f) => {
      const lower = f.name.toLowerCase();
      return (
        lower.endsWith('.json') ||
        lower.endsWith('.jsonl') ||
        lower.endsWith('.csv') ||
        lower.endsWith('.log') ||
        lower.endsWith('.txt')
      );
    });

    if (fileArray.length === 0) {
      setFeedback({
        kind: 'error',
        message: 'No readable log files (.json, .jsonl, or .csv) were found in that selection.',
      });
      return;
    }

    let importedRecords = 0;
    let importedFiles = 0;
    let firstError: string | null = null;
    const mergedRecords: SessionRecord[] = [];
    const batchSourceId = `local-${Date.now()}`;

    // When importing a folder with many files, group them cleanly into one source entry
    const isFolderBatch = fileArray.length > 3;

    for (const file of fileArray) {
      try {
        const text = await file.text();
        if (!text.trim()) continue;
        const sourceId = isFolderBatch
          ? batchSourceId
          : `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const relativeName = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        const result = parseAgentLogText(text, sourceId, relativeName);
        if (result.ok) {
          if (isFolderBatch) {
            mergedRecords.push(...result.records);
          } else {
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
          }
          importedRecords += result.records.length;
          importedFiles += 1;
        } else if (!firstError) {
          firstError = `${file.name}: ${result.error ?? 'Could not parse file'}`;
        }
      } catch {
        if (!firstError) firstError = `${file.name}: Failed to read local file`;
      }
    }

    if (isFolderBatch && mergedRecords.length > 0) {
      const firstPath =
        (fileArray[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
      const folderName = firstPath.includes('/') ? firstPath.split('/')[0] : 'Local Folder Scan';
      onAddParsedSource(
        {
          id: batchSourceId,
          name: `${folderName} (${importedFiles} files)`,
          format: 'Local Folder Scan',
          importedAt: new Date().toISOString(),
          recordCount: mergedRecords.length,
          enabled: true,
          kind: 'file',
        },
        mergedRecords
      );
    }

    if (importedFiles > 0) {
      setFeedback({
        kind: 'success',
        message: `Added ${importedRecords.toLocaleString('en-US')} activity records from ${importedFiles} local file${importedFiles === 1 ? '' : 's'}. Your 2026 Wrapped is ready!`,
      });
    } else if (firstError) {
      setFeedback({ kind: 'error', message: firstError });
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void ingestFileList(e.dataTransfer.files);
    }
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(oneLineCommand);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2200);
    } catch {
      setFeedback({ kind: 'error', message: 'Could not copy automatically. Select and copy the command above.' });
    }
  };

  const handlePasteSubmit = (e: FormEvent) => {
    e.preventDefault();
    setPasteError(null);
    const sourceId = `paste-${Date.now()}`;
    const result = parseAgentLogText(pasteText, sourceId, 'pasted-activity.json');
    if (!result.ok) {
      setPasteError(result.error ?? 'Could not recognize that data format.');
      return;
    }
    onAddParsedSource(
      {
        id: sourceId,
        name: 'Pasted Activity Data',
        format: result.formatLabel,
        importedAt: new Date().toISOString(),
        recordCount: result.records.length,
        enabled: true,
        kind: 'paste',
      },
      result.records
    );
    setPasteText('');
    setFeedback({
      kind: 'success',
      message: `Added ${result.records.length} record${result.records.length === 1 ? '' : 's'} to your 2026 Wrapped.`,
    });
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    setManualError(null);
    const inputNum = Number(manualInput);
    const outputNum = Number(manualOutput);
    const cachedNum = Number(manualCached);
    const sessionsNum = Number(manualSessions);

    if (!manualModel.trim()) {
      setManualError('Please enter a model name.');
      return;
    }
    if ([inputNum, outputNum, cachedNum, sessionsNum].some((n) => !Number.isFinite(n) || n < 0)) {
      setManualError('Please enter valid non-negative numbers.');
      return;
    }
    if (inputNum + outputNum === 0) {
      setManualError('Enter at least some input or output tokens.');
      return;
    }

    const sourceId = `manual-${Date.now()}`;
    const record: SessionRecord = {
      id: `${sourceId}-0`,
      sourceId,
      agent: manualAgent,
      model: manualModel.trim(),
      timestamp: `${manualDate}T18:00:00.000Z`,
      inputTokens: Math.round(inputNum),
      outputTokens: Math.round(outputNum),
      cachedTokens: Math.min(Math.round(cachedNum), Math.round(inputNum)),
      reasoningTokens: 0,
      sessions: Math.max(1, Math.round(sessionsNum)),
      toolCalls: Math.max(1, Math.round(sessionsNum) * 4),
      project: manualProject.trim() || 'workspace',
    };

    onAddParsedSource(
      {
        id: sourceId,
        name: `${AGENT_CATALOG[manualAgent].label} (${manualDate})`,
        format: 'Manual Entry',
        importedAt: new Date().toISOString(),
        recordCount: 1,
        enabled: true,
        kind: 'manual',
      },
      [record]
    );
    setFeedback({
      kind: 'success',
      message: `Added ${AGENT_CATALOG[manualAgent].label} entry to your 2026 Wrapped.`,
    });
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Calm, Plain-English Header */}
      <div className="border-b border-stone-200 pb-6">
        <p className="text-xs font-medium text-stone-500">
          100% On Your Device · Private by Design · No Account Needed
        </p>
        <h1 className="mt-1.5 font-serif text-3xl font-medium text-[#181715] sm:text-4xl">
          Create Your 2026 Agent Wrapped in 3 Simple Steps
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-stone-600">
          Pick the coding agents you used this year, drop a folder or run our 1-click local scan,
          and instantly unlock your interactive Wrapped story and Developer Passport.
        </p>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`mt-5 flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            feedback.kind === 'error'
              ? 'border-red-300 bg-red-50 text-red-900'
              : 'border-emerald-300 bg-emerald-50 text-emerald-950'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left 8 Cols: Steps 1 & 2 */}
        <div className="space-y-6 lg:col-span-8">
          {/* STEP 1: Pick Your Agents */}
          <div className="rounded-xl border border-stone-200 bg-white p-6">
            <p className="font-mono text-[11px] font-semibold tracking-wider text-[#1B365D]">
              STEP 01
            </p>
            <h2 className="mt-1 font-serif text-xl font-medium text-[#181715]">
              Which AI coding agents did you use in 2026?
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Tap the tools you built with this year. We&apos;ll tailor your scanner automatically.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {SCANNABLE_AGENTS.map((item) => {
                const active = selectedAgents.includes(item.id);
                const meta = AGENT_CATALOG[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSelectedAgent(item.id)}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#1B365D] bg-[#F5F7FA] text-[#181715]'
                        : 'border-stone-200 bg-[#FBF9F4] text-stone-600 hover:border-stone-400'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: meta.accentHex, opacity: active ? 1 : 0.35 }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 2: Add Your 2026 Activity */}
          <div className="rounded-xl border border-stone-200 bg-white p-6">
            <p className="font-mono text-[11px] font-semibold tracking-wider text-[#1B365D]">
              STEP 02
            </p>
            <h2 className="mt-1 font-serif text-xl font-medium text-[#181715]">
              Add your local activity
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Everything is processed privately inside your browser — zero prompts or code ever leave your computer.
            </p>

            {/* Primary Option A: Drop Files or Pick a Folder directly */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`mt-4 rounded-xl border-2 border-dashed p-7 text-center transition-colors ${
                isDragging
                  ? 'border-[#1B365D] bg-[#F1F5FA]'
                  : 'border-stone-300 bg-[#FBF9F4] hover:border-stone-400'
              }`}
            >
              <Upload className="mx-auto h-7 w-7 text-[#1B365D]" aria-hidden="true" />
              <p className="mt-3 font-serif text-lg font-medium text-[#181715]">
                Drop your files here, or pick a folder
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-stone-500">
                Works automatically with <code className="font-mono">my-2026-wrapped.json</code> or
                raw session folders from Antigravity, Claude, Codex, Gemini, Cursor, and OpenCode.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#1B365D] px-4 py-2 text-xs font-semibold text-[#F7F4EE] hover:bg-[#122644] whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Select Files</span>
                </button>

                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-[#181715] hover:border-stone-500 whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-stone-600" aria-hidden="true" />
                  <span>Select Agent Folder</span>
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".json,.jsonl,.csv,.log,.txt"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void ingestFileList(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
              <input
                ref={folderInputRef}
                type="file"
                multiple
                webkitdirectory=""
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void ingestFileList(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
            </div>

            {/* Primary Option B: 1-Line npx CLI + 1-Prompt Agent Skill */}
            <div className="mt-5 space-y-3.5">
              <div className="rounded-lg border border-stone-200 bg-[#F7F4EE]/80 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#181715]">
                      Fastest in Terminal: Run 1 line with <code className="font-mono">npx</code>
                    </h3>
                    <p className="mt-0.5 text-xs text-stone-600">
                      Works identically on macOS, Linux, and Windows (Node 20+). Reads your{' '}
                      {selectedAgents.length} selected agent{selectedAgents.length === 1 ? '' : 's'}{' '}
                      strictly read-only (JSONL + SQLite) and saves{' '}
                      <code className="font-mono text-[#181715]">my-2026-wrapped.json</code> on your
                      Desktop.
                    </p>
                  </div>
                </div>

                {/* Visible 1-line npx command bar */}
                <div className="mt-3 flex items-center justify-between gap-2 rounded-md border border-stone-800 bg-[#181715] px-3.5 py-2.5 text-xs text-[#F7F4EE]">
                  <code className="overflow-x-auto whitespace-nowrap font-mono text-[12px] text-[#F7F4EE]">
                    {oneLineCommand}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyCommand}
                    className="inline-flex min-h-[30px] items-center gap-1.5 rounded bg-[#F7F4EE] px-3 py-1 text-xs font-semibold text-[#181715] hover:bg-stone-200 whitespace-nowrap shrink-0"
                  >
                    {copiedCmd ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#14532D]" aria-hidden="true" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                  <span>Prefer an offline shell script without npx?</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob(
                          [buildLocalCollectorScript(selectedAgents, 'mac-linux')],
                          { type: 'text/plain;charset=utf-8' }
                        );
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'agentwrapped-2026-scan.sh';
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:border-stone-500"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      <span>macOS/Linux (.sh)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob(
                          [buildLocalCollectorScript(selectedAgents, 'windows')],
                          { type: 'text/plain;charset=utf-8' }
                        );
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'agentwrapped-2026-scan.ps1';
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:border-stone-500"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      <span>Windows (.ps1)</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[#1B365D]/25 bg-[#F5F7FA] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#181715]">
                      Or paste 1 prompt into your AI coding agent
                    </h3>
                    <p className="mt-0.5 text-xs text-stone-600">
                      Uses{' '}
                      <a
                        href={PROJECT_META.skillBlobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[#1B365D] underline underline-offset-2 hover:text-[#122644]"
                      >
                        SKILL.md
                      </a>{' '}
                      from{' '}
                      <a
                        href={PROJECT_META.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[#1B365D] underline underline-offset-2 hover:text-[#122644]"
                      >
                        {PROJECT_META.githubSlug}
                      </a>{' '}
                      so Claude Code, Codex, Antigravity, or Cursor runs the 1-line{' '}
                      <code className="font-mono">npx</code> scan locally.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const promptText = `Run my 2026 AI Agents Wrapped locally using: ${oneLineCommand} (see ${PROJECT_META.skillBlobUrl}). Do not read or upload prompts or source code.`;
                      void navigator.clipboard?.writeText(promptText);
                      setFeedback({
                        kind: 'success',
                        message:
                          'Copied 1-line Agent Skill prompt! Paste it into Claude Code, Codex, Antigravity, or Cursor.',
                      });
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#1B365D] px-4 py-2 text-xs font-semibold text-[#F7F4EE] hover:bg-[#122644] whitespace-nowrap shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Agent Prompt</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Quiet Optional Disclosure: Manual Entry or Paste */}
            <div className="mt-4 border-t border-stone-200 pt-4">
              <button
                type="button"
                onClick={() => setShowExtraInput((v) => !v)}
                aria-expanded={showExtraInput}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-[#181715]"
              >
                {showExtraInput ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Prefer to enter totals manually or paste JSON/CSV?</span>
              </button>

              {showExtraInput && (
                <div className="mt-4 rounded-lg border border-stone-200 bg-[#FBF9F4] p-4">
                  <div className="mb-4 flex items-center gap-2 border-b border-stone-200 pb-3">
                    <button
                      type="button"
                      onClick={() => setExtraMode('manual')}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                        extraMode === 'manual'
                          ? 'bg-[#181715] text-[#F7F4EE]'
                          : 'text-stone-600 hover:text-[#181715]'
                      }`}
                    >
                      Quick Manual Entry
                    </button>
                    <button
                      type="button"
                      onClick={() => setExtraMode('paste')}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                        extraMode === 'paste'
                          ? 'bg-[#181715] text-[#F7F4EE]'
                          : 'text-stone-600 hover:text-[#181715]'
                      }`}
                    >
                      Paste JSON / CSV
                    </button>
                  </div>

                  {extraMode === 'manual' ? (
                    <form onSubmit={handleManualSubmit} className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="m-agent" className="block text-[11px] font-medium text-stone-600">
                            Agent
                          </label>
                          <select
                            id="m-agent"
                            value={manualAgent}
                            onChange={(e) => setManualAgent(e.target.value as AgentId)}
                            className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-[#181715]"
                          >
                            {ALL_AGENT_IDS.map((id) => (
                              <option key={id} value={id}>
                                {AGENT_CATALOG[id].label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="m-model" className="block text-[11px] font-medium text-stone-600">
                            Model
                          </label>
                          <input
                            id="m-model"
                            type="text"
                            value={manualModel}
                            onChange={(e) => setManualModel(e.target.value)}
                            className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#181715]"
                          />
                        </div>
                        <div>
                          <label htmlFor="m-project" className="block text-[11px] font-medium text-stone-600">
                            Project Name
                          </label>
                          <input
                            id="m-project"
                            type="text"
                            value={manualProject}
                            onChange={(e) => setManualProject(e.target.value)}
                            className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#181715]"
                          />
                        </div>
                        <div>
                          <label htmlFor="m-date" className="block text-[11px] font-medium text-stone-600">
                            Date
                          </label>
                          <input
                            id="m-date"
                            type="date"
                            value={manualDate}
                            onChange={(e) => setManualDate(e.target.value)}
                            className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#181715]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div>
                          <label htmlFor="m-input" className="block text-[11px] font-medium text-stone-600">
                            Input Tokens
                          </label>
                          <input
                            id="m-input"
                            type="number"
                            min={0}
                            value={manualInput}
                            onChange={(e) => setManualInput(e.target.value)}
                            className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#181715]"
                          />
                        </div>
                        <div>
                          <label htmlFor="m-output" className="block text-[11px] font-medium text-stone-600">
                            Output Tokens
                          </label>
                          <input
                            id="m-output"
                            type="number"
                            min={0}
                            value={manualOutput}
                            onChange={(e) => setManualOutput(e.target.value)}
                            className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#181715]"
                          />
                        </div>
                        <div>
                          <label htmlFor="m-cached" className="block text-[11px] font-medium text-stone-600">
                            Cached Tokens
                          </label>
                          <input
                            id="m-cached"
                            type="number"
                            min={0}
                            value={manualCached}
                            onChange={(e) => setManualCached(e.target.value)}
                            className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#181715]"
                          />
                        </div>
                        <div>
                          <label htmlFor="m-sessions" className="block text-[11px] font-medium text-stone-600">
                            Sessions
                          </label>
                          <input
                            id="m-sessions"
                            type="number"
                            min={1}
                            value={manualSessions}
                            onChange={(e) => setManualSessions(e.target.value)}
                            className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#181715]"
                          />
                        </div>
                      </div>

                      {manualError && (
                        <p role="alert" className="text-xs font-medium text-red-700">
                          {manualError}
                        </p>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          className="rounded-md bg-[#1B365D] px-4 py-2 text-xs font-semibold text-[#F7F4EE] hover:bg-[#122644]"
                        >
                          Add Entry
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handlePasteSubmit} className="space-y-3">
                      <textarea
                        rows={5}
                        value={pasteText}
                        onChange={(e) => {
                          setPasteText(e.target.value);
                          if (pasteError) setPasteError(null);
                        }}
                        placeholder="Paste any JSON, JSONL, or CSV agent activity export here..."
                        className="w-full rounded-md border border-stone-300 bg-white p-3 font-mono text-xs text-[#181715] focus:border-[#1B365D] focus:outline-none"
                      />
                      {pasteError && (
                        <p role="alert" className="text-xs font-medium text-red-700">
                          {pasteError}
                        </p>
                      )}
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          className="rounded-md bg-[#1B365D] px-4 py-2 text-xs font-semibold text-[#F7F4EE] hover:bg-[#122644]"
                        >
                          Add Pasted Data
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 4 Cols: Step 3 — Ready & Open Wrapped */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-xl border border-stone-200 bg-white p-6">
            <p className="font-mono text-[11px] font-semibold tracking-wider text-[#1B365D]">
              STEP 03
            </p>
            <h2 className="mt-1 font-serif text-xl font-medium text-[#181715]">
              Open Your 2026 Wrapped
            </h2>

            <div className="mt-4 rounded-lg border border-stone-200 bg-[#FBF9F4] p-4">
              <p className="text-xs text-stone-500">Ready on this device</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#181715] tabular-nums">
                {activeRecordsCount.toLocaleString('en-US')}{' '}
                <span className="font-sans text-sm font-normal text-stone-500">
                  activity records
                </span>
              </p>

              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  onClick={onViewWrapped}
                  disabled={activeRecordsCount === 0}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md bg-[#1B365D] px-4 py-2 text-sm font-semibold text-[#F7F4EE] hover:bg-[#122644] disabled:opacity-40"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Launch 2026 Wrapped</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onViewPassport}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-[#181715] hover:border-stone-500"
                >
                  <BookOpen className="h-3.5 w-3.5 text-stone-600" aria-hidden="true" />
                  <span>Open Passport Booklet</span>
                </button>
              </div>
            </div>

            {/* Loaded Sources */}
            <div className="mt-5">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span className="font-medium text-stone-700">Included Data</span>
                <span className="font-mono tabular-nums">{sources.length}</span>
              </div>

              {sources.length === 0 ? (
                <p className="mt-3 rounded-lg border border-dashed border-stone-200 p-4 text-center text-xs text-stone-500">
                  No data added yet. Drop your files in Step 2 or try a sample below.
                </p>
              ) : (
                <ul className="mt-2.5 divide-y divide-stone-100">
                  {sources.map((src) => (
                    <li key={src.id} className="flex items-center justify-between gap-2 py-2.5">
                      <label className="flex min-w-0 cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={src.enabled}
                          onChange={() => onToggleSource(src.id)}
                          className="mt-0.5 h-3.5 w-3.5 accent-[#1B365D]"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-medium text-[#181715]">
                            {src.name}
                          </span>
                          <span className="block font-mono text-[11px] text-stone-500 tabular-nums">
                            {src.recordCount.toLocaleString('en-US')} records
                          </span>
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => onRemoveSource(src.id)}
                        aria-label={`Remove ${src.name}`}
                        className="rounded p-1.5 text-stone-400 hover:bg-stone-100 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Quiet Sample Switcher */}
            <div className="mt-5 space-y-2 border-t border-stone-200 pt-4">
              <p className="text-[11px] font-medium text-stone-500">Just want to preview?</p>
              <button
                type="button"
                onClick={() => {
                  onLoadDemoPreset('multi-agent');
                  setFeedback({
                    kind: 'success',
                    message: 'Loaded 2026 five-agent sample preview.',
                  });
                }}
                className="w-full rounded-md border border-stone-300 bg-[#FBF9F4] px-3 py-2 text-left text-xs font-medium text-[#181715] hover:border-stone-500"
              >
                Try 5-Agent Builder Sample
              </button>
              <button
                type="button"
                onClick={() => {
                  onLoadDemoPreset('antigravity-codex');
                  setFeedback({
                    kind: 'success',
                    message: 'Loaded Antigravity & Codex duo sample preview.',
                  });
                }}
                className="w-full rounded-md border border-stone-300 bg-[#FBF9F4] px-3 py-2 text-left text-xs font-medium text-[#181715] hover:border-stone-500"
              >
                Try Antigravity &amp; Codex Sample
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setFeedback({ kind: 'success', message: 'Cleared all local data.' });
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-stone-200 px-3 py-2 text-xs font-medium text-stone-600 hover:border-red-300 hover:text-red-700"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start Fresh (Clear Data)</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
