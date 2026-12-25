import { useState } from 'react';
import { Loader2, Mic, Sparkles, Volume2 } from 'lucide-react';
import type {
  AssistantAvatarState,
  VoicePersonaGender,
} from '../../utils/assistantVoiceEngine';
import { MitraAvatar3D } from './MitraAvatar3D';
import femalePortraitUrl from '../../assets/images/mitra_female_avatar_1797691918248.jpg';
import malePortraitUrl from '../../assets/images/mitra_male_avatar_1797691915484.jpg';

export const ASSISTANT_AVATAR_IMAGE_URL = femalePortraitUrl;

interface AssistantAvatarProps {
  state: AssistantAvatarState;
  gender?: VoicePersonaGender;
  amplitude?: number; // 0..1 live audio energy
  size?: 'fab' | 'hero' | 'compact';
  statusLabel?: string;
}

const BAR_WEIGHTS = [0.55, 0.9, 1.0, 0.85, 0.5];

export function AssistantAvatar({
  state,
  gender = 'female',
  amplitude = 0,
  size = 'hero',
  statusLabel,
}: AssistantAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const clampedAmp = Math.max(0, Math.min(1, amplitude));
  const isListening = state === 'listening';
  const isSpeaking = state === 'speaking';
  const isThinking = state === 'thinking';
  const portraitSrc = gender === 'male' ? malePortraitUrl : femalePortraitUrl;
  const personaName = gender === 'male' ? '3D Sahayak' : '3D Sahayak AI';

  // HERO: Full real-time photorealistic 3D WebGL presenter stage (Female / Male matched to voice)
  if (size === 'hero') {
    return (
      <div className="w-full flex flex-col items-center gap-2 select-none">
        <div
          className={`relative w-full h-48 sm:h-56 rounded-2xl overflow-hidden border-2 transition-colors shadow-sm bg-[#d5e4d6] ${
            isListening
              ? 'border-rose-600'
              : isSpeaking
                ? 'border-emerald-700'
                : isThinking
                  ? 'border-amber-600'
                  : 'border-emerald-800/35'
          }`}
        >
          <MitraAvatar3D
            state={state}
            gender={gender}
            amplitude={clampedAmp}
            className="w-full h-full"
          />

          {/* Clean static state affordance badge (top-left, no backdrop-filter over WebGL) */}
          <div
            aria-hidden="true"
            className={`absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-bold shadow-sm border ${
              isListening
                ? 'bg-rose-600 text-white border-rose-700'
                : isSpeaking
                  ? 'bg-emerald-800 text-white border-emerald-900'
                  : isThinking
                    ? 'bg-amber-600 text-white border-amber-700'
                    : 'bg-white/95 text-emerald-950 border-emerald-200'
            }`}
          >
            {isListening ? (
              <Mic className="w-3 h-3" />
            ) : isSpeaking ? (
              <Volume2 className="w-3 h-3" />
            ) : isThinking ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Sparkles className="w-3 h-3 text-emerald-700" />
            )}
            <span>
              {isListening
                ? 'Listening'
                : isSpeaking
                  ? 'Speaking'
                  : isThinking
                    ? 'Thinking'
                    : personaName}
            </span>
          </div>

          {/* Subtle bottom acoustic waveform indicator while listening or speaking */}
          {(isSpeaking || isListening) && (
            <div
              aria-hidden="true"
              className="absolute right-2.5 bottom-2.5 h-7 px-2 rounded-lg bg-slate-950/75 flex items-end justify-center gap-1 pb-1.5 pointer-events-none"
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

        {statusLabel && (
          <p
            className={`text-xs font-bold tracking-tight text-center ${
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

  // FAB & COMPACT: Lightweight photorealistic portrait icon matched to voice gender
  const dimensions = size === 'fab' ? 'w-12 h-12' : 'w-14 h-14';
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

        {isThinking && (
          <span
            aria-hidden="true"
            className="absolute -inset-1.5 rounded-full border-2 border-transparent border-t-emerald-600 border-r-amber-500 animate-spin pointer-events-none"
          />
        )}

        <div
          className={`relative w-full h-full rounded-full overflow-hidden border-2 transition-transform duration-100 shadow-md ${
            isListening
              ? 'border-rose-600 ring-2 ring-rose-300/70'
              : isSpeaking
                ? 'border-emerald-700 ring-2 ring-emerald-300/80'
                : isThinking
                  ? 'border-amber-600'
                  : 'border-emerald-800/80'
          } bg-[#d5e4d6]`}
          style={{ transform: `scale(${portraitScale.toFixed(3)})` }}
        >
          {!imgFailed ? (
            <img
              src={portraitSrc}
              alt={
                gender === 'male'
                  ? 'Sahayak — School Sahayak male AI voice assistant'
                  : 'Sahayak AI — School Sahayak female AI voice assistant'
              }
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-emerald-800 to-teal-950 text-white">
              <Sparkles className="w-6 h-6 text-emerald-200" />
            </div>
          )}
        </div>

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
    </div>
  );
}
