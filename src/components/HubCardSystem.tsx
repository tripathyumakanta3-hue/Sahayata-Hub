import type { ReactNode } from 'react';
import { ChevronRight, type LucideIcon } from 'lucide-react';

export interface HubToolDefinition<T extends string = string> {
  id: T;
  label: string;
  desc: string;
  icon: LucideIcon;
  /** Solid high-contrast Tailwind classes for the color-coded icon medallion */
  iconBg: string;
  /** Optional specialized accented card styling for flagship core AI tools (e.g. AI Doubt Solver) */
  featured?: boolean;
  /** Optional short label displayed inside a featured card */
  featuredTag?: string;
}

export interface HubCategoryDefinition<T extends string = string> {
  id: string;
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  /** Color-coded icon medallion in the category header */
  accentIcon: string;
  /** Subtle tinted header background + bottom hairline */
  accentHeader: string;
  tools: HubToolDefinition<T>[];
}

interface HubCategoryColumnCardProps<T extends string> {
  category: HubCategoryDefinition<T>;
  headingId: string;
  onSelectTool: (id: T) => void;
}

/**
 * Standardized category column container shared identically across Student Hub & Teacher Hub.
 * Enforces uniform geometry (rounded-3xl), consistent padding (p-3.5), hairline borders,
 * color-coded headers, and consistent card height (min-h-[76px]) for every tool row.
 */
export function HubCategoryColumnCard<T extends string>({
  category,
  headingId,
  onSelectTool,
}: HubCategoryColumnCardProps<T>) {
  const CategoryIcon = category.icon;

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col rounded-3xl liquid-glass-elevated overflow-hidden"
    >
      {/* Standardized Category Header */}
      <div
        className={`px-4 py-3.5 border-b flex items-center justify-between gap-3 ${category.accentHeader}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 shadow-xs ${category.accentIcon}`}
          >
            <CategoryIcon className="w-4.5 h-4.5" strokeWidth={2.3} />
          </span>
          <div className="min-w-0">
            <h3
              id={headingId}
              className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white leading-tight truncate"
            >
              {category.title}
            </h3>
            {category.subtitle && (
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                {category.subtitle}
              </p>
            )}
          </div>
        </div>
        <span className="text-xs font-mono tabular-nums font-extrabold text-slate-600 dark:text-slate-300 shrink-0">
          {category.tools.length}
        </span>
      </div>

      {/* Standardized Tool Card List */}
      <div className="p-3 sm:p-3.5 space-y-2.5 flex-1">
        {category.tools.map((tool) => {
          const ToolIcon = tool.icon;

          if (tool.featured) {
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onSelectTool(tool.id)}
                className="app-tactile group w-full text-left rounded-2xl border border-teal-500/40 bg-gradient-to-br from-[#0b4f5a] via-[#0e6b62] to-[#0f3f52] text-white p-3.5 sm:p-4 flex items-center gap-3.5 shadow-md shadow-teal-950/20 hover:brightness-110 active:scale-[0.985] transition cursor-pointer min-h-[80px]"
              >
                <span className="w-11 h-11 rounded-2xl bg-white/18 border border-white/25 text-white inline-flex items-center justify-center shrink-0 shadow-xs transition-transform duration-200 group-hover:scale-105">
                  <ToolIcon className="w-5 h-5" strokeWidth={2.3} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <p className="text-sm sm:text-[15px] font-extrabold leading-tight text-white truncate">
                      {tool.label}
                    </p>
                    {tool.featuredTag && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-teal-100 shrink-0">
                        · {tool.featuredTag}
                      </span>
                    )}
                  </div>
                  {tool.desc && (
                    <p className="text-xs font-medium leading-snug mt-0.5 text-teal-100/90 truncate">
                      {tool.desc}
                    </p>
                  )}
                </div>
                <ChevronRight className="w-4 h-4 text-teal-200 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </button>
            );
          }

          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              className="app-tactile group w-full text-left rounded-2xl border border-white/80 dark:border-white/12 bg-white/80 dark:bg-slate-800/70 hover:bg-white dark:hover:bg-slate-800 hover:border-teal-600/35 p-3.5 sm:p-4 flex items-center gap-3.5 shadow-xs hover:shadow-md active:scale-[0.985] transition cursor-pointer min-h-[76px]"
            >
              <span
                className={`w-11 h-11 rounded-2xl inline-flex items-center justify-center shrink-0 shadow-xs transition-transform duration-200 group-hover:scale-105 ${tool.iconBg}`}
              >
                <ToolIcon className="w-5 h-5" strokeWidth={2.2} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm sm:text-[15px] font-extrabold leading-tight text-slate-950 dark:text-white truncate">
                  {tool.label}
                </p>
                {tool.desc && (
                  <p className="text-xs font-medium leading-snug mt-0.5 text-slate-600 dark:text-slate-300 truncate">
                    {tool.desc}
                  </p>
                )}
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-700 dark:group-hover:text-teal-300 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </button>
          );
        })}
      </div>
    </section>
  );
}

interface HubHeaderCardProps {
  icon: LucideIcon;
  iconBg: string;
  title: string;
  subtitle: string;
  rightSlot?: ReactNode;
}

/**
 * Standardized Hub Top Banner shared identically between Student Hub & Teacher Hub.
 */
export function HubHeaderCard({
  icon: Icon,
  iconBg,
  title,
  subtitle,
  rightSlot,
}: HubHeaderCardProps) {
  return (
    <div className="rounded-3xl liquid-glass-elevated px-4 sm:px-6 py-4 sm:py-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3.5 min-w-0">
        <span
          className={`w-12 h-12 rounded-2xl inline-flex items-center justify-center shrink-0 shadow-sm ${iconBg}`}
        >
          <Icon className="w-6 h-6" strokeWidth={2.2} />
        </span>
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-tight truncate">
            {title}
          </h2>
          <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums truncate">
            {subtitle}
          </p>
        </div>
      </div>
      {rightSlot}
    </div>
  );
}
