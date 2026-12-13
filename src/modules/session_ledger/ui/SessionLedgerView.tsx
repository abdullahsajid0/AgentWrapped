import { useMemo, useState } from 'react';
import {
  AGENT_CATALOG,
  type AggregatedStats,
  type SessionRecord,
} from '../../../core/models/domain';
import { cleanModelDisplayName } from '../../../core/telemetry';
import { formatCompactTokens, formatCurrencyUsd } from '../../../core/utils/formatters';
import { Download } from 'lucide-react';

interface SessionLedgerViewProps {
  records: readonly SessionRecord[];
  stats: AggregatedStats;
  hideCosts: boolean;
  onToggleHideCosts: () => void;
  onGoToImport: () => void;
  embedded?: boolean;
}

type BreakdownTab = 'daily' | 'monthly' | 'blocks' | 'sessions';

export function SessionLedgerView({
  records,
  stats,
  hideCosts,
  onToggleHideCosts,
  onGoToImport,
  embedded = false,
}: SessionLedgerViewProps) {
  const [tab, setTab] = useState<BreakdownTab>('daily');

  const dailyRows = useMemo(
    () =>
      Object.values(stats.dailyMap).sort((a, b) => b.date.localeCompare(a.date)),
    [stats.dailyMap]
  );

  const sortedSessions = useMemo(
    () =>
      [...records]
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        .slice(0, 120),
    [records]
  );

  const exportCsv = () => {
    const header = 'date,agent,model,input_tokens,output_tokens,cached_tokens,sessions';
    const rows = records.map((r) =>
      [
        r.timestamp.slice(0, 10),
        r.agent,
        cleanModelDisplayName(r.model).replace(/,/g, ' '),
        r.inputTokens,
        r.outputTokens,
        r.cachedTokens,
        r.sessions,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'agentwrapped-2026-activity.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (records.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E2DDD4] bg-white p-10 text-center">
        <p className="text-sm text-[#57534E]">No local records loaded yet.</p>
        <button
          type="button"
          onClick={onGoToImport}
          className="mt-4 rounded-xl bg-[#1841C4] px-5 py-2.5 text-xs font-semibold text-white"
        >
          Back to Home
        </button>
      </div>
    );
  }

  return (
    <div className={embedded ? '' : 'mx-auto max-w-6xl px-5 py-10 sm:px-8'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#EAE5DC] p-1">
          {(
            [
              { id: 'daily', label: `Daily (${dailyRows.length})` },
              { id: 'monthly', label: `Monthly (${stats.monthly.length})` },
              { id: 'blocks', label: `5-Hour Blocks (${stats.blocks.length})` },
              { id: 'sessions', label: `Sessions (${records.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white text-[#171614] shadow-xs'
                  : 'text-[#6B665E] hover:text-[#171614]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleHideCosts}
            className="min-h-[36px] rounded-xl border border-[#DCD7CE] bg-white px-3.5 py-1.5 text-xs font-medium text-[#171614] hover:bg-[#EFECE5] whitespace-nowrap"
          >
            {hideCosts ? 'Show API Value' : 'Hide API Value'}
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#171614] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2F2D29] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E2DDD4] bg-white">
        {tab === 'daily' && (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E8E4DC] bg-[#FAF8F4] text-[#6B665E]">
                <th className="px-5 py-3.5 font-medium">Date</th>
                <th className="px-5 py-3.5 text-right font-medium">Sessions</th>
                <th className="px-5 py-3.5 text-right font-medium">Input</th>
                <th className="px-5 py-3.5 text-right font-medium">Output</th>
                <th className="px-5 py-3.5 text-right font-medium">Cached</th>
                <th className="px-5 py-3.5 text-right font-medium">Total Tokens</th>
                {!hideCosts && <th className="px-5 py-3.5 text-right font-medium">API Value</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] font-mono tabular-nums">
              {dailyRows.slice(0, 60).map((d) => (
                <tr key={d.date} className="hover:bg-[#FAF8F4]">
                  <td className="px-5 py-3 text-[#171614]">{d.date}</td>
                  <td className="px-5 py-3 text-right text-[#6B665E]">{d.sessions}</td>
                  <td className="px-5 py-3 text-right text-[#57534E]">{formatCompactTokens(d.inputTokens)}</td>
                  <td className="px-5 py-3 text-right text-[#57534E]">{formatCompactTokens(d.outputTokens)}</td>
                  <td className="px-5 py-3 text-right text-[#126E4D]">{formatCompactTokens(d.cachedTokens)}</td>
                  <td className="px-5 py-3 text-right font-semibold text-[#171614]">{formatCompactTokens(d.totalTokens)}</td>
                  {!hideCosts && (
                    <td className="px-5 py-3 text-right text-[#57534E]">
                      {formatCurrencyUsd(d.costUsd)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'monthly' && (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E8E4DC] bg-[#FAF8F4] text-[#6B665E]">
                <th className="px-5 py-3.5 font-medium">Month</th>
                <th className="px-5 py-3.5 text-right font-medium">Sessions</th>
                <th className="px-5 py-3.5 text-right font-medium">Input</th>
                <th className="px-5 py-3.5 text-right font-medium">Output</th>
                <th className="px-5 py-3.5 text-right font-medium">Total Tokens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] font-mono tabular-nums">
              {stats.monthly.map((m) => (
                <tr key={m.monthIndex} className="hover:bg-[#FAF8F4]">
                  <td className="px-5 py-3 font-sans font-medium text-[#171614]">{m.label} 2026</td>
                  <td className="px-5 py-3 text-right text-[#6B665E]">{m.sessions}</td>
                  <td className="px-5 py-3 text-right text-[#57534E]">{formatCompactTokens(m.inputTokens)}</td>
                  <td className="px-5 py-3 text-right text-[#57534E]">{formatCompactTokens(m.outputTokens)}</td>
                  <td className="px-5 py-3 text-right font-semibold text-[#171614]">{formatCompactTokens(m.totalTokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'blocks' && (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E8E4DC] bg-[#FAF8F4] text-[#6B665E]">
                <th className="px-5 py-3.5 font-medium">5-Hour Window (UTC)</th>
                <th className="px-5 py-3.5 font-medium">Agents</th>
                <th className="px-5 py-3.5 text-right font-medium">Total Tokens</th>
                {!hideCosts && <th className="px-5 py-3.5 text-right font-medium">API Value</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] font-mono tabular-nums">
              {stats.blocks.slice(0, 60).map((b) => (
                <tr key={b.id} className="hover:bg-[#FAF8F4]">
                  <td className="px-5 py-3 text-[#171614]">
                    {b.windowStart.slice(0, 16).replace('T', ' ')}
                  </td>
                  <td className="px-5 py-3 font-sans text-[#57534E]">
                    {AGENT_CATALOG[b.primaryAgent].label}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-[#171614]">
                    {formatCompactTokens(b.totalTokens)}
                  </td>
                  {!hideCosts && (
                    <td className="px-5 py-3 text-right text-[#57534E]">
                      {formatCurrencyUsd(b.costUsd)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'sessions' && (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E8E4DC] bg-[#FAF8F4] text-[#6B665E]">
                <th className="px-5 py-3.5 font-medium">Date</th>
                <th className="px-5 py-3.5 font-medium">Agent</th>
                <th className="px-5 py-3.5 font-medium">Model</th>
                <th className="px-5 py-3.5 text-right font-medium">Tokens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5]">
              {sortedSessions.map((r) => (
                <tr key={r.id} className="hover:bg-[#FAF8F4]">
                  <td className="px-5 py-3 font-mono text-[#6B665E]">{r.timestamp.slice(0, 10)}</td>
                  <td className="px-5 py-3 font-medium text-[#171614]">{AGENT_CATALOG[r.agent].label}</td>
                  <td className="px-5 py-3 font-mono text-[#57534E]">{cleanModelDisplayName(r.model)}</td>
                  <td className="px-5 py-3 text-right font-mono font-semibold text-[#171614] tabular-nums">
                    {formatCompactTokens(r.inputTokens + r.outputTokens + r.reasoningTokens)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
