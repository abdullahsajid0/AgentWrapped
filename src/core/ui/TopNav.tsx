import { FEATURE_FLAGS } from '../feature_flags';

export type AppTab = 'passport' | 'wrapped' | 'import' | 'ledger';

interface TopNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenExport: () => void;
}

export function TopNav({ activeTab, onSelectTab, onOpenExport }: TopNavProps) {
  const navItems: Array<{ id: AppTab; label: string; enabled: boolean }> = [
    { id: 'passport', label: 'Passport', enabled: true },
    { id: 'wrapped', label: 'Wrapped', enabled: FEATURE_FLAGS.ENABLE_WRAPPED_STORY },
    { id: 'import', label: 'Add Data', enabled: true },
    { id: 'ledger', label: 'Ledger', enabled: FEATURE_FLAGS.ENABLE_LEDGER_VIEW },
  ];

  const visibleItems = navItems.filter((item) => item.enabled);

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-[#F7F4EE]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 sm:gap-8 sm:px-6 sm:py-3.5 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('passport')}
          className="font-serif text-lg font-semibold tracking-tight text-[#181715] transition-colors hover:text-[#1B365D] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B365D] whitespace-nowrap shrink-0 sm:text-xl"
        >
          AgentPass 2026
        </button>

        {/* Zone 2: 4 clean single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
          {visibleItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B365D] whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[#181715]'
                    : 'text-stone-600 hover:text-[#181715]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-[#1B365D]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary CTA */}
        <div className="flex items-center shrink-0">
          {FEATURE_FLAGS.ENABLE_PASSPORT_EXPORT && (
            <button
              type="button"
              onClick={onOpenExport}
              className="rounded-md bg-[#1B365D] px-4 py-2 text-xs font-semibold text-[#F7F4EE] transition-colors hover:bg-[#122644] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D] whitespace-nowrap shrink-0 sm:text-sm"
            >
              Export Passport
            </button>
          )}
        </div>
      </div>

      {/* Compact single-row mobile tab bar (keeps sticky height compact) */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center justify-around border-t border-stone-200/80 px-2 md:hidden"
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
                isActive
                  ? 'border-b-2 border-[#1B365D] text-[#181715]'
                  : 'text-stone-600 hover:text-[#181715]'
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
