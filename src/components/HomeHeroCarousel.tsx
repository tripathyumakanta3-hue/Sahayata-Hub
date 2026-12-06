import { useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '../types';

interface HeroSlide {
  id: string;
  tagEn: string;
  headlineEn: string;
  tagOr: string;
  headlineOr: string;
  gradientClass: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'community-all-in-one',
    tagEn: 'AI for Human Welfare • Farmers, Schools & Citizens',
    headlineEn: 'One Smart AI Companion for Farming, Education, Health & Daily Life',
    tagOr: 'ମାନବ କଲ୍ୟାଣ ପାଇଁ କୃତ୍ରିମ ବୁଦ୍ଧିମତ୍ତା • ଚାଷୀ, ବିଦ୍ୟାଳୟ ଓ ନାଗରିକ',
    headlineOr: 'କୃଷି, ଶିକ୍ଷା, ସ୍ୱାସ୍ଥ୍ୟ ଓ ଦୈନନ୍ଦିନ ଜୀବନ ପାଇଁ ଏକ ସ୍ମାର୍ଟ AI ସାଥୀ',
    gradientClass: 'from-slate-950/90 via-slate-950/75 to-emerald-950/55',
  },
  {
    id: 'viksit-bharat-innovation',
    tagEn: 'AI Innovation for Viksit Bharat',
    headlineEn: 'Bridging Villages & Technology with Practical Everyday AI',
    tagOr: 'ବିକଶିତ ଭାରତ ପାଇଁ AI ନବସୃଜନ',
    headlineOr: 'ଗାଁ ଓ ପ୍ରଯୁକ୍ତିବିଦ୍ୟାକୁ ଯୋଡ଼ୁଥିବା ଏକ ସରଳ ଦୈନନ୍ଦିନ AI ପ୍ଲାଟଫର୍ମ',
    gradientClass: 'from-slate-950/92 via-emerald-950/80 to-teal-950/55',
  },
  {
    id: 'unified-services-odisha',
    tagEn: 'Empowering Rural & Urban Odisha',
    headlineEn: 'From Crop Care & Classrooms to Jobs, Health & Civic Support',
    tagOr: 'ସଶକ୍ତ ଓଡ଼ିଶା, ବିକଶିତ ଭାରତ',
    headlineOr: 'ଚାଷ ଓ ଶ୍ରେଣୀଗୃହଠାରୁ ଆରମ୍ଭ କରି ଚାକିରି, ସ୍ୱାସ୍ଥ୍ୟ ଓ ନାଗରିକ ସେବା ପର୍ଯ୍ୟନ୍ତ',
    gradientClass: 'from-slate-950/92 via-slate-950/78 to-emerald-900/55',
  },
];

const AUTO_ADVANCE_MS = 4000;
const SWIPE_THRESHOLD_PX = 40;

interface HomeHeroCarouselProps {
  lang: Language;
}

export function HomeHeroCarousel({ lang }: HomeHeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);

  const goToSlide = useCallback((index: number) => {
    const total = HERO_SLIDES.length;
    setActiveIndex(((index % total) + total) % total);
  }, []);

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % HERO_SLIDES.length);
  }, []);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  }, []);

  // Auto-advance every 4 seconds (resets whenever slide changes manually or via swipe)
  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [activeIndex, isPaused]);

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
    touchDeltaX.current = 0;
    setIsPaused(true);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - touchStartX.current;
    const dy = touch.clientY - touchStartY.current;
    if (Math.abs(dx) > Math.abs(dy)) {
      touchDeltaX.current = dx;
    }
  };

  const handleTouchEnd = () => {
    if (Math.abs(touchDeltaX.current) >= SWIPE_THRESHOLD_PX) {
      if (touchDeltaX.current < 0) {
        goNext();
      } else {
        goPrev();
      }
    }
    touchStartX.current = null;
    touchStartY.current = null;
    touchDeltaX.current = 0;
    setIsPaused(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    }
  };

  const isOr = lang === 'or';

  return (
    <section
      aria-roledescription="carousel"
      aria-label={isOr ? 'ସହାୟତା ହବ୍ ମୁଖ୍ୟ ବାର୍ତ୍ତା' : 'Sahayata Hub Highlights'}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="relative rounded-3xl overflow-hidden bg-slate-950 text-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.28)] select-none touch-pan-y focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
    >
      {/* Shared Rural Odisha Backdrop Image */}
      <img
        src="/src/assets/images/hero_rural_odisha_1795049036629.jpg"
        alt="Green rice paddy fields in Odisha under golden morning light"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
      />

      {/* Smooth Dark Green Gradient Overlay */}
      <div
        className={`absolute inset-0 bg-gradient-to-r transition-colors duration-500 pointer-events-none ${HERO_SLIDES[activeIndex].gradientClass}`}
      />

      {/* Sliding Track */}
      <div className="relative z-10 overflow-hidden">
        <div
          className="flex transition-transform duration-500 ease-out will-change-transform"
          style={{ transform: `translate3d(-${activeIndex * 100}%, 0, 0)` }}
        >
          {HERO_SLIDES.map((slide, idx) => {
            const tag = isOr ? slide.tagOr : slide.tagEn;
            const headline = isOr ? slide.headlineOr : slide.headlineEn;
            const HeadingTag = idx === 0 ? 'h1' : 'h2';
            return (
              <div
                key={slide.id}
                aria-hidden={idx !== activeIndex}
                className="w-full shrink-0 px-5 pt-5 pb-10 sm:px-7 sm:pt-7 sm:pb-11 lg:px-8 lg:pt-8 lg:pb-12"
              >
                <div className="space-y-2 max-w-3xl">
                  <p className="text-xs sm:text-sm font-bold text-emerald-300 tracking-wide">
                    {tag}
                  </p>
                  <HeadingTag className="text-xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-[1.18]">
                    {headline}
                  </HeadingTag>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Clickable Dot Indicators */}
      <div
        role="tablist"
        aria-label={isOr ? 'ସ୍ଲାଇଡ୍ ଚୟନ କରନ୍ତୁ' : 'Select hero slide'}
        className="absolute bottom-3 left-5 sm:left-7 lg:left-8 z-20 flex items-center gap-1"
      >
        {HERO_SLIDES.map((slide, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={
                isOr ? `ସ୍ଲାଇଡ୍ ${idx + 1} ଦେଖନ୍ତୁ` : `Show slide ${idx + 1} of ${HERO_SLIDES.length}`
              }
              onClick={() => goToSlide(idx)}
              className="group inline-flex items-center justify-center p-1.5 cursor-pointer focus:outline-none"
            >
              <span
                className={`block h-1.5 rounded-full transition-all duration-300 ${
                  isActive
                    ? 'w-6 bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.65)]'
                    : 'w-1.5 bg-white/40 group-hover:bg-white/75'
                }`}
              />
            </button>
          );
        })}
      </div>
    </section>
  );
}
