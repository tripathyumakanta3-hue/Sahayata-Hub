import { useState } from 'react';
import { Loader2, Mic, Sparkles, Volume2 } from 'lucide-react';
import type { AssistantAvatarState } from '../../utils/assistantVoiceEngine';

export const ASSISTANT_AVATAR_IMAGE_URL =
  '/src/assets/images/sahayata_voice_avatar_1797299107230.jpg';

interface AssistantAvatarProps {
  state: AssistantAvatarState;
  amplitude?: number; // 0..1 live audio energy
  size?: 'fab' | 'hero' | 'compact';
  statusLabel?: string;
}

const BAR_WEIGHTS = [0.55, 0.9, 1.0, 0.85, 0.5];

export function AssistantAvatar({
  state,
  amplitude = 0,
  size = 'hero',
  statusLabel,
}: AssistantAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const clampedAmp = Math.max(0, Math.min(1, amplitude));
  const isListening = state === 'listening';
  const isSpeaking = state === 'speaking';
  const isThinking = state === 'thinking';

  const dimensions =
    size === 'fab'
      ? 'w-12 h-12'
      : size === 'compact'
        ? 'w-14 h-14'
        : 'w-24 h-24 sm:w-28 sm:h-28';

  const ringScale = isSpeaking
    ? 1.06 + clampedAmp * 0.16
    : isListening
      ? 1.08 + clampedAmp * 0.2
      : 1;

  const portraitScale = isSpeaking
    ? 1 + clampedAmp * 0.035
    : isListening
      ? 1 + clampedAmp * 0.025
      : 1;

  return (
    <div className="inline-flex flex-col items-center gap-2 select-none">
      <div className={`relative inline-flex items-center justify-center ${dimensions}`}>
        {/* Outer Audio-Reactive Acoustic Halo (Compositor transform + opacity only) */}
        {(isSpeaking || isListening) && (
          <span
            aria-hidden="true"
            className={`absolute inset-0 rounded-full pointer-events-none transition-transform duration-100 ${
              isListening ? 'bg-rose-500/20' : 'bg-emerald-500/25'
            }`}
            style={{
              transform: `scale(${ringScale.toFixed(3)})`,
              opacity: 0.45 + clampedAmp * 0.5,
            }}
          />
        )}

        {/* Thinking Orbital Ring */}
        {isThinking && (
          <span
            aria-hidden="true"
            className="absolute -inset-1.5 rounded-full border-2 border-transparent border-t-emerald-600 border-r-amber-500 animate-spin pointer-events-none"
          />
        )}

        {/* Portrait Frame */}
        <div
          className={`relative w-full h-full rounded-full overflow-hidden border-2 transition-transform duration-100 shadow-md ${
            isListening
              ? 'border-rose-600 ring-2 ring-rose-300/70'
              : isSpeaking
                ? 'border-emerald-700 ring-2 ring-emerald-300/80'
                : isThinking
                  ? 'border-amber-600'
                  : 'border-emerald-800/80'
          } bg-emerald-900`}
          style={{ transform: `scale(${portraitScale.toFixed(3)})` }}
        >
          {!imgFailed ? (
            <img
              src={ASSISTANT_AVATAR_IMAGE_URL}
              alt="Mitra — Sahayata Hub multilingual AI voice assistant avatar"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-emerald-800 to-teal-950 text-white">
              <Sparkles className="w-7 h-7 text-emerald-200" />
            </div>
          )}

          {/* Subtle speaking acoustic bar overlay at bottom of portrait on hero size */}
          {size === 'hero' && (isSpeaking || isListening) && (
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-slate-950/75 via-slate-950/35 to-transparent flex items-end justify-center gap-1 pb-1.5"
            >
              {BAR_WEIGHTS.map((w, idx) => {
                const scaleY = Math.max(
                  0.22,
                  Math.min(1, 0.25 + clampedAmp * w * (idx % 2 === 0 ? 1.05 : 0.92))
                );
                return (
                  <span
                    key={idx}
                    className={`w-1 h-4 rounded-full origin-bottom transition-transform duration-75 ${
                      isListening ? 'bg-rose-300' : 'bg-emerald-300'
                    }`}
                    style={{ transform: `scaleY(${scaleY.toFixed(2)})` }}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Functional State Affordance Icon Badge (Bottom-Right) */}
        {size !== 'fab' && (
          <span
            aria-hidden="true"
            className={`absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full border-2 border-white flex items-center justify-center shadow-sm ${
              isListening
                ? 'bg-rose-600 text-white'
                : isSpeaking
                  ? 'bg-emerald-700 text-white'
                  : isThinking
                    ? 'bg-amber-600 text-white'
                    : 'bg-slate-900 text-emerald-300'
            }`}
          >
            {isListening ? (
              <Mic className="w-3.5 h-3.5" />
            ) : isSpeaking ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : isThinking ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
          </span>
        )}
      </div>

      {statusLabel && size === 'hero' && (
        <p
          className={`text-xs font-bold tracking-tight ${
            isListening
              ? 'text-rose-700'
              : isSpeaking
                ? 'text-emerald-800'
                : isThinking
                  ? 'text-amber-800'
                  : 'text-slate-600'
          }`}
        >
          {statusLabel}
        </p>
      )}
    </div>
  );
}
