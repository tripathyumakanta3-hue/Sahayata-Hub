import type { LucideIcon } from 'lucide-react';

export interface SubTabGridItem<T extends string = string> {
  id: T;
  label: string;
  subtitle?: string;
  icon: LucideIcon;
  imageUrl?: string;
  /** Tailwind classes for the distinct icon medallion when inactive (e.g. 'bg-emerald-600 text-white') */
  iconBg: string;
  /** Optional accent ring/border when active */
  activeCardClass?: string;
  /** Optional compact count/status indicator rendered cleanly next to icon */
  badge?: string | number;
}

interface SubTabGridProps<T extends string> {
  items: SubTabGridItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  ariaLabel: string;
  /** Optional custom grid column classes; auto-selected cleanly based on items.length if omitted */
  columnsClass?: string;
  /** Compact density for nested sub-tab grids (like Track Student inside Teacher Portal) */
  compact?: boolean;
}

function getDefaultColumnsClass(count: number): string {
  if (count <= 2) return 'grid-cols-2 gap-3 sm:gap-3.5';
  if (count === 3) return 'grid-cols-3 gap-2.5 sm:gap-3.5';
  if (count === 4) return 'grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3';
  if (count === 5) return 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3';
  if (count === 6) return 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3';
  return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3';
}

export function SubTabGrid<T extends string>({
  items,
  activeId,
  onSelect,
  ariaLabel,
  columnsClass,
  compact = false,
}: SubTabGridProps<T>) {
  const gridCols = columnsClass ?? getDefaultColumnsClass(items.length);

  return (
    <div role="tablist" aria-label={ariaLabel} className={`grid ${gridCols}`}>
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = item.id === activeId;
        const activeStyle =
          item.activeCardClass ??
          'bg-slate-950 text-white border-slate-950 shadow-md shadow-slate-950/15 ring-1 ring-slate-950';

        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(item.id)}
            className={`app-tactile group relative flex flex-col items-center justify-center text-center rounded-3xl border transition-all active:scale-[0.97] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              compact
                ? 'px-3 py-3.5 sm:px-3.5 sm:py-4 min-h-[104px]'
                : 'px-3.5 py-4 sm:px-4 sm:py-5 min-h-[124px] sm:min-h-[132px]'
            } ${
              isActive
                ? activeStyle
                : 'bg-slate-50/70 text-slate-950 border-slate-200/90 shadow-xs hover:border-slate-300 hover:shadow-md hover:bg-white'
            }`}
          >
            {/* Active top indicator bar */}
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-1 rounded-b-full bg-emerald-400"
              />
            )}

            {/* Distinct High-Resolution Icon Medallion or Descriptive Image */}
            <div className="relative mb-2.5">
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt=""
                  aria-hidden="true"
                  className={`${
                    compact ? 'w-11 h-11 sm:w-12 sm:h-12' : 'w-12 h-12 sm:w-14 sm:h-14'
                  } rounded-2xl object-cover shadow-sm ring-1 ${
                    isActive ? 'ring-white/30' : 'ring-slate-200'
                  }`}
                />
              ) : (
                <span
                  className={`${
                    compact ? 'w-11 h-11 sm:w-12 sm:h-12' : 'w-12 h-12 sm:w-14 sm:h-14'
                  } rounded-2xl inline-flex items-center justify-center shadow-sm transition-transform duration-200 group-hover:scale-105 ${
                    item.iconBg
                  } ${isActive ? 'ring-2 ring-white/30' : ''}`}
                >
                  <Icon
                    className={compact ? 'w-5 h-5 sm:w-6 sm:h-6' : 'w-6 h-6 sm:w-7 sm:h-7'}
                    strokeWidth={2.2}
                    fill="currentColor"
                    fillOpacity={0.18}
                  />
                </span>
              )}

              {item.badge !== undefined && item.badge !== '' && item.badge !== 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold font-mono-tabular inline-flex items-center justify-center shadow-sm ring-2 ring-white">
                  {item.badge}
                </span>
              )}
            </div>

            {/* Clear Bold Text Label */}
            <span
              className={`block ${
                compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-[15px]'
              } font-extrabold leading-tight tracking-tight ${
                isActive ? 'text-white' : 'text-slate-950'
              }`}
            >
              {item.label}
            </span>

            {/* Crisp 2-3 word caption visible across mobile and desktop */}
            {item.subtitle && (
              <span
                className={`block text-[11px] sm:text-xs font-medium leading-snug mt-1 line-clamp-1 max-w-full ${
                  isActive ? 'text-white/80' : 'text-slate-600'
                }`}
              >
                {item.subtitle}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
