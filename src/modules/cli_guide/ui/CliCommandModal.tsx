import { useMemo, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { PROJECT_META } from '../../../core/config/projectMeta';
import { SCANNABLE_AGENTS } from '../../log_ingestion/logic/collectorScript';
import type { AgentId } from '../../../core/models/domain';

interface CliCommandModalProps {
  onClose: () => void;
  onGoToImport: () => void;
}

type CommandVariant = 'npx-latest' | 'github-direct' | 'json-only';

export function CliCommandModal({ onClose, onGoToImport }: CliCommandModalProps) {
  const [variant, setVariant] = useState<CommandVariant>('npx-latest');
  const [selectedAgents, setSelectedAgents] = useState<AgentId[]>(() =>
    SCANNABLE_AGENTS.map((a) => a.id)
  );
  const [copied, setCopied] = useState(false);

  const toggleAgent = (id: AgentId) => {
    setSelectedAgents((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((a) => a !== id);
      }
      return [...prev, id];
    });
  };

  const commandText = useMemo(() => {
    const agentArg =
      selectedAgents.length > 0 && selectedAgents.length < SCANNABLE_AGENTS.length
        ? ` --agents ${selectedAgents.join(',')}`
        : '';

    if (variant === 'npx-latest') {
      return `${PROJECT_META.npxPrimaryCommand}${agentArg}`;
    }
    if (variant === 'github-direct') {
      return `${PROJECT_META.npxGithubCommand}${agentArg}`;
    }
    return `${PROJECT_META.npxPrimaryCommand}${agentArg} --out my-2026-wrapped.json`;
  }, [variant, selectedAgents]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(commandText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cli-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#111114] p-6 text-[#FAFAFA] sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-zinc-400">
              One-Line Terminal Scan · macOS, Linux &amp; Windows
            </p>
            <h2
              id="cli-modal-title"
              className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl"
            >
              Scan your local coding agents
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close terminal instructions"
            className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-zinc-400">
          Run one command in your terminal to scan local session logs strictly read-only. Prompts,
          source code, and API keys are discarded in memory — only numeric token counts and dates
          are kept.
        </p>

        {/* Interactive command mode selector */}
        <div className="mt-6 flex flex-wrap items-center gap-1.5 rounded-lg bg-[#18181B] p-1">
          {(
            [
              { id: 'npx-latest', label: 'npx agentpass@latest' },
              { id: 'github-direct', label: 'GitHub Direct' },
              { id: 'json-only', label: 'Export JSON File' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setVariant(tab.id)}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                variant === tab.id
                  ? 'bg-[#FAFAFA] text-[#09090B]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Crisp terminal command box */}
        <div className="mt-4 flex items-start justify-between gap-3 rounded-xl bg-[#09090B] px-4 py-3.5">
          <code className="break-all font-mono text-sm leading-relaxed text-[#FAFAFA]">
            {commandText}
          </code>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#FF5526] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#E04419] whitespace-nowrap shrink-0"
          >
            {copied ? (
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

        {/* Interactive agent filter */}
        <div className="mt-5">
          <p className="text-xs text-zinc-400">
            Filter specific agents (all 7 scanned by default)
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {SCANNABLE_AGENTS.map((agent) => {
              const active = selectedAgents.includes(agent.id);
              return (
                <button
                  key={agent.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleAgent(agent.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-zinc-200 text-[#09090B]'
                      : 'bg-[#18181B] text-zinc-400 hover:text-white'
                  }`}
                >
                  {agent.shortName}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean 3-step summary without icons or borders */}
        <ol className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-3">
          <li>
            <p className="font-mono text-xs text-[#FF5526]">01</p>
            <p className="mt-1 text-sm font-medium text-white">Run in Terminal</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Requires Node 20+ (Node 22.5+ enables built-in SQLite for Antigravity and Cursor).
            </p>
          </li>
          <li>
            <p className="font-mono text-xs text-[#FF5526]">02</p>
            <p className="mt-1 text-sm font-medium text-white">Local-Only Audit</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Writes <span className="font-mono text-zinc-200">my-2026-wrapped.json</span> on your
              Desktop with masked workspace names.
            </p>
          </li>
          <li>
            <p className="font-mono text-xs text-[#FF5526]">03</p>
            <p className="mt-1 text-sm font-medium text-white">Open Your Wrapped</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Preview opens on <span className="font-mono text-zinc-200">127.0.0.1</span>, or drop
              the JSON file into Import anytime.
            </p>
          </li>
        </ol>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 pt-4">
          <a
            href={PROJECT_META.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-xs text-zinc-400 underline underline-offset-4 hover:text-white"
          >
            Inspect source on github.com/{PROJECT_META.githubSlug}
          </a>
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToImport();
            }}
            className="rounded-lg bg-[#1F1F24] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-700 whitespace-nowrap"
          >
            Drop JSON File Instead
          </button>
        </div>
      </div>
    </div>
  );
}
