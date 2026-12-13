import { useMemo, useRef, useState } from 'react';
import {
  AGENT_CATALOG,
  type AgentId,
  type AggregatedStats,
  type ImportSource,
  type SessionRecord,
} from '../../../core/models/domain';
import { parseAgentLogText } from '../logic/parsers';
import {
  buildLocalCollectorScript,
  SCANNABLE_AGENTS,
} from '../logic/collectorScript';
import { PROJECT_META } from '../../../core/config/projectMeta';
import { buildTailoredCliCommand } from '../../social_share';
import { SessionLedgerView } from '../../session_ledger';
import { cleanModelDisplayName } from '../../../core/telemetry';
import { formatCompactTokens, formatPercent } from '../../../core/utils/formatters';
import {
  VelocityHorizonRibbon,
  WRAPPED_AGENT_PALETTE,
} from '../../../core/ui/GenerativeSignature';
import { AgentIcon } from '../../../core/ui/AgentIcons';
import { ArrowLeft, Check, Copy, Play, Trash2 } from 'lucide-react';

interface ImportStudioProps {
  sources: readonly ImportSource[];
  records: readonly SessionRecord[];
  stats: AggregatedStats;
  hideCosts: boolean;
  onToggleHideCosts: () => void;
  onAddParsedSource: (source: ImportSource, records: SessionRecord[]) => void;
  onToggleSource: (sourceId: string) => void;
  onRemoveSource: (sourceId: string) => void;
  onLoadDemoPreset: (preset: 'multi-agent' | 'antigravity-codex') => void;
  onClearAll: () => void;
  onViewOverview: () => void;
  onViewStory: () => void;
}

export function ImportStudio({
  sources,
  records,
  stats,
  hideCosts,
  onToggleHideCosts,
  onAddParsedSource,
  onToggleSource,
  onRemoveSource,
  onLoadDemoPreset,
  onClearAll,
  onViewOverview,
  onViewStory,
}: ImportStudioProps) {
  const [selectedAgents, setSelectedAgents] = useState<AgentId[]>(() =>
    SCANNABLE_AGENTS.map((a) => a.id)
  );
  const [cmdSource, setCmdSource] = useState<'npx' | 'github'>('npx');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [rawPaste, setRawPaste] = useState('');

  const [manualAgent, setManualAgent] = useState<AgentId>('claude-code');
  const [manualModel, setManualModel] = useState('claude-opus-4.6');
  const [manualInputM, setManualInputM] = useState('12.5');
  const [manualOutputM, setManualOutputM] = useState('2.8');
  const [manualCachedM, setManualCachedM] = useState('8.2');
  const [manualSessions, setManualSessions] = useState('42');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const cliCommand = useMemo(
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

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const downloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const ingestFileList = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;
    let totalImported = 0;
    let failedCount = 0;

    for (const file of arr) {
      if (file.size > 40 * 1024 * 1024) continue;
      if (!/\.(json|jsonl|csv|log|txt)$/i.test(file.name)) continue;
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
          totalImported += result.records.length;
        } else {
          failedCount += 1;
        }
      } catch {
        failedCount += 1;
      }
    }

    if (totalImported > 0) {
      setStatusMessage({
        kind: 'success',
        text: `Imported ${totalImported.toLocaleString('en-US')} local records into your 2026 Wrapped.`,
      });
    } else if (failedCount > 0) {
      setStatusMessage({
        kind: 'error',
        text: 'No valid JSON, JSONL, or CSV telemetry found in those files.',
      });
    }
  };

  const handlePasteSubmit = () => {
    if (!rawPaste.trim()) {
      setStatusMessage({ kind: 'error', text: 'Paste JSON, JSONL, or CSV telemetry first.' });
      return;
    }
    const sourceId = `paste-${Date.now()}`;
    const result = parseAgentLogText(rawPaste, sourceId);
    if (result.records.length > 0) {
      onAddParsedSource(
        {
          id: sourceId,
          name: `Pasted ${result.formatLabel}`,
          format: result.formatLabel,
          importedAt: new Date().toISOString(),
          recordCount: result.records.length,
          enabled: true,
          kind: 'paste',
        },
        result.records
      );
      setRawPaste('');
      setStatusMessage({
        kind: 'success',
        text: `Parsed ${result.records.length.toLocaleString('en-US')} records locally.`,
      });
    } else {
      setStatusMessage({
        kind: 'error',
        text: result.error || 'Could not parse the pasted telemetry.',
      });
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const inTok = Math.max(0, Math.round((parseFloat(manualInputM) || 0) * 1_000_000));
    const outTok = Math.max(0, Math.round((parseFloat(manualOutputM) || 0) * 1_000_000));
    const cacheTok = Math.max(0, Math.round((parseFloat(manualCachedM) || 0) * 1_000_000));
    const sess = Math.max(1, Math.round(parseFloat(manualSessions) || 1));

    if (inTok + outTok <= 0) {
      setStatusMessage({ kind: 'error', text: 'Enter at least one positive token figure.' });
      return;
    }
    const sourceId = `manual-${Date.now()}`;
    const record: SessionRecord = {
      id: `${sourceId}-1`,
      sourceId,
      agent: manualAgent,
      model: manualModel.trim() || 'custom-model',
      timestamp: '2026-12-01T18:00:00.000Z',
      inputTokens: inTok,
      outputTokens: outTok,
      cachedTokens: Math.min(inTok, cacheTok),
      reasoningTokens: 0,
      sessions: sess,
      toolCalls: sess * 8,
      project: 'Project A',
    };
    onAddParsedSource(
      {
        id: sourceId,
        name: `Manual ${AGENT_CATALOG[manualAgent].label}`,
        format: 'Manual Entry',
        importedAt: new Date().toISOString(),
        recordCount: 1,
        enabled: true,
        kind: 'manual',
      },
      [record]
    );
    setStatusMessage({
      kind: 'success',
      text: `Added manual ${AGENT_CATALOG[manualAgent].label} summary locally.`,
    });
  };

  const totalLoadedRecords = sources
    .filter((s) => s.enabled)
    .reduce((acc, s) => acc + s.recordCount, 0);

  return (
    <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#6B665E]">
            Advanced View · 100% On-Device · Detailed Charts &amp; Raw Logs
          </p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#171614] sm:text-4xl">
            Detailed Activity &amp; Log Manager
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
            Inspect monthly velocity, per-IDE splits, top models, 5-hour billing blocks, or import
            multiple agent folders and JSON files.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onViewOverview}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1841C4] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#13349F]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Wrapped</span>
          </button>
          <button
            type="button"
            onClick={onViewStory}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DCD7CE] bg-white px-4 py-2 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#EFECE5]"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Play 8-Slide Story</span>
          </button>
        </div>
      </div>

      {/* Detailed 3-column analytics overview (only shown inside Advanced View) */}
      <div className="mt-7 grid grid-cols-1 gap-6 rounded-2xl border border-[#E2DDD4] bg-white p-6 md:grid-cols-3 md:gap-8">
        <div>
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-[#171614]">Monthly Rhythm</h2>
            <span className="font-mono text-xs text-[#6B665E]">
              Peak {stats.busiestMonth?.label ?? '—'}
            </span>
          </div>
          <div className="mt-4">
            <VelocityHorizonRibbon monthly={stats.monthly} accentHex="#1841C4" />
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-[#171614]">IDE &amp; Agent Breakdown</h2>
            <span className="font-mono text-xs text-[#6B665E]">{stats.agents.length} agents</span>
          </div>
          <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-[#EFECE5]">
            {stats.agents.map((ag) => (
              <div
                key={ag.agent}
                style={{
                  width: `${Math.max(ag.sharePct, 2)}%`,
                  backgroundColor: WRAPPED_AGENT_PALETTE[ag.agent] ?? '#171614',
                }}
                title={`${ag.label}: ${formatPercent(ag.sharePct)}`}
              />
            ))}
          </div>
          <ul className="mt-3.5 space-y-2 text-xs">
            {stats.agents.slice(0, 4).map((ag) => (
              <li key={ag.agent} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium text-[#171614]">
                  <AgentIcon agent={ag.agent} className="h-3.5 w-3.5 text-[#57534E]" />
                  {ag.label}
                </span>
                <span className="font-mono text-[#57534E] tabular-nums">
                  {formatPercent(ag.sharePct)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-[#171614]">Top Models</h2>
          <ol className="mt-4 space-y-2.5 text-xs">
            {stats.models.slice(0, 4).map((m, idx) => (
              <li key={m.model} className="flex items-baseline justify-between gap-2">
                <span className="truncate font-medium text-[#171614]">
                  <span className="mr-2 font-mono text-[11px] text-[#6B665E]">0{idx + 1}</span>
                  {cleanModelDisplayName(m.model)}
                </span>
                <span className="font-mono text-[#57534E] tabular-nums">
                  {formatCompactTokens(m.totalTokens)}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
            statusMessage.kind === 'success'
              ? 'border-[#BCE3CE] bg-[#EFFAF3] text-[#124734]'
              : 'border-[#F3C5BE] bg-[#FEF2F0] text-[#B32D17]'
          }`}
        >
          <span>{statusMessage.text}</span>
          {statusMessage.kind === 'success' && (
            <button
              type="button"
              onClick={onViewOverview}
              className="rounded-lg bg-[#124734] px-3 py-1.5 font-semibold text-white hover:bg-[#0D3527]"
            >
              Open Your Wrapped →
            </button>
          )}
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Local Browser Drop Zone */}
          <div className="rounded-2xl border border-[#E2DDD4] bg-white p-6 sm:p-7">
            <h2 className="font-display text-xl font-bold text-[#171614]">
              Drop files or pick an agent folder
            </h2>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void ingestFileList(e.dataTransfer.files);
              }}
              className={`mt-4 rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                dragActive
                  ? 'border-[#1841C4] bg-[#EEF2FF]'
                  : 'border-[#DCD7CE] bg-[#FAF8F4]'
              }`}
            >
              <p className="text-sm font-semibold text-[#171614]">
                Drag <span className="font-mono">my-2026-wrapped.json</span> or raw session logs here
              </p>
              <p className="mt-1.5 text-xs text-[#6B665E]">
                Supports Antigravity, Claude Code, Codex CLI, Gemini CLI, Cursor, OpenCode, and CSV exports.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] rounded-xl bg-[#1841C4] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#13349F] whitespace-nowrap"
                >
                  Select Files
                </button>
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="min-h-[40px] rounded-xl border border-[#DCD7CE] bg-white px-5 py-2 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#EFECE5] whitespace-nowrap"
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
                  if (e.target.files) void ingestFileList(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={folderInputRef}
                type="file"
                multiple
                {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void ingestFileList(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => setShowManual((v) => !v)}
              className="mt-4 text-xs font-medium text-[#6B665E] underline underline-offset-4 hover:text-[#171614]"
            >
              {showManual ? 'Hide manual entry & raw paste' : 'Enter totals manually or paste raw JSON/CSV'}
            </button>

            {showManual && (
              <div className="mt-5 grid grid-cols-1 gap-6 border-t border-[#E8E4DC] pt-5 md:grid-cols-2">
                <form onSubmit={handleManualSubmit} className="space-y-3 text-xs">
                  <p className="font-semibold text-[#171614]">Quick Manual Entry (Millions)</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="text-[#6B665E]">Agent</span>
                      <select
                        value={manualAgent}
                        onChange={(e) => setManualAgent(e.target.value as AgentId)}
                        className="mt-1 w-full rounded-lg border border-[#DCD7CE] bg-[#FAF9F6] px-2.5 py-2 text-[#171614]"
                      >
                        {(Object.keys(AGENT_CATALOG) as AgentId[]).map((id) => (
                          <option key={id} value={id}>
                            {AGENT_CATALOG[id].label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[#6B665E]">Model</span>
                      <input
                        type="text"
                        value={manualModel}
                        onChange={(e) => setManualModel(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#DCD7CE] bg-[#FAF9F6] px-2.5 py-2 font-mono text-[#171614]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[#6B665E]">Input (M)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={manualInputM}
                        onChange={(e) => setManualInputM(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#DCD7CE] bg-[#FAF9F6] px-2.5 py-2 font-mono text-[#171614]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[#6B665E]">Output (M)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={manualOutputM}
                        onChange={(e) => setManualOutputM(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#DCD7CE] bg-[#FAF9F6] px-2.5 py-2 font-mono text-[#171614]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[#6B665E]">Cached (M)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={manualCachedM}
                        onChange={(e) => setManualCachedM(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#DCD7CE] bg-[#FAF9F6] px-2.5 py-2 font-mono text-[#171614]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[#6B665E]">Sessions</span>
                      <input
                        type="number"
                        value={manualSessions}
                        onChange={(e) => setManualSessions(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#DCD7CE] bg-[#FAF9F6] px-2.5 py-2 font-mono text-[#171614]"
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#171614] px-4 py-2 font-semibold text-white hover:bg-[#2F2D29]"
                  >
                    Add Summary
                  </button>
                </form>

                <div className="space-y-2.5 text-xs">
                  <p className="font-semibold text-[#171614]">Paste JSON / JSONL / CSV</p>
                  <textarea
                    rows={6}
                    value={rawPaste}
                    onChange={(e) => setRawPaste(e.target.value)}
                    placeholder="Paste my-2026-wrapped.json or ccusage JSON here..."
                    className="w-full rounded-lg border border-[#DCD7CE] bg-[#FAF9F6] p-3 font-mono text-xs text-[#171614]"
                  />
                  <button
                    type="button"
                    onClick={handlePasteSubmit}
                    className="rounded-lg border border-[#DCD7CE] bg-[#FAF9F6] px-4 py-2 font-semibold text-[#171614] hover:bg-[#EFECE5]"
                  >
                    Parse Pasted Text
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Standalone scripts & One-Line CLI fallback */}
          <div className="rounded-2xl border border-[#E2DDD4] bg-white p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-[#171614]">
                Terminal scanner &amp; fallback scripts
              </h2>
              <div className="inline-flex rounded-lg bg-[#F2EFE9] p-1">
                <button
                  type="button"
                  onClick={() => setCmdSource('npx')}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    cmdSource === 'npx' ? 'bg-white text-[#171614] shadow-xs' : 'text-[#6B665E]'
                  }`}
                >
                  npx
                </button>
                <button
                  type="button"
                  onClick={() => setCmdSource('github')}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    cmdSource === 'github' ? 'bg-white text-[#171614] shadow-xs' : 'text-[#6B665E]'
                  }`}
                >
                  GitHub Direct
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {SCANNABLE_AGENTS.map((agent) => {
                const active = selectedAgents.includes(agent.id);
                return (
                  <button
                    key={agent.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleAgent(agent.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#171614] text-white'
                        : 'bg-[#F2EFE9] text-[#57534E] hover:text-[#171614]'
                    }`}
                  >
                    {agent.shortName}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-start justify-between gap-3 rounded-xl bg-[#1C1B19] px-4 py-3.5 text-[#F7F5F0]">
              <code className="min-w-0 break-words font-mono text-xs leading-relaxed sm:text-sm">
                {cliCommand}
              </code>
              <button
                type="button"
                onClick={() => void copyText('cli', cliCommand)}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[#F5B82E] px-3.5 py-1.5 text-xs font-semibold text-[#171614] hover:bg-[#E5A71D] whitespace-nowrap"
              >
                {copiedKey === 'cli' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedKey === 'cli' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B665E]">
              <div className="flex flex-wrap items-center gap-3">
                <span>Standalone offline script:</span>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      'scan-agentwrapped-2026.sh',
                      buildLocalCollectorScript(selectedAgents, 'mac-linux')
                    )
                  }
                  className="font-mono text-[#171614] underline underline-offset-4 hover:text-[#1841C4]"
                >
                  macOS/Linux (.sh)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      'scan-agentwrapped-2026.ps1',
                      buildLocalCollectorScript(selectedAgents, 'windows')
                    )
                  }
                  className="font-mono text-[#171614] underline underline-offset-4 hover:text-[#1841C4]"
                >
                  Windows (.ps1)
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    'skill',
                    `Run my 2026 AI Agents Wrapped locally using ${cliCommand} (repo: ${PROJECT_META.githubUrl}). Read-only; never upload prompts or source code.`
                  )
                }
                className="font-medium text-[#1841C4] underline underline-offset-4 hover:text-[#102E91]"
              >
                {copiedKey === 'skill' ? 'Copied Agent Prompt' : 'Copy 1-Line Agent Prompt (SKILL.md)'}
              </button>
            </div>
          </div>
        </div>

        {/* Right 4 cols: Loaded Sources */}
        <aside className="lg:col-span-4">
          <div className="rounded-2xl border border-[#E2DDD4] bg-white p-6">
            <p className="font-mono text-xs font-semibold text-[#126E4D]">Loaded Locally</p>
            <p className="mt-1 font-display text-3xl font-bold text-[#171614] tabular-nums">
              {totalLoadedRecords.toLocaleString('en-US')}{' '}
              <span className="text-sm font-normal text-[#6B665E]">records</span>
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onViewOverview}
                className="min-h-[42px] w-full rounded-xl bg-[#1841C4] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#13349F]"
              >
                Back to Share Card Studio
              </button>
              <button
                type="button"
                onClick={onViewStory}
                className="min-h-[42px] w-full rounded-xl border border-[#DCD7CE] bg-[#FAF9F6] px-4 py-2.5 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#EFECE5]"
              >
                Play 8-Slide Wrapped
              </button>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between text-xs text-[#6B665E]">
                <span>Active Datasets</span>
                <span className="font-mono">{sources.length}</span>
              </div>

              {sources.length === 0 ? (
                <p className="mt-3 text-xs text-[#6B665E]">
                  No datasets loaded yet. Drop a file or load a sample below.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {sources.map((src) => (
                    <li
                      key={src.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F4] px-3 py-2.5 text-xs"
                    >
                      <label className="flex min-w-0 cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={src.enabled}
                          onChange={() => onToggleSource(src.id)}
                          className="h-3.5 w-3.5 shrink-0 accent-[#1841C4]"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#171614]">{src.name}</p>
                          <p className="font-mono text-[11px] text-[#6B665E]">
                            {src.recordCount.toLocaleString('en-US')} records
                          </p>
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => onRemoveSource(src.id)}
                        aria-label={`Remove ${src.name}`}
                        className="shrink-0 p-1 text-[#8A847A] hover:text-[#C82315]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-6 space-y-2 border-t border-[#E8E4DC] pt-4 text-xs">
              <p className="text-[#6B665E]">Sample Datasets</p>
              <button
                type="button"
                onClick={() => onLoadDemoPreset('multi-agent')}
                className="w-full rounded-lg bg-[#F2EFE9] px-3 py-2 text-left font-medium text-[#171614] hover:bg-[#E7E2D9]"
              >
                Load 5-Agent Sample
              </button>
              <button
                type="button"
                onClick={() => onLoadDemoPreset('antigravity-codex')}
                className="w-full rounded-lg bg-[#F2EFE9] px-3 py-2 text-left font-medium text-[#171614] hover:bg-[#E7E2D9]"
              >
                Load Antigravity &amp; Codex Sample
              </button>
              {sources.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  className="w-full px-3 py-1.5 text-center text-[#6B665E] hover:text-[#C82315]"
                >
                  Clear All Data
                </button>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Optional Activity Breakdown Disclosure (keeps navigation ultra-simple!) */}
      <div className="mt-10 border-t border-[#E2DDD4] pt-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#171614]">
              Detailed Activity &amp; CSV Export
            </h2>
            <p className="mt-1 text-xs text-[#6B665E]">
              Inspect daily totals, monthly totals, 5-hour billing windows, or individual sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowActivity((v) => !v)}
            className="min-h-[40px] rounded-xl border border-[#DCD7CE] bg-white px-4 py-2 text-xs font-semibold text-[#171614] hover:bg-[#EFECE5] whitespace-nowrap"
          >
            {showActivity ? 'Hide Activity Table' : `Inspect ${records.length} Records`}
          </button>
        </div>

        {showActivity && (
          <div className="mt-6">
            <SessionLedgerView
              records={records}
              stats={stats}
              hideCosts={hideCosts}
              onToggleHideCosts={onToggleHideCosts}
              onGoToImport={onViewOverview}
              embedded
            />
          </div>
        )}
      </div>
    </section>
  );
}
