import { FEATURE_FLAGS } from '../feature_flags';
import { PROJECT_META } from '../config/projectMeta';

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

        {/* Zone 3: GitHub repo link + primary CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href={PROJECT_META.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View AgentWrapped on GitHub"
            title={PROJECT_META.githubSlug}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-stone-300 bg-white/80 px-2.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-500 hover:text-[#181715] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D] whitespace-nowrap shrink-0"
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              className="h-4 w-4 shrink-0"
            >
              <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11.02 11.02 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.07.78 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
            </svg>
            <span className="hidden sm:inline">GitHub</span>
          </a>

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
