import { SlidersHorizontal, ArrowLeft } from 'lucide-react';

export type AppTab = 'overview' | 'story' | 'import';

interface TopNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenCliModal: () => void;
}

export function TopNav({ activeTab, onSelectTab }: TopNavProps) {
  const isAdvanced = activeTab === 'import';

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2DDD4] bg-[#F7F5F0]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 py-3.5 sm:px-8">
        {/* Zone 1: Editorial wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('overview')}
          className="font-display text-xl font-extrabold tracking-tight text-[#171614] whitespace-nowrap shrink-0"
        >
          AgentWrapped
        </button>

        {/* Zone 2: Minimal 2-item navigation */}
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
                ? 'border-b-2 border-[#1841C4] text-[#171614]'
                : 'text-[#6B665E] hover:text-[#171614]'
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('story')}
            aria-current={activeTab === 'story' ? 'page' : undefined}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'story'
                ? 'border-b-2 border-[#1841C4] text-[#171614]'
                : 'text-[#6B665E] hover:text-[#171614]'
            }`}
          >
            Story
          </button>
        </nav>

        {/* Zone 3: Quiet Advanced View toggle */}
        <div className="flex items-center shrink-0">
          {isAdvanced ? (
            <button
              type="button"
              onClick={() => onSelectTab('overview')}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#171614] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#2F2D29] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Home</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectTab('import')}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#DCD7CE] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#6B665E]" aria-hidden="true" />
              <span>Advanced View</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
