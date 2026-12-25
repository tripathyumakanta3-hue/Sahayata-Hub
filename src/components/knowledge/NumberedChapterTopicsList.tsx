import { Loader2, Lock } from 'lucide-react';
import {
  cleanDisplayChapterTitle,
  cleanTopicList,
  resolveChapterNumber,
} from '../../utils/chapterDisplay';
import { hasOdiaScript } from '../../utils/odiaPdfEncoding';

export interface NumberedChapterItem {
  id: string;
  chapterNumber: number;
  chapter_number?: number;
  chapter_title?: string;
  titleEn: string;
  titleOr?: string;
  topics: string[];
  pageRange?: string;
  ingestionStatus?: 'READY' | 'PENDING' | 'INDEXING' | 'PARTIAL' | 'QUEUED_QUOTA_PAUSED' | 'ERROR';
  isPartial?: boolean;
  locked?: boolean;
  topicsIndexed?: boolean;
}

interface NumberedChapterTopicsListProps {
  chapters: NumberedChapterItem[];
  isOr: boolean;
  heading?: string;
  selectedChapterId?: string;
  selectedTopic?: string;
  onSelectChapter?: (chapter: NumberedChapterItem) => void;
  onSelectTopic?: (chapter: NumberedChapterItem, topic: string) => void;
  maxHeightClass?: string;
  compact?: boolean;
}

function getStatusBadge(
  status: NumberedChapterItem['ingestionStatus'],
  isPartial: boolean | undefined,
  locked: boolean | undefined,
  isOr: boolean
): { label: string; className: string; spin?: boolean; lock?: boolean } | null {
  if (locked) {
    return {
      label: isOr ? 'ସୁରକ୍ଷିତ' : 'LOCKED',
      className: 'border-emerald-200 bg-emerald-50 text-emerald-900',
      lock: true,
    };
  }
  if (status === 'INDEXING') {
    return {
      label: isOr ? 'ଇଣ୍ଡେକ୍ସିଂ' : 'INDEXING',
      className: 'border-sky-200 bg-sky-50 text-sky-900',
      spin: true,
    };
  }
  if (status === 'PARTIAL' || isPartial) {
    return {
      label: isOr ? 'ଆଂଶିକ ସଂରକ୍ଷିତ' : 'PARTIAL',
      className: 'border-amber-300 bg-amber-50 text-amber-950',
    };
  }
  if (status === 'QUEUED_QUOTA_PAUSED') {
    return {
      label: isOr ? 'ବିରତି' : 'PAUSED',
      className: 'border-amber-200 bg-amber-50 text-amber-900',
    };
  }
  return null;
}

export function NumberedChapterTopicsList({
  chapters,
  isOr,
  heading,
  selectedChapterId,
  selectedTopic,
  onSelectChapter,
  onSelectTopic,
  maxHeightClass = 'max-h-72',
  compact = false,
}: NumberedChapterTopicsListProps) {
  if (chapters.length === 0) return null;

  const sorted = [...chapters].sort(
    (a, b) =>
      resolveChapterNumber(a.chapter_number ?? a.chapterNumber, 9999) -
      resolveChapterNumber(b.chapter_number ?? b.chapterNumber, 9999)
  );
  const interactiveChapter = Boolean(onSelectChapter);
  const interactiveTopic = Boolean(onSelectTopic);
  const hasAnyPartial = sorted.some((c) => c.isPartial || c.ingestionStatus === 'PARTIAL');
  const lockedCount = sorted.filter((c) => c.locked).length;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
      {(heading || hasAnyPartial || lockedCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-200 bg-white">
          {heading && (
            <p className="text-xs font-bold text-slate-800 font-odia leading-relaxed">{heading}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {lockedCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                <Lock className="w-3 h-3" />
                {isOr
                  ? `${lockedCount}/${sorted.length} ଅଧ୍ୟାୟ ସୁରକ୍ଷିତ`
                  : `${lockedCount}/${sorted.length} locked`}
              </span>
            )}
            {hasAnyPartial && (
              <p className="text-[11px] font-semibold text-amber-900 font-odia">
                {isOr
                  ? 'ଆଂଶିକ ଇଣ୍ଡେକ୍ସିଂ: ମିଳିଥିବା ସମସ୍ତ ଅଧ୍ୟାୟ ଓ ଟପିକ୍ ସୁରକ୍ଷିତ ଅଛି'
                  : 'Partial index preserved — all extracted chapters & topics remain available'}
              </p>
            )}
          </div>
        </div>
      )}

      <ol
        className={`divide-y divide-slate-200 overflow-y-auto ${maxHeightClass}`}
        aria-label={heading || (isOr ? 'ଅଧ୍ୟାୟ ଓ ଟପିକ୍ ତାଲିକା' : 'Numbered chapter and topic list')}
      >
        {sorted.map((ch, idx) => {
          const num = resolveChapterNumber(ch.chapter_number ?? ch.chapterNumber, idx);
          const rawPreferred = isOr
            ? ch.titleOr || ch.chapter_title || ch.titleEn
            : ch.chapter_title || ch.titleEn || ch.titleOr;
          const displayTitle =
            cleanDisplayChapterTitle(rawPreferred) ||
            cleanDisplayChapterTitle(ch.titleEn) ||
            cleanDisplayChapterTitle(ch.titleOr) ||
            `Chapter ${num}`;
          const isOdiaTitle = hasOdiaScript(displayTitle);
          const isSelectedCh = Boolean(selectedChapterId && selectedChapterId === ch.id);
          const badge = getStatusBadge(ch.ingestionStatus, ch.isPartial, ch.locked, isOr);
          const cleanTopics = cleanTopicList(ch.topics);

          return (
            <li
              key={ch.id || `${num}-${displayTitle}`}
              className={`transition-colors ${
                compact ? 'px-3 py-2.5' : 'px-3.5 py-3'
              } ${isSelectedCh ? 'bg-emerald-50/80' : 'bg-white hover:bg-slate-50/70'}`}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={`mt-0.5 inline-flex items-center justify-center rounded-md text-[11px] font-bold font-mono-tabular shrink-0 ${
                    compact ? 'w-5 h-5' : 'w-6 h-6'
                  } ${
                    isSelectedCh
                      ? 'bg-emerald-800 text-white'
                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                  }`}
                >
                  {num}
                </span>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {interactiveChapter ? (
                      <button
                        type="button"
                        lang={isOdiaTitle ? 'or' : undefined}
                        onClick={() => onSelectChapter?.(ch)}
                        className={`text-left font-bold cursor-pointer hover:underline font-odia leading-relaxed break-words ${
                          compact ? 'text-xs sm:text-[13px]' : 'text-xs sm:text-sm'
                        } ${isSelectedCh ? 'text-emerald-950' : 'text-slate-900'}`}
                      >
                        {num}. {displayTitle}
                      </button>
                    ) : (
                      <p
                        lang={isOdiaTitle ? 'or' : undefined}
                        className={`font-bold font-odia leading-relaxed break-words ${
                          compact ? 'text-xs sm:text-[13px]' : 'text-xs sm:text-sm'
                        } ${isSelectedCh ? 'text-emerald-950' : 'text-slate-900'}`}
                      >
                        {num}. {displayTitle}
                      </p>
                    )}

                    {ch.pageRange && (
                      <span className="text-[10px] font-medium text-slate-500 font-mono-tabular">
                        pp. {ch.pageRange}
                      </span>
                    )}

                    {badge && (
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide shrink-0 ${badge.className}`}
                      >
                        {badge.spin && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
                        {badge.lock && <Lock className="w-2.5 h-2.5" />}
                        {badge.label}
                      </span>
                    )}
                  </div>

                  {cleanTopics.length > 0 && (
                    <ul
                      className={
                        isSelectedCh
                          ? 'space-y-1 pl-1 border-l-2 border-emerald-300'
                          : 'flex flex-wrap gap-1.5'
                      }
                    >
                      {cleanTopics.map((topic, tIdx) => {
                        const isOdiaTopic = hasOdiaScript(topic);
                        const isSelectedTopic = Boolean(
                          isSelectedCh && selectedTopic && selectedTopic === topic
                        );
                        if (isSelectedCh) {
                          return (
                            <li key={`${ch.id}-t-${tIdx}-${topic}`}>
                              {interactiveTopic ? (
                                <button
                                  type="button"
                                  lang={isOdiaTopic ? 'or' : undefined}
                                  onClick={() => onSelectTopic?.(ch, topic)}
                                  className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-medium text-left font-odia leading-relaxed break-words transition-colors cursor-pointer ${
                                    isSelectedTopic
                                      ? 'border-emerald-800 bg-emerald-800 text-white'
                                      : 'border-emerald-200 bg-white text-slate-800 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-950'
                                  }`}
                                >
                                  <span className="opacity-65 font-mono-tabular mr-1.5">
                                    {num}.{tIdx + 1}
                                  </span>
                                  {topic}
                                </button>
                              ) : (
                                <div
                                  lang={isOdiaTopic ? 'or' : undefined}
                                  className="rounded-md border border-emerald-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 font-odia leading-relaxed break-words"
                                >
                                  <span className="text-slate-400 font-mono-tabular mr-1.5">
                                    {num}.{tIdx + 1}
                                  </span>
                                  {topic}
                                </div>
                              )}
                            </li>
                          );
                        }
                        if (interactiveTopic) {
                          return (
                            <li key={`${ch.id}-t-${tIdx}-${topic}`}>
                              <button
                                type="button"
                                lang={isOdiaTopic ? 'or' : undefined}
                                onClick={() => onSelectTopic?.(ch, topic)}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-left font-odia leading-relaxed break-words text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-950 transition-colors cursor-pointer"
                              >
                                {topic}
                              </button>
                            </li>
                          );
                        }
                        return (
                          <li
                            key={`${ch.id}-t-${tIdx}-${topic}`}
                            lang={isOdiaTopic ? 'or' : undefined}
                            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium font-odia leading-relaxed break-words text-slate-700"
                          >
                            {topic}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
