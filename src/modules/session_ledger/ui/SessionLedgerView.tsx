import { useMemo, useState } from 'react';
import {
  AGENT_CATALOG,
  type AgentId,
  type AggregatedStats,
  type SessionRecord,
} from '../../../core/models/domain';
import { cleanModelDisplayName } from '../../../core/telemetry';
import {
  formatCompactTokens,
  formatCurrencyUsd,
  formatShortDate,
} from '../../../core/utils/formatters';
import { Download, Search } from 'lucide-react';

interface SessionLedgerViewProps {
  records: readonly SessionRecord[];
  stats: AggregatedStats;
  hideCosts: boolean;
  onToggleHideCosts: () => void;
  onGoToImport: () => void;
}

type LedgerMode = 'daily' | 'monthly' | 'blocks' | 'sessions';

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

  const presentAgents = useMemo(() => {
    const set = new Set<AgentId>();
    records.forEach((r) => set.add(r.agent));
    return Array.from(set);
  }, [records]);

  const dailyRows = useMemo(
    () => Object.values(stats.dailyMap).sort((a, b) => b.date.localeCompare(a.date)),
    [stats.dailyMap]
  );

  const monthlyRows = useMemo(
    () => stats.monthly.filter((m) => m.totalTokens > 0).slice().reverse(),
    [stats.monthly]
  );

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records
      .filter((rec) => {
        if (agentFilter !== 'all' && rec.agent !== agentFilter) return false;
        if (q) {
          const hay = `${rec.project} ${rec.model} ${AGENT_CATALOG[rec.agent].label}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [records, agentFilter, query]);

  const handleDownloadCsv = () => {
    const headers = [
      'timestamp',
      'agent',
      'model',
      'project',
      'input_tokens',
      'output_tokens',
      'cached_tokens',
      'reasoning_tokens',
    ];
    const rows = filteredSessions.map((r) =>
      [
        r.timestamp,
        r.agent,
        `"${r.model.replace(/"/g, '""')}"`,
        `"${r.project.replace(/"/g, '""')}"`,
        r.inputTokens,
        r.outputTokens,
        r.cachedTokens,
        r.reasoningTokens,
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'agentwrapped-2026-activity.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (records.length === 0) {
    return (
      <section className="mx-auto max-w-3xl px-5 py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-white">No local activity yet</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Import local logs or run <span className="font-mono text-zinc-200">npx agentpass@latest</span>{' '}
          to inspect daily, monthly, and session breakdowns.
        </p>
        <button
          type="button"
          onClick={onGoToImport}
          className="mt-6 rounded-xl bg-[#FF5526] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E04419]"
        >
          Import Data
        </button>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-zinc-400">
            Local Telemetry Explorer · {records.length.toLocaleString('en-US')} records
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            2026 Activity Breakdown
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleHideCosts}
            className="min-h-[38px] rounded-lg bg-[#18181B] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 whitespace-nowrap"
          >
            {hideCosts ? 'Show API Value' : 'Hide API Value'}
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#09090B] hover:bg-zinc-200 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Mode tabs */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg bg-[#111114] p-1">
          {(
            [
              { id: 'daily', label: `Daily (${dailyRows.length})` },
              { id: 'monthly', label: `Monthly (${monthlyRows.length})` },
              { id: 'blocks', label: `5-Hour Blocks (${stats.blocks.length})` },
              { id: 'sessions', label: `Sessions (${filteredSessions.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setLedgerMode(tab.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                ledgerMode === tab.id
                  ? 'bg-white text-[#09090B]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {ledgerMode === 'sessions' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter model or project..."
                aria-label="Filter sessions"
                className="w-52 rounded-lg bg-[#111114] py-2 pr-3 pl-8 text-xs text-white placeholder:text-zinc-500 focus:outline-2 focus:outline-[#FF5526]"
              />
            </div>
            <select
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value as 'all' | AgentId)}
              aria-label="Filter by agent"
              className="rounded-lg bg-[#111114] px-3 py-2 text-xs text-zinc-200"
            >
              <option value="all">All Agents</option>
              {presentAgents.map((id) => (
                <option key={id} value={id}>
                  {AGENT_CATALOG[id].label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Data Table */}
      <div className="mt-5 overflow-x-auto rounded-2xl bg-[#111114]">
        {ledgerMode === 'daily' && (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#18181B] text-zinc-400">
                <th className="px-5 py-3.5 font-medium">Date</th>
                <th className="px-5 py-3.5 text-right font-medium">Sessions</th>
                <th className="px-5 py-3.5 text-right font-medium">Input</th>
                <th className="px-5 py-3.5 text-right font-medium">Output</th>
                <th className="px-5 py-3.5 text-right font-medium">Cached</th>
                <th className="px-5 py-3.5 text-right font-medium">Total Tokens</th>
                {!hideCosts && <th className="px-5 py-3.5 text-right font-medium">API Value</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70 font-mono tabular-nums">
              {dailyRows.slice(0, 60).map((row) => (
                <tr key={row.date} className="hover:bg-[#18181B]/60">
                  <td className="px-5 py-3.5 text-zinc-200">{row.date}</td>
                  <td className="px-5 py-3.5 text-right text-zinc-400">{row.sessions}</td>
                  <td className="px-5 py-3.5 text-right text-zinc-400">
                    {formatCompactTokens(row.inputTokens)}
                  </td>
                  <td className="px-5 py-3.5 text-right text-zinc-400">
                    {formatCompactTokens(row.outputTokens)}
                  </td>
                  <td className="px-5 py-3.5 text-right text-[#10B981]">
                    {formatCompactTokens(row.cachedTokens)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-semibold text-white">
                    {formatCompactTokens(row.totalTokens)}
                  </td>
                  {!hideCosts && (
                    <td className="px-5 py-3.5 text-right text-zinc-300">
                      {formatCurrencyUsd(row.costUsd)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {ledgerMode === 'monthly' && (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#18181B] text-zinc-400">
                <th className="px-5 py-3.5 font-medium">Month</th>
                <th className="px-5 py-3.5 text-right font-medium">Sessions</th>
                <th className="px-5 py-3.5 text-right font-medium">Input</th>
                <th className="px-5 py-3.5 text-right font-medium">Output</th>
                <th className="px-5 py-3.5 text-right font-medium">Cached</th>
                <th className="px-5 py-3.5 text-right font-medium">Total Tokens</th>
                {!hideCosts && <th className="px-5 py-3.5 text-right font-medium">API Value</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70 font-mono tabular-nums">
              {monthlyRows.map((m) => (
                <tr key={m.monthIndex} className="hover:bg-[#18181B]/60">
                  <td className="px-5 py-3.5 font-sans font-medium text-white">{m.label} 2026</td>
                  <td className="px-5 py-3.5 text-right text-zinc-400">{m.sessions}</td>
                  <td className="px-5 py-3.5 text-right text-zinc-400">
                    {formatCompactTokens(m.inputTokens)}
                  </td>
                  <td className="px-5 py-3.5 text-right text-zinc-400">
                    {formatCompactTokens(m.outputTokens)}
                  </td>
                  <td className="px-5 py-3.5 text-right text-[#10B981]">
                    {formatCompactTokens(m.cachedTokens)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-semibold text-white">
                    {formatCompactTokens(m.totalTokens)}
                  </td>
                  {!hideCosts && (
                    <td className="px-5 py-3.5 text-right text-zinc-300">
                      {formatCurrencyUsd(m.costUsd)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {ledgerMode === 'blocks' && (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#18181B] text-zinc-400">
                <th className="px-5 py-3.5 font-medium">5-Hour Window</th>
                <th className="px-5 py-3.5 font-medium">Lead Agent</th>
                <th className="px-5 py-3.5 text-right font-medium">Burn Rate</th>
                <th className="px-5 py-3.5 text-right font-medium">Total Tokens</th>
                {!hideCosts && <th className="px-5 py-3.5 text-right font-medium">API Value</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70 font-mono tabular-nums">
              {stats.blocks.slice(0, 60).map((b) => (
                <tr key={b.id} className="hover:bg-[#18181B]/60">
                  <td className="px-5 py-3.5 text-zinc-200">
                    {formatBlockWindow(b.windowStart, b.windowEnd)}
                  </td>
                  <td className="px-5 py-3.5 font-sans text-zinc-300">
                    {AGENT_CATALOG[b.primaryAgent].label}
                  </td>
                  <td className="px-5 py-3.5 text-right text-zinc-400">
                    {formatCompactTokens(b.burnRateTokensPerMin)}/min
                  </td>
                  <td className="px-5 py-3.5 text-right font-semibold text-white">
                    {formatCompactTokens(b.totalTokens)}
                  </td>
                  {!hideCosts && (
                    <td className="px-5 py-3.5 text-right text-zinc-300">
                      {formatCurrencyUsd(b.costUsd)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {ledgerMode === 'sessions' && (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#18181B] text-zinc-400">
                <th className="px-5 py-3.5 font-medium">Date</th>
                <th className="px-5 py-3.5 font-medium">Agent</th>
                <th className="px-5 py-3.5 font-medium">Model</th>
                <th className="px-5 py-3.5 font-medium">Workspace</th>
                <th className="px-5 py-3.5 text-right font-medium">Total Tokens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {filteredSessions.slice(0, 80).map((r) => (
                <tr key={r.id} className="hover:bg-[#18181B]/60">
                  <td className="px-5 py-3.5 font-mono text-zinc-400">
                    {formatShortDate(r.timestamp)}
                  </td>
                  <td className="px-5 py-3.5 font-medium text-white">
                    {AGENT_CATALOG[r.agent].label}
                  </td>
                  <td className="px-5 py-3.5 text-zinc-300">
                    {cleanModelDisplayName(r.model)}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-zinc-500">{r.project}</td>
                  <td className="px-5 py-3.5 text-right font-mono font-semibold text-white tabular-nums">
                    {formatCompactTokens(
                      r.inputTokens + r.outputTokens + (r.cacheCreationTokens ?? 0) + r.reasoningTokens
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
