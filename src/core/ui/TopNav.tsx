import { FEATURE_FLAGS } from '../feature_flags';

export type AppTab = 'overview' | 'story' | 'import' | 'activity';

interface TopNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenCliModal: () => void;
}

export function TopNav({ activeTab, onSelectTab, onOpenCliModal }: TopNavProps) {
  const navItems: Array<{ id: AppTab; label: string; enabled: boolean }> = [
    { id: 'overview', label: 'Overview', enabled: true },
    { id: 'story', label: 'Story', enabled: FEATURE_FLAGS.ENABLE_WRAPPED_STORY },
    { id: 'import', label: 'Import', enabled: true },
    { id: 'activity', label: 'Activity', enabled: FEATURE_FLAGS.ENABLE_LEDGER_VIEW },
  ];

  const visibleItems = navItems.filter((item) => item.enabled);

  return (
    <header className="sticky top-0 z-30 bg-[#09090B]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-5 py-4 sm:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('overview')}
          className="font-display text-lg font-bold tracking-tight text-white transition-colors hover:text-zinc-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF5526] whitespace-nowrap shrink-0"
        >
          AgentWrapped
        </button>

        {/* Zone 2: 4 clean single-line text links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-8 md:flex">
          {visibleItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`py-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF5526] whitespace-nowrap shrink-0 ${
                  isActive ? 'text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary CTA opening the dedicated npx CLI modal */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenCliModal}
            className="min-h-[38px] rounded-lg bg-[#FF5526] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#E04419] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5526] whitespace-nowrap shrink-0 sm:text-sm"
          >
            Run npx Scan
          </button>
        </div>
      </div>

      {/* Compact single-row mobile tab bar */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center justify-around bg-[#111114] px-2 md:hidden"
      >
        {visibleItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[42px] px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive ? 'text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
