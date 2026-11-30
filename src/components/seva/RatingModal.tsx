import { useEffect, useState } from 'react';
import { Award, ShieldCheck, Star, X } from 'lucide-react';
import type { Language } from '../../types';
import { getRoleLabel, type PendingRatingItem, type UserRole } from '../../utils/rojgarStorage';

interface RatingModalProps {
  lang: Language;
  pendingItem: PendingRatingItem | null;
  onClose: () => void;
  onSubmit: (payload: {
    rating: number;
    tags: string[];
    comment: string;
  }) => void;
}

const FEEDBACK_TAGS: Record<UserRole, Array<{ id: string; en: string; or: string }>> = {
  farmer: [
    { id: 'Prompt Pay', en: 'Prompt Pay', or: 'ସମୟରେ ଟଙ୍କା' },
    { id: 'Fair Wage', en: 'Fair Wage', or: 'ଉଚିତ୍ ମଜୁରୀ' },
    { id: 'Clear Work', en: 'Clear Instructions', or: 'ସ୍ପଷ୍ଟ କାମ' },
    { id: 'Trusted Farmer', en: 'Trusted Farmer', or: 'ବିଶ୍ୱସ୍ତ ଚାଷୀ' },
  ],
  laborer: [
    { id: 'On Time', en: 'On Time', or: 'ସମୟାନୁବର୍ତ୍ତୀ' },
    { id: 'Skilled Work', en: 'Skilled Work', or: 'ଦକ୍ଷ କାମ' },
    { id: 'Hardworking', en: 'Hardworking', or: 'ପରିଶ୍ରମୀ' },
    { id: 'Reliable Crew', en: 'Reliable Crew', or: 'ବିଶ୍ୱସ୍ତ ଦଳ' },
  ],
  equipment_owner: [
    { id: 'Clean Machine', en: 'Well-Maintained', or: 'ଭଲ ଯନ୍ତ୍ର' },
    { id: 'On Time', en: 'Reached On Time', or: 'ସମୟରେ ପହଞ୍ଚିଲେ' },
    { id: 'Skilled Operator', en: 'Skilled Driver', or: 'ଦକ୍ଷ ଡ୍ରାଇଭର' },
    { id: 'Fair Rates', en: 'Fair Rates', or: 'ଉଚିତ୍ ଭଡ଼ା' },
  ],
};

export function RatingModal({ lang, pendingItem, onClose, onSubmit }: RatingModalProps) {
  const isOr = lang === 'or';
  const [rating, setRating] = useState<number>(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState<string>('');

  useEffect(() => {
    if (!pendingItem) return;
    setRating(5);
    setSelectedTags([]);
    setComment('');
  }, [pendingItem]);

  if (!pendingItem) return null;

  const tags = FEEDBACK_TAGS[pendingItem.targetRole] ?? FEEDBACK_TAGS.farmer;

  const toggleTag = (id: string) => {
    setSelectedTags((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      rating,
      tags: selectedTags.length > 0 ? selectedTags : [tags[0].id],
      comment:
        comment.trim() ||
        (isOr
          ? 'ସମ୍ପୂର୍ଣ୍ଣ ସନ୍ତୋଷଜନକ ଓ ବିଶ୍ୱସ୍ତ ଅଭିଜ୍ଞତା।'
          : 'Smooth, reliable and verified community experience.'),
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isOr ? 'ପାରସ୍ପରିକ ରେଟିଂ ଦିଅନ୍ତୁ' : 'Submit mutual community rating'}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4 app-backdrop-enter"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-5 app-sheet-enter pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-900 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800">
                {isOr ? 'ପାରସ୍ପରିକ ବିଶ୍ୱାସ ରେଟିଂ' : 'Verified Mutual Rating'}
              </p>
              <h2 className="text-lg font-extrabold text-slate-950 truncate">
                {pendingItem.targetUserName}
              </h2>
              <p className="text-xs font-semibold text-slate-600 truncate">
                {getRoleLabel(pendingItem.targetRole, lang)} · {pendingItem.engagementTitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
            className="app-tactile w-10 h-10 rounded-2xl bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 5-Star Selector */}
        <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 text-center space-y-2">
          <p className="text-xs font-extrabold text-amber-950">
            {isOr ? 'ଆପଣଙ୍କ ଅଭିଜ୍ଞତା କିପରି ଥିଲା?' : 'How was your experience?'}
          </p>
          <div className="flex items-center justify-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                aria-label={`${star} stars`}
                className="app-tactile p-1.5 rounded-xl cursor-pointer min-w-[44px] min-h-[44px] flex items-center justify-center"
              >
                <Star
                  className={`w-8 h-8 transition-transform ${
                    star <= rating
                      ? 'text-amber-500 fill-amber-400 scale-105'
                      : 'text-slate-300'
                  }`}
                />
              </button>
            ))}
          </div>
          <p className="text-sm font-extrabold font-mono-tabular text-amber-900">
            {rating}.0 / 5.0
          </p>
        </div>

        {/* Quick Feedback Tags */}
        <div className="space-y-2">
          <p className="text-xs font-extrabold text-slate-700">
            {isOr ? 'ମୁଖ୍ୟ ଗୁଣ ବାଛନ୍ତୁ' : 'Select quick highlights'}
          </p>
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => {
              const active = selectedTags.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTag(tag.id)}
                  className={`app-tactile rounded-xl border px-3 py-2 text-xs font-extrabold cursor-pointer min-h-[40px] ${
                    active
                      ? 'bg-emerald-900 text-white border-emerald-950'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-emerald-600'
                  }`}
                >
                  {isOr ? tag.or : tag.en}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Review Note */}
        <textarea
          rows={3}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={
            isOr
              ? 'ସଂକ୍ଷିପ୍ତ ମତାମତ ଲେଖନ୍ତୁ (ଇଚ୍ଛାଧୀନ)...'
              : 'Share a brief community review (optional)...'
          }
          className="w-full rounded-2xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-950 resize-none"
        />

        <button
          type="submit"
          className="app-tactile w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-800 hover:bg-emerald-900 text-white px-5 py-4 text-sm sm:text-base font-extrabold shadow-lg shadow-emerald-950/20 cursor-pointer min-h-[52px]"
        >
          <ShieldCheck className="w-5 h-5 shrink-0" />
          <span>{isOr ? 'ବିଶ୍ୱାସ ରେଟିଂ ଦାଖଲ କରନ୍ତୁ' : 'Submit Verified Rating'}</span>
        </button>
      </form>
    </div>
  );
}
