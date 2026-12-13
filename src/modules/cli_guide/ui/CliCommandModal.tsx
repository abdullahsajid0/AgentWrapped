import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { PROJECT_META } from '../../../core/config/projectMeta';
import { SCANNABLE_AGENTS } from '../../log_ingestion/logic/collectorScript';
import type { AgentId } from '../../../core/models/domain';
import { buildTailoredCliCommand } from '../../social_share';

interface CliCommandModalProps {
  onClose: () => void;
  onGoToImport: () => void;
}

export function CliCommandModal({ onClose, onGoToImport }: CliCommandModalProps) {
  const [source, setSource] = useState<'npx' | 'github'>('npx');
  const [jsonOnly, setJsonOnly] = useState(false);
  const [hideCosts, setHideCosts] = useState(false);
  const [selectedAgents, setSelectedAgents] = useState<AgentId[]>(() =>
    SCANNABLE_AGENTS.map((a) => a.id)
  );
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      dialog.showModal();
    }

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    // Progressive-enhancement light-dismiss fallback where <dialog closedby> is unsupported (e.g. Safari)
    let cleanupBackdrop: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) dialog.close();
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupBackdrop = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupBackdrop?.();
    };
  }, [onClose]);

  const toggleAgent = (id: AgentId) => {
    setSelectedAgents((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((a) => a !== id);
      }
      return [...prev, id];
    });
  };

  const commandText = useMemo(
    () =>
      buildTailoredCliCommand({
        source,
        selectedAgents,
        allAgentCount: SCANNABLE_AGENTS.length,
        jsonOnly,
        hideCosts,
      }),
    [source, selectedAgents, jsonOnly, hideCosts]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(commandText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be restricted
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="cli-modal-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-[#E2DDD4] bg-[#FAF8F4] p-0 text-[#171614] shadow-xl"
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#6B665E]">
              One-Line Terminal Scan · macOS, Linux &amp; Windows
            </p>
            <h1
              id="cli-modal-title"
              className="mt-1 font-display text-2xl font-bold tracking-tight text-[#171614] sm:text-3xl"
            >
              Scan your local coding agents
            </h1>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close terminal instructions"
            className="rounded-lg p-2 text-[#6B665E] transition-colors hover:bg-[#EAE5DC] hover:text-[#171614]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2.5 text-sm leading-relaxed text-[#57534E]">
          Select only the coding agents you use below. This command reads local logs strictly
          read-only, drops prompts and code in memory, and saves your summary file locally.
        </p>

        {/* Source & mode selector */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-[#EAE5DC] p-1">
            <button
              type="button"
              onClick={() => setSource('npx')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                source === 'npx'
                  ? 'bg-white text-[#171614] shadow-xs'
                  : 'text-[#6B665E] hover:text-[#171614]'
              }`}
            >
              npx @abdullahsajid0/agent-wrap@latest
            </button>
            <button
              type="button"
              onClick={() => setSource('github')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                source === 'github'
                  ? 'bg-white text-[#171614] shadow-xs'
                  : 'text-[#6B665E] hover:text-[#171614]'
              }`}
            >
              GitHub Direct
            </button>
          </div>

          <div className="flex items-center gap-4 text-xs text-[#57534E]">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={jsonOnly}
                onChange={(e) => setJsonOnly(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#1841C4]"
              />
              <span>Save JSON file</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={hideCosts}
                onChange={(e) => setHideCosts(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#1841C4]"
              />
              <span>Hide spend</span>
            </label>
          </div>
        </div>

        {/* Crisp terminal command box */}
        <div className="mt-4 flex items-start justify-between gap-3 rounded-xl bg-[#1C1B19] px-4 py-3.5 text-[#F7F5F0]">
          <code className="min-w-0 break-words font-mono text-sm leading-relaxed">
            {commandText}
          </code>
          <button
            type="button"
            autoFocus
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-[#F5B82E] px-4 py-1.5 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#E5A71D] whitespace-nowrap"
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

        {/* Agent filter */}
        <div className="mt-5">
          <p className="text-xs text-[#6B665E]">
            Agents to include (all 7 scanned by default)
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {SCANNABLE_AGENTS.map((agent) => {
              const active = selectedAgents.includes(agent.id);
              return (
                <button
                  key={agent.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleAgent(agent.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#171614] text-white'
                      : 'bg-[#ECE8DF] text-[#57534E] hover:text-[#171614]'
                  }`}
                >
                  {agent.shortName}
                </button>
              );
            })}
          </div>
        </div>

        {/* Simple 3 steps */}
        <ol className="mt-6 grid grid-cols-1 gap-4 border-t border-[#E2DDD4] pt-5 sm:grid-cols-3">
          <li>
            <p className="font-mono text-xs font-semibold text-[#1841C4]">01</p>
            <p className="mt-1 text-sm font-semibold text-[#171614]">Run in Terminal</p>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Requires Node 20+ (Node 22.5+ adds built-in SQLite for Antigravity &amp; Cursor).
            </p>
          </li>
          <li>
            <p className="font-mono text-xs font-semibold text-[#1841C4]">02</p>
            <p className="mt-1 text-sm font-semibold text-[#171614]">Local Audit</p>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Saves <span className="font-mono text-[#171614]">my-2026-wrapped.json</span> with
              masked workspace names.
            </p>
          </li>
          <li>
            <p className="font-mono text-xs font-semibold text-[#1841C4]">03</p>
            <p className="mt-1 text-sm font-semibold text-[#171614]">Export &amp; Share</p>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Download crisp PNG cards sized for TikTok, LinkedIn, or X.
            </p>
          </li>
        </ol>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <a
            href={PROJECT_META.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-xs text-[#57534E] underline underline-offset-4 hover:text-[#171614]"
          >
            View README &amp; source on GitHub
          </a>
          <button
            type="button"
            onClick={() => {
              dialogRef.current?.close();
              onGoToImport();
            }}
            className="rounded-xl border border-[#DCD7CE] bg-white px-4 py-2 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#EFECE5] whitespace-nowrap"
          >
            Upload File Instead
          </button>
        </div>
      </div>
    </dialog>
  );
}
