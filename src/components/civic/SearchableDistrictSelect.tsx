import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import type { Language } from '../../types';
import {
  ODISHA_CIVIC_DISTRICTS,
  QUICK_SELECT_DISTRICTS,
  type DistrictGeoPreset,
} from '../../utils/civicTypes';

interface SearchableDistrictSelectProps {
  id: string;
  lang: Language;
  value: string;
  onChange: (districtName: string) => void;
}

export function SearchableDistrictSelect({
  id,
  lang,
  value,
  onChange,
}: SearchableDistrictSelectProps) {
  const isOr = lang === 'or';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedPreset = useMemo(
    () => ODISHA_CIVIC_DISTRICTS.find((d) => d.name === value) ?? null,
    [value]
  );

  const quickPresets = useMemo(
    () =>
      QUICK_SELECT_DISTRICTS.map((name) =>
        ODISHA_CIVIC_DISTRICTS.find((d) => d.name === name)
      ).filter((d): d is DistrictGeoPreset => Boolean(d)),
    []
  );

  const filteredDistricts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ODISHA_CIVIC_DISTRICTS;
    return ODISHA_CIVIC_DISTRICTS.filter((d) => {
      if (d.name.toLowerCase().includes(q)) return true;
      if (d.nameOr.includes(query.trim())) return true;
      if (d.aliases?.some((a) => a.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleSelect = (districtName: string) => {
    onChange(districtName);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 flex items-center justify-between gap-2 hover:border-slate-400 focus:outline-none focus:border-emerald-700 cursor-pointer"
      >
        <span className="truncate font-medium">
          {selectedPreset
            ? isOr
              ? `${selectedPreset.nameOr} (${selectedPreset.name})`
              : `${selectedPreset.name} (${selectedPreset.nameOr})`
            : value}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={isOr ? 'ଓଡ଼ିଶାର ୩୦ଟି ଜିଲ୍ଲା' : 'All 30 Odisha Districts'}
          className="absolute z-40 mt-1.5 w-full rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden"
        >
          {/* Search Input */}
          <div className="p-2.5 border-b border-slate-100 bg-slate-50/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isOr
                    ? 'ଜିଲ୍ଲା ଖୋଜନ୍ତୁ (ସୁବର୍ଣ୍ଣପୁର, ସମ୍ବଲପୁର...)'
                    : 'Search 30 districts (Subarnapur, Sambalpur...)'
                }
                className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={isOr ? 'ସଫା କରନ୍ତୁ' : 'Clear search'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
            {/* Quick Select at top when not searching */}
            {!query.trim() && quickPresets.length > 0 && (
              <div className="py-1.5">
                <p className="px-3 py-1 text-[11px] font-semibold text-slate-500">
                  {isOr ? 'ଦ୍ରୁତ ଚୟନ' : 'Quick Select'}
                </p>
                {quickPresets.map((item) => {
                  const isSelected = item.name === value;
                  return (
                    <button
                      key={`quick-${item.name}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelect(item.name)}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-50 text-emerald-950 font-bold'
                          : 'text-slate-900 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <span>
                        {item.name}{' '}
                        <span className="text-slate-500 font-normal">· {item.nameOr}</span>
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Alphabetical List of All 30 Odisha Districts */}
            <div className="py-1.5">
              <p className="px-3 py-1 text-[11px] font-semibold text-slate-500">
                {query.trim()
                  ? isOr
                    ? `ଫଳାଫଳ (${filteredDistricts.length})`
                    : `Matching Districts (${filteredDistricts.length})`
                  : isOr
                  ? 'ଓଡ଼ିଶାର ସମସ୍ତ ୩୦ ଜିଲ୍ଲା (A–Z)'
                  : 'All 30 Odisha Districts (A–Z)'}
              </p>

              {filteredDistricts.length === 0 ? (
                <p className="px-3 py-3 text-xs text-slate-500 text-center">
                  {isOr ? 'କୌଣସି ଜିଲ୍ଲା ମିଳିଲା ନାହିଁ।' : 'No matching district found.'}
                </p>
              ) : (
                filteredDistricts.map((item) => {
                  const isSelected = item.name === value;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelect(item.name)}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-50 text-emerald-950 font-bold'
                          : 'text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <span>
                        {item.name}{' '}
                        <span className="text-slate-500 font-normal">· {item.nameOr}</span>
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
