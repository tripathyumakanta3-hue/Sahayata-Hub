import { useEffect, useState } from 'react';
import type { Language } from '../types';

interface BrandSplashScreenProps {
  lang: Language;
}

const SPLASH_SESSION_KEY = 'sahayata_hub_splash_shown_v1';

export function BrandSplashScreen({ lang }: BrandSplashScreenProps) {
  const [visible, setVisible] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }

    const fadeTimer = window.setTimeout(() => setFading(true), 900);
    const hideTimer = window.setTimeout(() => setVisible(false), 1280);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [visible]);

  if (!visible) return null;

  const isOr = lang === 'or';

  const handleDismiss = () => {
    setFading(true);
    window.setTimeout(() => setVisible(false), 220);
  };

  return (
    <div
      role="status"
      aria-label="School Sahayak launching"
      onClick={handleDismiss}
      className={`no-print print:hidden fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#0b6238] text-white cursor-pointer transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Full-bleed School Sahayak Splash Background */}
      <img
        src="/src/assets/images/sahayata_hub_splash_1795220283902.jpg"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-90"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-emerald-950/25 via-emerald-950/35 to-emerald-950/65"
      />

      {/* Centered Emblem & Wordmark */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 space-y-5">
        <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-[28px] overflow-hidden shadow-2xl ring-2 ring-amber-200/50 bg-[#0b6238]">
          <img
            src="/src/assets/images/sahayata_hub_icon_1795220283624.jpg"
            alt="School Sahayak Emblem"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white drop-shadow-sm">
            School Sahayak
          </h1>
          <p className="text-base sm:text-lg font-semibold text-amber-200">
            ସ୍କୁଲ୍ ସହାୟକ
          </p>
          <p className="text-xs sm:text-sm font-medium text-emerald-100/95 pt-1">
            {isOr
              ? 'ଛାତ୍ରଛାତ୍ରୀ, ଶିକ୍ଷକ ଓ ସ୍ମାର୍ଟ ରୁଟିନ୍ କେନ୍ଦ୍ର'
              : 'Students, Teachers & Smart Routine'}
          </p>
        </div>
      </div>
    </div>
  );
}
