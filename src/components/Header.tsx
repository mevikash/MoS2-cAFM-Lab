import type { WorkspaceTab } from '../pipeline/types';

interface HeaderProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onExportCsv: () => void;
  canExport: boolean;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'ibw', label: 'IBW Studio' },
  { id: 'explorer', label: 'Explorer' },
  { id: 'registration', label: 'Registration' },
  { id: 'spectroscopy', label: 'Spectroscopy' },
  { id: 'physics', label: 'LDOS & Taxonomy' },
  { id: 'log_transfer', label: 'Log & Transfer' },
];

export function Header({ activeTab, onSelectTab, onExportCsv, canExport }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200/90">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single text wordmark */}
        <a
          href="#ibw"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('ibw');
          }}
          className="font-display text-base sm:text-lg font-extrabold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
        >
          MoS₂ cAFM Lab
        </a>

        {/* Zone 2: 5 concise single-line text links */}
        <nav
          aria-label="Primary workbench views"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-4 text-sm transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-blue-700 font-semibold'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-700"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onExportCsv}
            disabled={!canExport}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-950 rounded-md hover:bg-blue-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile workbench views"
        className="md:hidden border-t border-slate-100 px-3 overflow-x-auto flex items-center gap-4"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`py-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive
                  ? 'border-blue-700 text-blue-700 font-semibold'
                  : 'border-transparent text-slate-600'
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
