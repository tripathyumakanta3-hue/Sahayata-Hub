import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import type { Language } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang: Language;
  variant?: 'primary' | 'subtle';
}

export function PWAInstallButton({ lang, variant = 'primary' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const isOr = lang === 'or';

  const buttonStyles =
    variant === 'primary'
      ? 'inline-flex items-center gap-2 rounded-xl border border-emerald-700 bg-emerald-50 text-emerald-950 px-5 py-3.5 text-base font-semibold hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[50px]'
      : 'inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white text-slate-900 px-3.5 py-2 text-sm font-semibold hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={buttonStyles}>
        <Download className="w-4 h-4 shrink-0 text-emerald-800" />
        <span>{isOr ? 'ଆପ୍ ଇନଷ୍ଟଲ୍ କରନ୍ତୁ' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={buttonStyles}
        >
          <Share className="w-4 h-4 shrink-0 text-emerald-800" />
          <span>{isOr ? 'ହୋମ୍ ସ୍କ୍ରିନରେ ଯୋଡ଼ନ୍ତୁ' : 'Install on iOS'}</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          >
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3 id="ios-install-title" className="text-lg font-bold text-slate-950">
                  {isOr ? 'iPhone / iPad ରେ ଇନଷ୍ଟଲ୍ କରନ୍ତୁ' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm sm:text-base text-slate-700 list-decimal pl-5">
                <li>
                  {isOr
                    ? 'Safari ତଳ ବାରରେ ଥିବା Share ବଟନ୍‌କୁ ଟ୍ୟାପ୍ କରନ୍ତୁ।'
                    : 'Tap the Share button in your Safari toolbar.'}
                </li>
                <li>
                  {isOr
                    ? 'ତଳକୁ ସ୍କ୍ରୋଲ୍ କରି "Add to Home Screen" ଉପରେ ଟ୍ୟାପ୍ କରନ୍ତୁ।'
                    : 'Scroll down and tap "Add to Home Screen".'}
                </li>
                <li>
                  {isOr
                    ? 'ଉପର ଡାହାଣ ପାଖରେ ଥିବା "Add" ଟ୍ୟାପ୍ କରି ଅଫଲାଇନ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
                    : 'Tap "Add" to access School Sahayak directly from your home screen, even offline.'}
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-emerald-800 py-3 text-sm font-semibold text-white hover:bg-emerald-900 cursor-pointer min-h-[44px]"
              >
                {isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Got it'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
