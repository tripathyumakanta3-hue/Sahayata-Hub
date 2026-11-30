import { useEffect, useState } from 'react';
import { Award, ShieldCheck, Star, X } from 'lucide-react';
import type { Language } from '../../types';
import { getTradeMeta, type KaushalServiceRequest } from '../../utils/kaushalStorage';

interface KaushalRatingModalProps {
  lang: Language;
  request: KaushalServiceRequest | null;
  onClose: () => void;
  onSubmit: (payload: { rating: number; tags: string[]; comment: string }) => void;
}

const QUALITY_TAGS = [
  { id: 'On-Time Arrival', en: 'On-Time Arrival', or: 'ସମୟରେ ପହଞ୍ଚିଲେ' },
  { id: 'Quality Work', en: 'Quality Work', or: 'ଉତ୍କୃଷ୍ଟ କାମ' },
  { id: 'Transparent Pricing', en: 'Transparent Pricing', or: 'ସ୍ପଷ୍ଟ ଦର' },
  { id: 'Clean Finish', en: 'Clean Finish', or: 'ସଫା କାମ' },
  { id: 'Emergency Ready', en: 'Emergency Ready', or: 'ଜରୁରୀ ପ୍ରସ୍ତୁତ' },
];

export function KaushalRatingModal({
  lang,
  request,
  onClose,
  onSubmit,
}: KaushalRatingModalProps) {
  const isOr = lang === 'or';
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>(['Quality Work']);
  const [comment, setComment] = useState('');

  useEffect(() => {
    if (!request) return;
    setRating(5);
    setSelectedTags(['Quality Work']);
    setComment('');
  }, [request]);

  if (!request) return null;

  const tradeMeta = getTradeMeta(request.tradeCategory);

  const toggleTag = (id: string) => {
    setSelectedTags((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      rating,
      tags: selectedTags.length > 0 ? selectedTags : ['Quality Work'],
      comment:
        comment.trim() ||
        (isOr
          ? 'ସମୟାନୁବର୍ତ୍ତୀ ଓ ଉତ୍ତମ ଗୁଣମାନର କାମ।'
          : 'Reliable arrival, neat workmanship, and fair pricing.'),
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isOr ? 'କାରିଗରଙ୍କୁ ରେଟିଂ ଦିଅନ୍ତୁ' : 'Rate Skilled Professional'}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4 app-backdrop-enter"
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
              <p className="text-xs font-extrabold text-amber-800">
                {isOr ? 'ଯାଞ୍ଚ ସେବା ରେଟିଂ' : 'Verified Service Rating'}
              </p>
              <h2 className="text-lg font-extrabold text-slate-950 truncate">
                {request.assignedProviderName ?? (isOr ? 'କାରିଗର' : 'Professional')}
              </h2>
              <p className="text-xs font-semibold text-slate-600 truncate">
                {isOr ? tradeMeta.labelOr : tradeMeta.labelEn} · {request.title}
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

        <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 text-center space-y-2">
          <p className="text-xs font-extrabold text-amber-950">
            {isOr ? 'ସେବାର ଗୁଣମାନ କିପରି ଥିଲା?' : 'How would you rate the completed service?'}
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

        <div className="space-y-2">
          <p className="text-xs font-extrabold text-slate-700">
            {isOr ? 'ମୁଖ୍ୟ ପ୍ରଶଂସା ବାଛନ୍ତୁ' : 'Select quality highlights'}
          </p>
          <div className="flex flex-wrap gap-2">
            {QUALITY_TAGS.map((tag) => {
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

        <textarea
          rows={3}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={
            isOr
              ? 'ଆପଣଙ୍କ ଅଭିଜ୍ଞତା ଲେଖନ୍ତୁ (ଇଚ୍ଛାଧୀନ)...'
              : 'Share feedback to help neighbours choose trusted tradespeople...'
          }
          className="w-full rounded-2xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-950 resize-none"
        />

        <button
          type="submit"
          className="app-tactile w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-800 hover:bg-emerald-900 text-white px-5 py-4 text-sm sm:text-base font-extrabold shadow-lg shadow-emerald-950/20 cursor-pointer min-h-[52px]"
        >
          <ShieldCheck className="w-5 h-5 shrink-0" />
          <span>{isOr ? 'ସାର୍ବଜନୀନ ବିଶ୍ୱାସ ସ୍କୋର ଯୋଡ଼ନ୍ତୁ' : 'Publish Verified Review'}</span>
        </button>
      </form>
    </div>
  );
}
