import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { PROJECT_META } from '../../../core/config/projectMeta';

interface CliQuickStartSectionProps {
  onOpenCliModal: () => void;
  onGoToImport: () => void;
}

export function CliQuickStartSection({
  onOpenCliModal,
  onGoToImport,
}: CliQuickStartSectionProps) {
  const [useGithub, setUseGithub] = useState(false);
  const [copied, setCopied] = useState(false);

  const cmd = useGithub ? PROJECT_META.npxGithubCommand : PROJECT_META.npxPrimaryCommand;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore restricted clipboard
    }
  };

  return (
    <section
      aria-labelledby="cli-quickstart-heading"
      className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20"
    >
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
        {/* Left 5 Cols: Editorial Explanation */}
        <div className="lg:col-span-5">
          <p className="text-xs font-medium text-zinc-400">
            Zero-Upload Terminal Scanner
          </p>
          <h2
            id="cli-quickstart-heading"
            className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl"
          >
            Generate yours in one line.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            Skip manual uploads. Run one read-only command from your terminal to scan Claude Code,
            Codex CLI, Google Antigravity, Cursor, Gemini CLI, Windsurf, and OpenCode locally —
            your code and prompts never leave your machine.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onOpenCliModal}
              className="rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-zinc-200 whitespace-nowrap"
            >
              Customize Flags &amp; Agents
            </button>
            <button
              type="button"
              onClick={onGoToImport}
              className="text-xs font-medium text-zinc-300 underline underline-offset-4 transition-colors hover:text-white whitespace-nowrap"
            >
              Or drag &amp; drop a folder
            </button>
          </div>
        </div>

        {/* Right 7 Cols: Clean Terminal Card */}
        <div className="rounded-2xl bg-[#111114] p-6 sm:p-8 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-zinc-400">
              Terminal · macOS, Linux, Windows
            </span>
            <div className="flex items-center gap-1 rounded-lg bg-[#18181B] p-1">
              <button
                type="button"
                onClick={() => setUseGithub(false)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  !useGithub ? 'bg-white text-[#09090B]' : 'text-zinc-400 hover:text-white'
                }`}
              >
                npx
              </button>
              <button
                type="button"
                onClick={() => setUseGithub(true)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  useGithub ? 'bg-white text-[#09090B]' : 'text-zinc-400 hover:text-white'
                }`}
              >
                GitHub Mirror
              </button>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-[#09090B] px-4 py-4">
            <code className="overflow-x-auto whitespace-nowrap font-mono text-sm text-white sm:text-base">
              {cmd}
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

          <dl className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div>
              <dt className="font-mono text-xs text-zinc-500">01 · Read-Only</dt>
              <dd className="mt-1 text-xs leading-relaxed text-zinc-300">
                Opens JSONL and SQLite logs read-only without modifying agent state.
              </dd>
            </div>
            <div>
              <dt className="font-mono text-xs text-zinc-500">02 · Masked by Default</dt>
              <dd className="mt-1 text-xs leading-relaxed text-zinc-300">
                Project paths become Project A, Project B; prompts are dropped immediately.
              </dd>
            </div>
            <div>
              <dt className="font-mono text-xs text-zinc-500">03 · Instant Preview</dt>
              <dd className="mt-1 text-xs leading-relaxed text-zinc-300">
                Saves <span className="font-mono text-white">my-2026-wrapped.json</span> and opens
                on <span className="font-mono text-white">127.0.0.1</span>.
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
