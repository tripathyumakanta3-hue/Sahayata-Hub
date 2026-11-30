import { useState } from 'react';
import {
  Eye,
  Pill,
  AlertOctagon,
  ShieldCheck,
  AlertTriangle,
  Loader2,
  Volume2,
  Banknote,
} from 'lucide-react';
import type { Language, MedicineReadResult, SceneNarration } from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import { CameraUploadBox } from '../components/CameraUploadBox';
import { ReadAloudButton } from '../components/ReadAloudButton';
import { speakText } from '../utils/speech';

interface SmartVisionProps {
  lang: Language;
}

export function SmartVision({ lang }: SmartVisionProps) {
  const t = TRANSLATIONS[lang];
  const [mode, setMode] = useState<'scene' | 'medicine'>('scene');

  // Scene narrator state
  const [sceneImage, setSceneImage] = useState<string | null>(null);
  const [sceneFileName, setSceneFileName] = useState<string | null>(null);
  const [analyzingScene, setAnalyzingScene] = useState(false);
  const [sceneResult, setSceneResult] = useState<SceneNarration | null>(null);
  const [sceneError, setSceneError] = useState<string | null>(null);

  // Medicine reader state
  const [medImage, setMedImage] = useState<string | null>(null);
  const [medFileName, setMedFileName] = useState<string | null>(null);
  const [analyzingMed, setAnalyzingMed] = useState(false);
  const [medResult, setMedResult] = useState<MedicineReadResult | null>(null);
  const [medError, setMedError] = useState<string | null>(null);

  const runSceneAnalysis = async (imageData: string) => {
    setAnalyzingScene(true);
    setSceneError(null);
    setSceneResult(null);

    try {
      const resp = await fetch('/api/vision/scene', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageData, lang }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not describe scene');
      const result = data as SceneNarration;
      setSceneResult(result);

      // Automatically trigger Read Aloud for blind & elderly accessibility
      const speechPayload = [
        result.hazards.length > 0
          ? `${t.vision.hazardsHeading}: ${result.hazards.join('. ')}.`
          : '',
        result.currencyDetected
          ? `${t.vision.currencyHeading}: ${result.currencyDetected}.`
          : '',
        result.spokenNarration,
      ]
        .filter(Boolean)
        .join(' ');
      speakText(speechPayload, lang);
    } catch (err) {
      setSceneError(err instanceof Error ? err.message : 'Scene analysis failed.');
    } finally {
      setAnalyzingScene(false);
    }
  };

  const runMedicineAnalysis = async (imageData: string) => {
    setAnalyzingMed(true);
    setMedError(null);
    setMedResult(null);

    try {
      const resp = await fetch('/api/vision/medicine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageData, lang }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not read medicine label');
      const result = data as MedicineReadResult;
      setMedResult(result);

      // Automatically trigger Read Aloud with expiry warning upfront
      const statusAnnouncement =
        result.expiryStatus === 'EXPIRED'
          ? t.vision.statusExpired
          : result.expiryStatus === 'EXPIRING_SOON'
          ? t.vision.statusExpiringSoon
          : '';
      const fullSpeech = `${statusAnnouncement ? `${statusAnnouncement}. ` : ''}${result.spokenSummary}`;
      speakText(fullSpeech, lang);
    } catch (err) {
      setMedError(err instanceof Error ? err.message : 'Medicine reading failed.');
    } finally {
      setAnalyzingMed(false);
    }
  };

  const isCriticalExpiry =
    medResult &&
    (medResult.expiryStatus === 'EXPIRED' || medResult.expiryStatus === 'EXPIRING_SOON');

  return (
    <div className="space-y-6">
      {/* Compact High-Contrast Accessibility Banner */}
      <div className="app-elevated-card p-4 sm:p-5 flex items-center gap-3.5">
        <span className="w-11 h-11 rounded-2xl bg-emerald-800 text-white flex items-center justify-center shrink-0 shadow-sm">
          <Volume2 className="w-6 h-6" strokeWidth={2.4} />
        </span>
        <p className="text-sm sm:text-base text-slate-900 font-bold leading-snug">
          {t.vision.autoVoiceNote}
        </p>
      </div>

      {/* Extra-Large High-Contrast Tactile Mode Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'scene'}
          onClick={() => setMode('scene')}
          className={`app-tactile flex items-center justify-center gap-3.5 rounded-2xl px-6 py-5 text-lg sm:text-xl font-extrabold border-2 shadow-md cursor-pointer min-h-[76px] ${
            mode === 'scene'
              ? 'bg-slate-950 text-white border-slate-950 shadow-slate-950/20'
              : 'bg-white text-slate-950 border-slate-200 hover:border-slate-400'
          }`}
        >
          <span
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              mode === 'scene' ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white'
            }`}
          >
            <Eye className="w-6 h-6 shrink-0" strokeWidth={2.4} fill="currentColor" fillOpacity={0.2} />
          </span>
          <span>{t.vision.modeScene}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'medicine'}
          onClick={() => setMode('medicine')}
          className={`app-tactile flex items-center justify-center gap-3.5 rounded-2xl px-6 py-5 text-lg sm:text-xl font-extrabold border-2 shadow-md cursor-pointer min-h-[76px] ${
            mode === 'medicine'
              ? 'bg-slate-950 text-white border-slate-950 shadow-slate-950/20'
              : 'bg-white text-slate-950 border-slate-200 hover:border-slate-400'
          }`}
        >
          <span
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              mode === 'medicine' ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white'
            }`}
          >
            <Pill className="w-6 h-6 shrink-0" strokeWidth={2.4} fill="currentColor" fillOpacity={0.2} />
          </span>
          <span>{t.vision.modeMedicine}</span>
        </button>
      </div>

      <div key={mode} className="app-view-enter">
      {/* MODE A: SCENE & OBJECT NARRATOR */}
      {mode === 'scene' && (
        <div className="space-y-6">
          <div className="rounded-2xl border-2 border-slate-300 bg-white p-6 space-y-5">
            <CameraUploadBox
              lang={lang}
              value={sceneImage}
              fileName={sceneFileName}
              onChange={(data, name) => {
                setSceneImage(data);
                setSceneFileName(name || null);
                if (data) {
                  runSceneAnalysis(data);
                } else {
                  setSceneResult(null);
                  setSceneError(null);
                }
              }}
              largeMode
              cameraButtonLabel={t.vision.sceneBtnCapture}
              uploadButtonLabel={t.vision.sceneBtnUpload}
            />

            {analyzingScene && (
              <div className="rounded-xl bg-slate-900 text-white p-6 flex items-center justify-center gap-3 text-xl font-bold">
                <Loader2 className="w-7 h-7 animate-spin" />
                <span>{t.vision.sceneAnalyzing}</span>
              </div>
            )}

            {sceneError && (
              <div
                role="alert"
                className="rounded-xl border-2 border-red-600 bg-red-50 p-5 text-lg font-bold text-red-900"
              >
                {t.errorPrefix} {sceneError}
              </div>
            )}
          </div>

          {sceneResult && (
            <article className="rounded-2xl border-2 border-slate-900 bg-white p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-slate-200 pb-5">
                <h2 className="text-2xl font-bold text-slate-950">{t.vision.modeScene}</h2>
                <ReadAloudButton
                  text={sceneResult.spokenNarration}
                  lang={lang}
                  size="large"
                  labelOverride={t.vision.replayAudio}
                />
              </div>

              <p className="text-xl sm:text-2xl font-semibold text-slate-950 leading-relaxed">
                {sceneResult.spokenNarration}
              </p>

              {sceneResult.hazards.length > 0 && (
                <div className="rounded-xl border-2 border-amber-600 bg-amber-50 p-5 space-y-2">
                  <h3 className="text-lg font-bold text-amber-950 flex items-center gap-2">
                    <AlertTriangle className="w-6 h-6 text-amber-700 shrink-0" />
                    <span>{t.vision.hazardsHeading}</span>
                  </h3>
                  <ul className="space-y-2 text-lg font-semibold text-amber-950">
                    {sceneResult.hazards.map((h, i) => (
                      <li key={i}>• {h}</li>
                    ))}
                  </ul>
                </div>
              )}

              {sceneResult.currencyDetected && (
                <div className="rounded-xl border-2 border-emerald-700 bg-emerald-50 p-5 flex items-start gap-3">
                  <Banknote className="w-7 h-7 text-emerald-800 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-base font-bold text-emerald-950">
                      {t.vision.currencyHeading}
                    </h3>
                    <p className="text-xl font-bold text-slate-950 mt-1">
                      {sceneResult.currencyDetected}
                    </p>
                  </div>
                </div>
              )}

              {sceneResult.visibleText && (
                <div className="rounded-xl border border-slate-300 bg-slate-50 p-5">
                  <h3 className="text-base font-bold text-slate-800 mb-1">
                    {t.vision.visibleTextHeading}
                  </h3>
                  <p className="text-lg text-slate-900 font-medium">{sceneResult.visibleText}</p>
                </div>
              )}

              {sceneResult.objectsDetected.length > 0 && (
                <div className="border-t border-slate-200 pt-4">
                  <h3 className="text-base font-bold text-slate-800 mb-2">
                    {t.vision.objectsHeading}
                  </h3>
                  <p className="text-lg text-slate-800 font-medium">
                    {sceneResult.objectsDetected.join('  ·  ')}
                  </p>
                </div>
              )}
            </article>
          )}
        </div>
      )}

      {/* MODE B: MEDICINE & EXPIRY READER */}
      {mode === 'medicine' && (
        <div className="space-y-6">
          <div className="rounded-2xl border-2 border-slate-300 bg-white p-6 space-y-5">
            <CameraUploadBox
              lang={lang}
              value={medImage}
              fileName={medFileName}
              onChange={(data, name) => {
                setMedImage(data);
                setMedFileName(name || null);
                if (data) {
                  runMedicineAnalysis(data);
                } else {
                  setMedResult(null);
                  setMedError(null);
                }
              }}
              largeMode
              cameraButtonLabel={t.vision.medicineBtnCapture}
              uploadButtonLabel={t.vision.medicineBtnUpload}
            />

            {analyzingMed && (
              <div className="rounded-xl bg-slate-900 text-white p-6 flex items-center justify-center gap-3 text-xl font-bold">
                <Loader2 className="w-7 h-7 animate-spin" />
                <span>{t.vision.medicineAnalyzing}</span>
              </div>
            )}

            {medError && (
              <div
                role="alert"
                className="rounded-xl border-2 border-red-600 bg-red-50 p-5 text-lg font-bold text-red-900"
              >
                {t.errorPrefix} {medError}
              </div>
            )}
          </div>

          {medResult && (
            <article className="rounded-2xl border-2 border-slate-900 bg-white p-6 sm:p-8 space-y-6">
              {/* EXPIRY HIGHLIGHT BANNER — RED IF EXPIRED OR EXPIRING SOON */}
              <div
                role="status"
                className={`rounded-xl border-2 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isCriticalExpiry
                    ? 'bg-red-600 text-white border-red-800'
                    : medResult.expiryStatus === 'SAFE'
                    ? 'bg-emerald-50 text-emerald-950 border-emerald-700'
                    : 'bg-amber-50 text-amber-950 border-amber-600'
                }`}
              >
                <div className="flex items-start gap-4">
                  {isCriticalExpiry ? (
                    <AlertOctagon className="w-10 h-10 shrink-0 text-white" />
                  ) : medResult.expiryStatus === 'SAFE' ? (
                    <ShieldCheck className="w-10 h-10 shrink-0 text-emerald-800" />
                  ) : (
                    <AlertTriangle className="w-10 h-10 shrink-0 text-amber-700" />
                  )}
                  <div>
                    <p
                      className={`text-sm font-bold uppercase tracking-wide ${
                        isCriticalExpiry ? 'text-red-100' : ''
                      }`}
                    >
                      {t.vision.expiryDate}
                    </p>
                    <p className="text-2xl sm:text-3xl font-bold font-mono-tabular mt-0.5">
                      {medResult.expiryDate}
                    </p>
                    <p className="text-lg font-bold mt-1">
                      {medResult.expiryStatus === 'EXPIRED'
                        ? t.vision.statusExpired
                        : medResult.expiryStatus === 'EXPIRING_SOON'
                        ? t.vision.statusExpiringSoon
                        : medResult.expiryStatus === 'SAFE'
                        ? t.vision.statusSafe
                        : t.vision.statusNotVisible}
                    </p>
                    <p
                      className={`text-base mt-1 ${
                        isCriticalExpiry ? 'text-red-50' : 'opacity-90'
                      }`}
                    >
                      {medResult.expiryMessage}
                    </p>
                  </div>
                </div>

                <ReadAloudButton
                  text={medResult.spokenSummary}
                  lang={lang}
                  size="large"
                  labelOverride={t.vision.replayAudio}
                  className={isCriticalExpiry ? 'bg-slate-950 border-white hover:bg-slate-800' : ''}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-slate-600">{t.vision.medicineName}</p>
                  <p className="text-2xl font-bold text-slate-950">{medResult.medicineName}</p>
                  <p className="text-base text-slate-700">{medResult.composition}</p>
                </div>

                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-slate-600">{t.vision.purpose}</p>
                  <p className="text-xl font-semibold text-slate-950 leading-relaxed">
                    {medResult.purpose}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border-2 border-amber-500 bg-amber-50 p-5 space-y-1.5">
                <p className="text-base font-bold text-amber-950 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                  <span>{t.vision.dosageWarning}</span>
                </p>
                <p className="text-lg font-medium text-amber-950 leading-relaxed">
                  {medResult.dosageWarning}
                </p>
              </div>
            </article>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
