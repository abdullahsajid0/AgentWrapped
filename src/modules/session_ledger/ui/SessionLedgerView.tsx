import { useMemo, useState } from 'react';
import {
  AGENT_CATALOG,
  type AgentId,
  type AggregatedStats,
  type SessionRecord,
} from '../../../core/models/domain';
import {
  formatCompactTokens,
  formatCurrencyUsd,
  formatExactNumber,
  formatShortDate,
} from '../../../core/utils/formatters';
import { Download, Search, ArrowUpDown, Eye, EyeOff } from 'lucide-react';

interface SessionLedgerViewProps {
  records: readonly SessionRecord[];
  stats: AggregatedStats;
  hideCosts: boolean;
  onToggleHideCosts: () => void;
  onGoToImport: () => void;
}

type LedgerMode = 'daily' | 'monthly' | 'blocks' | 'sessions';
type SortKey = 'date' | 'tokens' | 'cache' | 'tools';
type QuarterFilter = 'all' | 'Q1' | 'Q2' | 'Q3' | 'Q4';

function formatBlockWindow(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return startIso;
  const datePart = formatShortDate(startIso);
  const sh = String(s.getUTCHours()).padStart(2, '0');
  const sm = String(s.getUTCMinutes()).padStart(2, '0');
  const eh = String(e.getUTCHours()).padStart(2, '0');
  const em = String(e.getUTCMinutes()).padStart(2, '0');
  return `${datePart} · ${sh}:${sm}–${eh}:${em} UTC`;
}

export function SessionLedgerView({
  records,
  stats,
  hideCosts,
  onToggleHideCosts,
  onGoToImport,
}: SessionLedgerViewProps) {
  const [ledgerMode, setLedgerMode] = useState<LedgerMode>('daily');
  const [query, setQuery] = useState('');
  const [agentFilter, setAgentFilter] = useState<'all' | AgentId>('all');
  const [quarterFilter, setQuarterFilter] = useState<QuarterFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortAsc, setSortAsc] = useState(false);

  const presentAgents = useMemo(() => {
    const set = new Set<AgentId>();
    records.forEach((r) => set.add(r.agent));
    return Array.from(set);
  }, [records]);

  const dailyRows = useMemo(
    () =>
      Object.values(stats.dailyMap).sort((a, b) => b.date.localeCompare(a.date)),
    [stats.dailyMap]
  );

  const monthlyRows = useMemo(
    () => stats.monthly.filter((m) => m.totalTokens > 0).slice().reverse(),
    [stats.monthly]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = records.filter((rec) => {
      if (agentFilter !== 'all' && rec.agent !== agentFilter) return false;
      if (quarterFilter !== 'all') {
        const month = new Date(rec.timestamp).getUTCMonth();
        const recQ: QuarterFilter =
          month < 3 ? 'Q1' : month < 6 ? 'Q2' : month < 9 ? 'Q3' : 'Q4';
        if (recQ !== quarterFilter) return false;
      }
      if (q) {
        const hay = `${rec.project} ${rec.model} ${AGENT_CATALOG[rec.agent].label}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let diff = 0;
      if (sortKey === 'date') {
        diff = a.timestamp.localeCompare(b.timestamp);
      } else if (sortKey === 'tokens') {
        diff =
          a.inputTokens +
          a.outputTokens +
          a.reasoningTokens -
          (b.inputTokens + b.outputTokens + b.reasoningTokens);
      } else if (sortKey === 'cache') {
        const aRate = a.inputTokens > 0 ? a.cachedTokens / a.inputTokens : 0;
        const bRate = b.inputTokens > 0 ? b.cachedTokens / b.inputTokens : 0;
        diff = aRate - bRate;
      } else if (sortKey === 'tools') {
        diff = a.toolCalls - b.toolCalls;
      }
      return sortAsc ? diff : -diff;
    });
  }, [records, query, agentFilter, quarterFilter, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const handleExportCsv = () => {
    const header =
      'date,agent,model,project,input_tokens,output_tokens,cache_write_tokens,cache_read_tokens,reasoning_tokens,sessions,tool_calls';
    const rows = filtered.map((r) =>
      [
        r.timestamp.slice(0, 10),
        r.agent,
        `"${r.model.replace(/"/g, '""')}"`,
        `"${r.project.replace(/"/g, '""')}"`,
        r.inputTokens,
        r.outputTokens,
        r.cacheCreationTokens ?? 0,
        r.cachedTokens,
        r.reasoningTokens,
        r.sessions,
        r.toolCalls,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'agentpass-2026-ledger.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (records.length === 0) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h2 className="font-serif text-3xl font-medium text-[#181715]">No activity added yet</h2>
        <p className="mt-2 text-sm text-stone-600">
          Add your 2026 agent activity in 3 simple steps to inspect daily, monthly, 5-hour sprint,
          and session breakdowns.
        </p>
        <button
          type="button"
          onClick={onGoToImport}
          className="mt-6 rounded-md bg-[#1B365D] px-5 py-2.5 text-sm font-semibold text-[#F7F4EE] hover:bg-[#122644]"
        >
          Add Your 2026 Data
        </button>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-stone-200 pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium text-stone-500">
            2026 On-Device Breakdown · By Day · By Month · 5-Hour Sprints · All Sessions
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-medium text-[#181715]">
            2026 Activity Ledger
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleHideCosts}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 hover:border-stone-500 whitespace-nowrap shrink-0"
          >
            {hideCosts ? (
              <>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show Spend</span>
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hide Spend</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-[#181715] hover:border-stone-500 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Report Mode Switcher */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Activity view"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#EFECE4] p-1"
        >
          {(
            [
              { id: 'daily', label: `By Day (${dailyRows.length})` },
              { id: 'monthly', label: `By Month (${monthlyRows.length})` },
              { id: 'blocks', label: `5-Hour Sprints (${stats.blocks.length})` },
              { id: 'sessions', label: `All Sessions (${records.length})` },
            ] as Array<{ id: LedgerMode; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={ledgerMode === tab.id}
              onClick={() => setLedgerMode(tab.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                ledgerMode === tab.id
                  ? 'bg-white text-[#181715] shadow-xs'
                  : 'text-stone-600 hover:text-[#181715]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Summary KPI Strip */}
        <div className="flex flex-wrap items-center gap-5 text-xs text-stone-600">
          <span>
            Total:{' '}
            <strong className="font-mono text-[#181715] tabular-nums">
              {formatCompactTokens(stats.totalTokens)}
            </strong>
          </span>
          <span>
            Cache Read:{' '}
            <strong className="font-mono text-[#14532D] tabular-nums">
              {stats.cacheHitRatePct.toFixed(1)}%
            </strong>
          </span>
          <span>
            Peak 5h Block:{' '}
            <strong className="font-mono text-[#1B365D] tabular-nums">
              {stats.peakBlock ? formatCompactTokens(stats.peakBlock.totalTokens) : '—'}
            </strong>
          </span>
          {!hideCosts && (
            <span>
              Total Cost:{' '}
              <strong className="font-mono text-[#181715] tabular-nums">
                {formatCurrencyUsd(stats.estimatedValueUsd)}
              </strong>
            </span>
          )}
        </div>
      </div>

      {/* VIEW 1: Daily Report (ccusage daily) */}
      {ledgerMode === 'daily' && (
        <div className="mt-6 overflow-x-auto rounded-lg border border-stone-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-[#FBF9F4] text-stone-600">
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Models</th>
                <th className="px-4 py-3 text-right font-medium">Input</th>
                <th className="px-4 py-3 text-right font-medium">Output</th>
                <th className="px-4 py-3 text-right font-medium">Cache Write</th>
                <th className="px-4 py-3 text-right font-medium">Cache Read</th>
                <th className="px-4 py-3 text-right font-medium">Total Tokens</th>
                {!hideCosts && <th className="px-4 py-3 text-right font-medium">Cost (USD)</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200/70">
              {dailyRows.slice(0, 100).map((day) => (
                <tr key={day.date} className="hover:bg-[#F7F4EE]/70">
                  <td className="px-4 py-2.5 font-mono text-[#181715] tabular-nums whitespace-nowrap">
                    {formatShortDate(day.date)}
                  </td>
                  <td className="max-w-[220px] truncate px-4 py-2.5 font-mono text-stone-600">
                    {day.models.join(', ')}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-stone-600 tabular-nums whitespace-nowrap">
                    {formatCompactTokens(day.inputTokens)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-stone-600 tabular-nums whitespace-nowrap">
                    {formatCompactTokens(day.outputTokens)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-stone-600 tabular-nums whitespace-nowrap">
                    {formatCompactTokens(day.cacheCreationTokens)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#14532D] tabular-nums whitespace-nowrap">
                    {formatCompactTokens(day.cachedTokens)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#181715] tabular-nums whitespace-nowrap">
                    {formatCompactTokens(day.totalTokens)}
                  </td>
                  {!hideCosts && (
                    <td className="px-4 py-2.5 text-right font-mono text-[#181715] tabular-nums whitespace-nowrap">
                      {formatCurrencyUsd(day.costUsd)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* VIEW 2: Monthly Report (ccusage monthly) */}
      {ledgerMode === 'monthly' && (
        <div className="mt-6 overflow-x-auto rounded-lg border border-stone-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-[#FBF9F4] text-stone-600">
                <th className="px-4 py-3 font-medium">Month (2026)</th>
                <th className="px-4 py-3 text-right font-medium">Sessions</th>
                <th className="px-4 py-3 text-right font-medium">Input</th>
                <th className="px-4 py-3 text-right font-medium">Output</th>
                <th className="px-4 py-3 text-right font-medium">Cache Write</th>
                <th className="px-4 py-3 text-right font-medium">Cache Read</th>
                <th className="px-4 py-3 text-right font-medium">Total Tokens</th>
                {!hideCosts && <th className="px-4 py-3 text-right font-medium">Cost (USD)</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200/70">
              {monthlyRows.map((m) => (
                <tr key={m.label} className="hover:bg-[#F7F4EE]/70">
                  <td className="px-4 py-3 font-serif text-sm font-medium text-[#181715]">
                    {m.label} 2026
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-stone-600 tabular-nums">
                    {formatExactNumber(m.sessions)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-stone-600 tabular-nums">
                    {formatCompactTokens(m.inputTokens)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-stone-600 tabular-nums">
                    {formatCompactTokens(m.outputTokens)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-stone-600 tabular-nums">
                    {formatCompactTokens(m.cacheCreationTokens)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[#14532D] tabular-nums">
                    {formatCompactTokens(m.cachedTokens)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-[#181715] tabular-nums">
                    {formatCompactTokens(m.totalTokens)}
                  </td>
                  {!hideCosts && (
                    <td className="px-4 py-3 text-right font-mono font-medium text-[#181715] tabular-nums">
                      {formatCurrencyUsd(m.costUsd)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* VIEW 3: 5-Hour Billing Blocks (ccusage blocks) */}
      {ledgerMode === 'blocks' && (
        <div className="mt-6 space-y-4">
          {stats.peakBlock && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-stone-200 bg-white px-5 py-4">
              <div>
                <p className="text-xs text-stone-500">Heaviest 5-Hour Billing Window in 2026</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#181715]">
                  {formatBlockWindow(stats.peakBlock.windowStart, stats.peakBlock.windowEnd)}
                </p>
                <p className="text-xs text-stone-600">
                  Lead agent: {AGENT_CATALOG[stats.peakBlock.primaryAgent].label} ·{' '}
                  {stats.peakBlock.models.join(', ')}
                </p>
              </div>
              <div className="flex items-center gap-6">
                <div>
                  <p className="text-[11px] text-stone-500">Block Tokens</p>
                  <p className="font-mono text-lg font-semibold text-[#1B365D] tabular-nums">
                    {formatCompactTokens(stats.peakBlock.totalTokens)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-stone-500">Peak Burn Rate</p>
                  <p className="font-mono text-lg font-semibold text-[#9A3412] tabular-nums">
                    {formatCompactTokens(stats.peakBlock.burnRateTokensPerMin)}/min
                  </p>
                </div>
                {!hideCosts && (
                  <div>
                    <p className="text-[11px] text-stone-500">Block Cost</p>
                    <p className="font-mono text-lg font-semibold text-[#181715] tabular-nums">
                      {formatCurrencyUsd(stats.peakBlock.costUsd)}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-[#FBF9F4] text-stone-600">
                  <th className="px-4 py-3 font-medium">5-Hour Window</th>
                  <th className="px-4 py-3 font-medium">Lead Agent</th>
                  <th className="px-4 py-3 font-medium">Models</th>
                  <th className="px-4 py-3 text-right font-medium">Entries</th>
                  <th className="px-4 py-3 text-right font-medium">Burn Rate</th>
                  <th className="px-4 py-3 text-right font-medium">Total Tokens</th>
                  {!hideCosts && <th className="px-4 py-3 text-right font-medium">Cost (USD)</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200/70">
                {stats.blocks.slice(0, 80).map((blk) => (
                  <tr key={blk.id} className="hover:bg-[#F7F4EE]/70">
                    <td className="px-4 py-2.5 font-mono text-[#181715] tabular-nums whitespace-nowrap">
                      {formatBlockWindow(blk.windowStart, blk.windowEnd)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-[#181715] whitespace-nowrap">
                      {AGENT_CATALOG[blk.primaryAgent].label}
                    </td>
                    <td className="max-w-[200px] truncate px-4 py-2.5 font-mono text-stone-600">
                      {blk.models.join(', ')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-stone-600 tabular-nums">
                      {blk.entries}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#9A3412] tabular-nums whitespace-nowrap">
                      {formatCompactTokens(blk.burnRateTokensPerMin)}/min
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#181715] tabular-nums whitespace-nowrap">
                      {formatCompactTokens(blk.totalTokens)}
                    </td>
                    {!hideCosts && (
                      <td className="px-4 py-2.5 text-right font-mono text-[#181715] tabular-nums whitespace-nowrap">
                        {formatCurrencyUsd(blk.costUsd)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 4: Auditable Sessions Table */}
      {ledgerMode === 'sessions' && (
        <div className="mt-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Filter ledger by project, model, or agent"
                placeholder="Search workspace or model..."
                className="w-full rounded-md border border-stone-300 bg-white py-2 pr-3 pl-9 text-sm text-[#181715] focus:border-[#1B365D] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-stone-600">
                <span>Agent</span>
                <select
                  value={agentFilter}
                  onChange={(e) => setAgentFilter(e.target.value as 'all' | AgentId)}
                  aria-label="Filter by coding agent"
                  className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-[#181715]"
                >
                  <option value="all">All Agents ({presentAgents.length})</option>
                  {presentAgents.map((id) => (
                    <option key={id} value={id}>
                      {AGENT_CATALOG[id].label}
                    </option>
                  ))}
                </select>
              </label>

              <div
                role="group"
                aria-label="Filter by 2026 quarter"
                className="inline-flex items-center rounded-md bg-[#EFECE4] p-1"
              >
                {(['all', 'Q1', 'Q2', 'Q3', 'Q4'] as QuarterFilter[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuarterFilter(q)}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      quarterFilter === q
                        ? 'bg-white text-[#181715] shadow-xs'
                        : 'text-stone-600 hover:text-[#181715]'
                    }`}
                  >
                    {q === 'all' ? 'All 2026' : q}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto rounded-lg border border-stone-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-[#FBF9F4] text-stone-600">
                  <th className="px-4 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('date')}
                      className="inline-flex items-center gap-1 hover:text-[#181715]"
                    >
                      <span>Date</span>
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium">Agent</th>
                  <th className="px-4 py-3 font-medium">Model</th>
                  <th className="px-4 py-3 font-medium">Workspace</th>
                  <th className="px-4 py-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('tokens')}
                      className="inline-flex items-center gap-1 hover:text-[#181715]"
                    >
                      <span>Total Tokens</span>
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('cache')}
                      className="inline-flex items-center gap-1 hover:text-[#181715]"
                    >
                      <span>Cache Read</span>
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('tools')}
                      className="inline-flex items-center gap-1 hover:text-[#181715]"
                    >
                      <span>Tool Calls</span>
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200/70">
                {filtered.slice(0, 120).map((rec) => {
                  const total = rec.inputTokens + rec.outputTokens + rec.reasoningTokens;
                  const cachePct =
                    rec.inputTokens > 0
                      ? (Math.min(rec.inputTokens, rec.cachedTokens) / rec.inputTokens) * 100
                      : 0;
                  return (
                    <tr key={rec.id} className="hover:bg-[#F7F4EE]/70">
                      <td className="px-4 py-2.5 font-mono text-stone-600 tabular-nums whitespace-nowrap">
                        {formatShortDate(rec.timestamp)}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#181715] whitespace-nowrap">
                        {AGENT_CATALOG[rec.agent].label}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-stone-700 whitespace-nowrap">
                        {rec.model}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-stone-600 whitespace-nowrap">
                        {rec.project}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#181715] tabular-nums whitespace-nowrap">
                        {formatCompactTokens(total)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-stone-600 tabular-nums whitespace-nowrap">
                        {cachePct.toFixed(0)}%
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-stone-600 tabular-nums whitespace-nowrap">
                        {formatExactNumber(rec.toolCalls)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filtered.length > 120 && (
              <div className="border-t border-stone-200 bg-[#FBF9F4] px-4 py-2.5 text-xs text-stone-500">
                Showing top 120 of {filtered.length.toLocaleString('en-US')} matching records. Export
                CSV for the complete ledger.
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
