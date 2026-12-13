import { ArrowLeft, SlidersHorizontal, Terminal } from 'lucide-react';
import { PROJECT_META } from '../config/projectMeta';

export type AppTab = 'overview' | 'story' | 'import';

interface TopNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenCliModal: () => void;
}

export function TopNav({ activeTab, onSelectTab, onOpenCliModal }: TopNavProps) {
  const isLogsView = activeTab === 'import';

  return (
    <header className="sticky top-0 z-40 border-b border-[#EAEAEA] bg-[#FAFAFA]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:gap-6 sm:px-8">
        {/* Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('overview')}
          className="inline-flex shrink-0 items-center gap-2 text-[17px] font-bold tracking-[-0.03em] text-[#111111] whitespace-nowrap"
        >
          <span>AgentWrapped</span>
          <span className="hidden rounded-md bg-[#EFEFEF] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#525252] sm:inline">
            2026
          </span>
        </button>

        {/* Minimal 2-item navigation */}
        <nav
          className="flex items-center gap-6 text-sm font-medium"
          aria-label="Primary navigation"
        >
          <button
            type="button"
            onClick={() => onSelectTab('overview')}
            aria-current={activeTab === 'overview' ? 'page' : undefined}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'overview'
                ? 'border-b-2 border-[#111111] text-[#111111]'
                : 'text-[#737373] hover:text-[#111111]'
            }`}
          >
            Studio
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('story')}
            aria-current={activeTab === 'story' ? 'page' : undefined}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'story'
                ? 'border-b-2 border-[#111111] text-[#111111]'
                : 'text-[#737373] hover:text-[#111111]'
            }`}
          >
            8-Slide Story
          </button>
        </nav>

        {/* Quiet right utility actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCliModal}
            className="hidden min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-white px-3 py-1.5 text-xs font-medium text-[#111111] transition-colors hover:bg-[#F5F5F5] whitespace-nowrap sm:inline-flex"
          >
            <Terminal className="h-3.5 w-3.5 text-[#1841C4]" aria-hidden="true" />
            <span>CLI</span>
          </button>

          {isLogsView ? (
            <button
              type="button"
              onClick={() => onSelectTab('overview')}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#262626] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Studio</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectTab('import')}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-white px-3 py-1.5 text-xs font-medium text-[#525252] transition-colors hover:bg-[#F5F5F5] hover:text-[#111111] whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Logs</span>
            </button>
          )}

          <a
            href={PROJECT_META.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View AgentWrapped on GitHub"
            title="GitHub Repository"
            className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border border-[#E5E5E5] bg-white text-[#525252] transition-colors hover:bg-[#F5F5F5] hover:text-[#111111]"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
            </svg>
          </a>
        </div>
      </div>
    </header>
  );
}
