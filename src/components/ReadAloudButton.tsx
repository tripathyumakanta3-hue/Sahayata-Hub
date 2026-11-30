import { useEffect, useRef, useState } from 'react';
import { Volume2, Square, Loader2 } from 'lucide-react';
import type { Language } from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import { isSpeechSupported, speakText, stopSpeaking } from '../utils/speech';
import { subscribeVoiceAction } from '../utils/voiceCommands';

interface ReadAloudButtonProps {
  text: string;
  lang: Language;
  size?: 'default' | 'large';
  labelOverride?: string;
  className?: string;
}

export function ReadAloudButton({
  text,
  lang,
  size = 'default',
  labelOverride,
  className = '',
}: ReadAloudButtonProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'speaking'>('idle');
  const [usedFallback, setUsedFallback] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const activeRef = useRef(false);
  const t = TRANSLATIONS[lang];

  const isBusy = status === 'loading' || status === 'speaking';
  activeRef.current = isBusy;

  useEffect(() => {
    return () => {
      if (activeRef.current) {
        stopSpeaking();
      }
    };
  }, []);

  const startSpeaking = () => {
    if (!isSpeechSupported() || !text.trim()) return;
    setUsedFallback(false);
    const result = speakText(text, lang, {
      onLoading: () => {
        setStatus('loading');
      },
      onStart: ({ usedIndianEnglishFallback }) => {
        setStatus('speaking');
        setUsedFallback(usedIndianEnglishFallback);
      },
      onEnd: () => {
        setStatus('idle');
        setUsedFallback(false);
      },
      onError: () => {
        setStatus('idle');
        setUsedFallback(false);
      },
    });
    if (!result.started) {
      setStatus('idle');
    }
  };

  const handleToggle = () => {
    if (isBusy) {
      stopSpeaking();
      setStatus('idle');
      setUsedFallback(false);
      return;
    }
    startSpeaking();
  };

  const voiceRef = useRef({ isBusy, text, startSpeaking });
  voiceRef.current = { isBusy, text, startSpeaking };

  useEffect(() => {
    return subscribeVoiceAction((detail) => {
      const btn = buttonRef.current;
      if (!btn || btn.offsetParent === null) return;

      if (detail.action === 'read_aloud' && !detail.handled && voiceRef.current.text.trim()) {
        detail.handled = true;
        voiceRef.current.startSpeaking();
      } else if (detail.action === 'stop_reading') {
        if (voiceRef.current.isBusy) {
          stopSpeaking();
          setStatus('idle');
          setUsedFallback(false);
          detail.handled = true;
        }
      }
    });
  }, []);

  if (!isSpeechSupported() || !text.trim()) {
    return null;
  }

  const sizeClasses =
    size === 'large'
      ? 'px-6 py-4 text-lg font-semibold min-h-[56px]'
      : 'px-4 py-2.5 text-sm font-semibold min-h-[44px]';

  return (
    <div className="inline-flex flex-col items-end gap-1 shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        aria-pressed={isBusy}
        className={`inline-flex items-center justify-center gap-2 rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          isBusy
            ? 'bg-red-700 text-white border-red-800 hover:bg-red-800'
            : 'bg-emerald-800 text-white border-emerald-900 hover:bg-emerald-900'
        } ${sizeClasses} ${className}`}
      >
        {status === 'loading' ? (
          <>
            <Loader2 className={`${size === 'large' ? 'w-5 h-5' : 'w-4 h-4'} animate-spin`} />
            <span>{lang === 'or' ? 'ସ୍ୱର ପ୍ରସ୍ତୁତ ହେଉଛି...' : 'Preparing voice...'}</span>
          </>
        ) : status === 'speaking' ? (
          <>
            <Square className={size === 'large' ? 'w-5 h-5' : 'w-4 h-4'} />
            <span>{t.stopReading}</span>
          </>
        ) : (
          <>
            <Volume2 className={size === 'large' ? 'w-6 h-6' : 'w-4 h-4'} />
            <span>{labelOverride || t.readAloud}</span>
          </>
        )}
      </button>
      {status === 'speaking' && usedFallback && lang === 'or' && (
        <span className="text-xs text-slate-500 max-w-[260px] text-right">
          {t.ttsFallbackNotice}
        </span>
      )}
    </div>
  );
}
