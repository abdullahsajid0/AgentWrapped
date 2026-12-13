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
  SCANNABLE_AGENTS,
} from '../logic/collectorScript';
import { PROJECT_META } from '../../../core/config/projectMeta';
import { Check, Copy, Trash2 } from 'lucide-react';

interface ImportStudioProps {
  sources: readonly ImportSource[];
  onAddParsedSource: (source: ImportSource, records: SessionRecord[]) => void;
  onToggleSource: (sourceId: string) => void;
  onRemoveSource: (sourceId: string) => void;
  onLoadDemoPreset: (preset: 'multi-agent' | 'antigravity-codex') => void;
  onClearAll: () => void;
  onViewOverview: () => void;
  onViewStory: () => void;
}

type ExtraInputMode = 'manual' | 'paste';

export function ImportStudio({
  sources,
  onAddParsedSource,
  onToggleSource,
  onRemoveSource,
  onLoadDemoPreset,
  onClearAll,
  onViewOverview,
  onViewStory,
}: ImportStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null
  );

  const [selectedAgents, setSelectedAgents] = useState<AgentId[]>(() =>
    SCANNABLE_AGENTS.map((a) => a.id)
  );
  const [useGithubMirror, setUseGithubMirror] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const [showExtraInput, setShowExtraInput] = useState(false);
  const [extraMode, setExtraMode] = useState<ExtraInputMode>('manual');
  const [pasteText, setPasteText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);

  const [manualAgent, setManualAgent] = useState<AgentId>('antigravity');
  const [manualModel, setManualModel] = useState('gemini-3.1-pro');
  const [manualProject, setManualProject] = useState('my-2026-project');
  const [manualDate, setManualDate] = useState('2026-12-01');
  const [manualInput, setManualInput] = useState('1200000');
  const [manualOutput, setManualOutput] = useState('210000');
  const [manualCached, setManualCached] = useState('780000');
  const [manualSessions, setManualSessions] = useState('12');
  const [manualError, setManualError] = useState<string | null>(null);

  const oneLineCommand = useMemo(() => {
    const base = useGithubMirror ? PROJECT_META.npxGithubCommand : PROJECT_META.npxPrimaryCommand;
    if (selectedAgents.length === 0 || selectedAgents.length >= SCANNABLE_AGENTS.length) {
      return base;
    }
    return `${base} --agents ${selectedAgents.join(',')}`;
  }, [selectedAgents, useGithubMirror]);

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
    const isFolderBatch = fileArray.length > 3;

    for (const file of fileArray) {
      try {
        const text = await file.text();
        if (!text.trim()) continue;
        const sourceId = isFolderBatch
          ? batchSourceId
          : `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const relativeName =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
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
        message: `Loaded ${importedRecords.toLocaleString('en-US')} local records from ${importedFiles} file${importedFiles === 1 ? '' : 's'}.`,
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
      window.setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      setFeedback({ kind: 'error', message: 'Select and copy the command shown above.' });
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
      message: `Added ${result.records.length} record${result.records.length === 1 ? '' : 's'} locally.`,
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
      setManualError('Enter a model name.');
      return;
    }
    if ([inputNum, outputNum, cachedNum, sessionsNum].some((n) => !Number.isFinite(n) || n < 0)) {
      setManualError('Enter valid non-negative numbers.');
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
      message: `Added ${AGENT_CATALOG[manualAgent].label} entry locally.`,
    });
  };

  return (
    <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
      <div>
        <p className="text-xs font-medium text-zinc-400">
          100% On-Device · Read-Only · No Account Needed
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Load your 2026 coding agent telemetry
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
          Run our one-line <span className="font-mono text-zinc-200">npx</span> scanner in your
          terminal or drop local log files directly into your browser.
        </p>
      </div>

      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`mt-6 flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
            feedback.kind === 'error'
              ? 'bg-red-950/60 text-red-200'
              : 'bg-emerald-950/60 text-emerald-200'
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

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left 8 Cols */}
        <div className="space-y-6 lg:col-span-8">
          {/* 01: One-Line Terminal Scan */}
          <div className="rounded-2xl bg-[#111114] p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-[#FF5526]">01 · Terminal Scanner</p>
                <h2 className="mt-1 font-display text-xl font-bold text-white">
                  Run in one line with npx
                </h2>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-[#18181B] p-1">
                <button
                  type="button"
                  onClick={() => setUseGithubMirror(false)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    !useGithubMirror ? 'bg-white text-[#09090B]' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  npx agentpass
                </button>
                <button
                  type="button"
                  onClick={() => setUseGithubMirror(true)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    useGithubMirror ? 'bg-white text-[#09090B]' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  GitHub Mirror
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {SCANNABLE_AGENTS.map((item) => {
                const active = selectedAgents.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSelectedAgent(item.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-zinc-200 text-[#09090B]'
                        : 'bg-[#18181B] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {item.shortName}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-[#09090B] px-4 py-3.5">
              <code className="overflow-x-auto whitespace-nowrap font-mono text-sm text-white">
                {oneLineCommand}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyCommand()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#FF5526] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#E04419] whitespace-nowrap shrink-0"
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

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
              <span>
                Or download standalone script:
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([buildLocalCollectorScript(selectedAgents, 'mac-linux')], {
                      type: 'text/plain;charset=utf-8',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'agentwrapped-2026-scan.sh';
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="ml-2 text-zinc-200 underline underline-offset-4 hover:text-white"
                >
                  macOS/Linux (.sh)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([buildLocalCollectorScript(selectedAgents, 'windows')], {
                      type: 'text/plain;charset=utf-8',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'agentwrapped-2026-scan.ps1';
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="ml-3 text-zinc-200 underline underline-offset-4 hover:text-white"
                >
                  Windows (.ps1)
                </button>
              </span>

              <button
                type="button"
                onClick={() => {
                  const promptText = `Run my 2026 AI Agents Wrapped locally using: ${oneLineCommand} (see ${PROJECT_META.skillBlobUrl}). Do not read or upload prompts or source code.`;
                  void navigator.clipboard?.writeText(promptText);
                  setFeedback({
                    kind: 'success',
                    message: 'Copied 1-line Agent Skill prompt for Claude Code, Codex, Antigravity, or Cursor.',
                  });
                }}
                className="font-medium text-zinc-200 underline underline-offset-4 hover:text-white"
              >
                Copy 1-Line Agent Prompt (SKILL.md)
              </button>
            </div>
          </div>

          {/* 02: Drop JSON or Folder */}
          <div className="rounded-2xl bg-[#111114] p-6 sm:p-7">
            <p className="font-mono text-xs text-[#3B82F6]">02 · Local Browser Drop</p>
            <h2 className="mt-1 font-display text-xl font-bold text-white">
              Drop files or pick an agent folder
            </h2>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`mt-4 rounded-xl p-8 text-center transition-colors ${
                isDragging ? 'bg-[#1D2436]' : 'bg-[#09090B]'
              }`}
            >
              <p className="font-display text-lg font-semibold text-white">
                Drag <span className="font-mono">my-2026-wrapped.json</span> or raw session logs here
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-xs text-zinc-400">
                Supports Antigravity, Claude Code, Codex CLI, Gemini CLI, Cursor, OpenCode, and CSV exports.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] rounded-lg bg-white px-5 py-2 text-xs font-semibold text-[#09090B] hover:bg-zinc-200 whitespace-nowrap"
                >
                  Select Files
                </button>
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="min-h-[40px] rounded-lg bg-[#18181B] px-5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-800 whitespace-nowrap"
                >
                  Select Agent Folder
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

            <div className="mt-5">
              <button
                type="button"
                onClick={() => setShowExtraInput((v) => !v)}
                aria-expanded={showExtraInput}
                className="text-xs font-medium text-zinc-400 underline underline-offset-4 hover:text-white"
              >
                {showExtraInput
                  ? 'Hide manual entry & paste'
                  : 'Enter totals manually or paste raw JSON/CSV'}
              </button>

              {showExtraInput && (
                <div className="mt-4 rounded-xl bg-[#09090B] p-5">
                  <div className="mb-4 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setExtraMode('manual')}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                        extraMode === 'manual' ? 'bg-white text-[#09090B]' : 'text-zinc-400'
                      }`}
                    >
                      Manual Entry
                    </button>
                    <button
                      type="button"
                      onClick={() => setExtraMode('paste')}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                        extraMode === 'paste' ? 'bg-white text-[#09090B]' : 'text-zinc-400'
                      }`}
                    >
                      Paste JSON / CSV
                    </button>
                  </div>

                  {extraMode === 'manual' ? (
                    <form onSubmit={handleManualSubmit} className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="block text-xs text-zinc-400">
                          Agent
                          <select
                            value={manualAgent}
                            onChange={(e) => setManualAgent(e.target.value as AgentId)}
                            className="mt-1 w-full rounded-lg bg-[#18181B] px-3 py-2 text-xs text-white"
                          >
                            {ALL_AGENT_IDS.map((id) => (
                              <option key={id} value={id}>
                                {AGENT_CATALOG[id].label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-xs text-zinc-400">
                          Model
                          <input
                            type="text"
                            value={manualModel}
                            onChange={(e) => setManualModel(e.target.value)}
                            className="mt-1 w-full rounded-lg bg-[#18181B] px-3 py-2 font-mono text-xs text-white"
                          />
                        </label>
                        <label className="block text-xs text-zinc-400">
                          Project
                          <input
                            type="text"
                            value={manualProject}
                            onChange={(e) => setManualProject(e.target.value)}
                            className="mt-1 w-full rounded-lg bg-[#18181B] px-3 py-2 font-mono text-xs text-white"
                          />
                        </label>
                        <label className="block text-xs text-zinc-400">
                          Date
                          <input
                            type="date"
                            value={manualDate}
                            onChange={(e) => setManualDate(e.target.value)}
                            className="mt-1 w-full rounded-lg bg-[#18181B] px-3 py-2 font-mono text-xs text-white"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <label className="block text-xs text-zinc-400">
                          Input
                          <input
                            type="number"
                            min={0}
                            value={manualInput}
                            onChange={(e) => setManualInput(e.target.value)}
                            className="mt-1 w-full rounded-lg bg-[#18181B] px-3 py-2 font-mono text-xs text-white"
                          />
                        </label>
                        <label className="block text-xs text-zinc-400">
                          Output
                          <input
                            type="number"
                            min={0}
                            value={manualOutput}
                            onChange={(e) => setManualOutput(e.target.value)}
                            className="mt-1 w-full rounded-lg bg-[#18181B] px-3 py-2 font-mono text-xs text-white"
                          />
                        </label>
                        <label className="block text-xs text-zinc-400">
                          Cached
                          <input
                            type="number"
                            min={0}
                            value={manualCached}
                            onChange={(e) => setManualCached(e.target.value)}
                            className="mt-1 w-full rounded-lg bg-[#18181B] px-3 py-2 font-mono text-xs text-white"
                          />
                        </label>
                        <label className="block text-xs text-zinc-400">
                          Sessions
                          <input
                            type="number"
                            min={1}
                            value={manualSessions}
                            onChange={(e) => setManualSessions(e.target.value)}
                            className="mt-1 w-full rounded-lg bg-[#18181B] px-3 py-2 font-mono text-xs text-white"
                          />
                        </label>
                      </div>
                      {manualError && <p className="text-xs text-red-400">{manualError}</p>}
                      <button
                        type="submit"
                        className="rounded-lg bg-[#FF5526] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E04419]"
                      >
                        Add Entry
                      </button>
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
                        placeholder="Paste JSON, JSONL, or CSV agent activity..."
                        className="w-full rounded-lg bg-[#18181B] p-3 font-mono text-xs text-white placeholder:text-zinc-500"
                      />
                      {pasteError && <p className="text-xs text-red-400">{pasteError}</p>}
                      <button
                        type="submit"
                        className="rounded-lg bg-[#FF5526] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E04419]"
                      >
                        Add Pasted Data
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 4 Cols: Active Local Dataset */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-2xl bg-[#111114] p-6">
            <p className="font-mono text-xs text-[#10B981]">03 · Ready Locally</p>
            <p className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
              {activeRecordsCount.toLocaleString('en-US')}{' '}
              <span className="text-sm font-normal text-zinc-400">records</span>
            </p>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={onViewStory}
                disabled={activeRecordsCount === 0}
                className="min-h-[44px] w-full rounded-xl bg-[#FF5526] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#E04419] disabled:opacity-40"
              >
                Play 8-Slide Wrapped
              </button>
              <button
                type="button"
                onClick={onViewOverview}
                className="min-h-[42px] w-full rounded-xl bg-[#18181B] px-4 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
              >
                View Graphic Overview
              </button>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Loaded Sources</span>
                <span className="font-mono tabular-nums">{sources.length}</span>
              </div>

              {sources.length === 0 ? (
                <p className="mt-3 rounded-xl bg-[#09090B] p-4 text-center text-xs text-zinc-500">
                  No local datasets loaded yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {sources.map((src) => (
                    <li
                      key={src.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[#09090B] px-3 py-2.5"
                    >
                      <label className="flex min-w-0 cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={src.enabled}
                          onChange={() => onToggleSource(src.id)}
                          className="h-3.5 w-3.5 accent-[#FF5526]"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-medium text-white">
                            {src.name}
                          </span>
                          <span className="block font-mono text-[11px] text-zinc-500 tabular-nums">
                            {src.recordCount.toLocaleString('en-US')} records
                          </span>
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => onRemoveSource(src.id)}
                        aria-label={`Remove ${src.name}`}
                        className="rounded p-1 text-zinc-500 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-6 space-y-2 pt-2">
              <p className="text-xs text-zinc-500">Sample Datasets</p>
              <button
                type="button"
                onClick={() => {
                  onLoadDemoPreset('multi-agent');
                  setFeedback({ kind: 'success', message: 'Loaded 5-agent sample preview.' });
                }}
                className="w-full rounded-lg bg-[#18181B] px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Load 5-Agent Sample
              </button>
              <button
                type="button"
                onClick={() => {
                  onLoadDemoPreset('antigravity-codex');
                  setFeedback({ kind: 'success', message: 'Loaded Antigravity & Codex sample.' });
                }}
                className="w-full rounded-lg bg-[#18181B] px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Load Antigravity &amp; Codex Sample
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setFeedback({ kind: 'success', message: 'Cleared all local data.' });
                }}
                className="w-full rounded-lg px-3 py-2 text-center text-xs font-medium text-zinc-400 hover:text-red-400"
              >
                Clear All Data
              </button>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
