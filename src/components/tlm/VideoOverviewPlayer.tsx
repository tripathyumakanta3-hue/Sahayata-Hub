import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Subtitles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import type { TlmAsset, TlmVideoOverviewContent } from '../../types/tlm';
import { getTlmStrings } from '../../types/tlm';
import { drawVideoFrame, renderAndRecordVideo } from '../../utils/tlmVideoRenderer';
import { ReadAloudButton } from '../ReadAloudButton';

interface VideoOverviewPlayerProps {
  asset: TlmAsset;
  content: TlmVideoOverviewContent;
  ttsLang: Language;
  onAssetUpdate?: (updated: TlmAsset) => void;
}

function formatClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function VideoOverviewPlayer({
  asset,
  content,
  ttsLang,
  onAssetUpdate,
}: VideoOverviewPlayerProps) {
  const { apiFetch } = useAuthRbac();
  const s = getTlmStrings(asset.language);
  const scenes = useMemo(() => content.scenes ?? [], [content.scenes]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const sceneStartWallRef = useRef<number>(0);
  const sceneElapsedBeforePauseRef = useRef<number>(0);
  const renderAbortRef = useRef<AbortController | null>(null);
  const audioBlobCacheRef = useRef<Map<string, string>>(new Map());

  const [activeIdx, setActiveIdx] = useState(0);
  const [sceneElapsedSec, setSceneElapsedSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.25 | 1.5>(1);

  const [synthesizingVoice, setSynthesizingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const [rendering, setRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState<{
    sceneIndex: number;
    totalScenes: number;
    percent: number;
  } | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renderedVideo, setRenderedVideo] = useState<{
    url: string;
    ext: 'mp4' | 'webm';
    mimeType: string;
  } | null>(null);
  const [viewMode, setViewMode] = useState<'interactive' | 'video'>('interactive');

  const sceneDurations = useMemo(
    () => scenes.map((sc) => Math.max(4, sc.audioDurationSec || sc.durationSec || 20)),
    [scenes]
  );
  const sceneStarts = useMemo(() => {
    const arr: number[] = [];
    let acc = 0;
    for (const d of sceneDurations) {
      arr.push(acc);
      acc += d;
    }
    return arr;
  }, [sceneDurations]);
  const totalDurationSec = useMemo(
    () => sceneDurations.reduce((a, b) => a + b, 0),
    [sceneDurations]
  );

  const hasAllVoiceovers = useMemo(
    () => scenes.length > 0 && scenes.every((sc) => Boolean(sc.audioUrl)),
    [scenes]
  );
  const hasAnyVoiceover = useMemo(
    () => scenes.some((sc) => Boolean(sc.audioUrl)),
    [scenes]
  );

  const globalElapsedSec = (sceneStarts[activeIdx] ?? 0) + sceneElapsedSec;
  const overallProgress = totalDurationSec > 0 ? Math.min(1, globalElapsedSec / totalDurationSec) : 0;

  // Cleanup cached blob URLs on unmount or asset switch
  useEffect(() => {
    const cache = audioBlobCacheRef.current;
    return () => {
      if (renderAbortRef.current) renderAbortRef.current.abort();
      cache.forEach((url) => URL.revokeObjectURL(url));
      cache.clear();
    };
  }, [asset.id]);

  useEffect(() => {
    return () => {
      if (renderedVideo?.url) URL.revokeObjectURL(renderedVideo.url);
    };
  }, [renderedVideo?.url]);

  // Reset player when switching assets
  useEffect(() => {
    setActiveIdx(0);
    setSceneElapsedSec(0);
    setIsPlaying(false);
    setViewMode('interactive');
    setVoiceError(null);
    setRenderError(null);
    setRenderProgress(null);
    sceneElapsedBeforePauseRef.current = 0;
    setRenderedVideo((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, [asset.id]);

  // Paint canvas whenever state changes
  const paintCanvas = useCallback(
    (idx: number, localSec: number, wallSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dur = sceneDurations[idx] || 20;
      const sceneProgress = Math.min(1, Math.max(0, localSec / dur));
      const gElapsed = (sceneStarts[idx] ?? 0) + localSec;
      const oProgress = totalDurationSec > 0 ? Math.min(1, gElapsed / totalDurationSec) : 0;

      drawVideoFrame({
        ctx,
        width: canvas.width,
        height: canvas.height,
        content,
        language: asset.language,
        sceneIndex: idx,
        sceneProgress,
        overallProgress: oProgress,
        totalTimeSec: wallSec,
        showCaptions,
      });
    },
    [asset.language, content, sceneDurations, sceneStarts, showCaptions, totalDurationSec]
  );

  useEffect(() => {
    if (!isPlaying) {
      paintCanvas(activeIdx, sceneElapsedSec, globalElapsedSec);
    }
  }, [activeIdx, globalElapsedSec, isPlaying, paintCanvas, sceneElapsedSec]);

  // Ensure fonts load cleanly once for crisp Indic canvas text
  useEffect(() => {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(() => {
        paintCanvas(activeIdx, sceneElapsedSec, globalElapsedSec);
      });
    }
  }, [activeIdx, globalElapsedSec, paintCanvas, sceneElapsedSec]);

  const loadSceneAudioBlobUrl = useCallback(
    async (audioUrl: string): Promise<string | null> => {
      const existing = audioBlobCacheRef.current.get(audioUrl);
      if (existing) return existing;
      try {
        const resp = await apiFetch(audioUrl);
        if (!resp.ok) return null;
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        audioBlobCacheRef.current.set(audioUrl, url);
        return url;
      } catch {
        return null;
      }
    },
    [apiFetch]
  );

  // Sync HTMLAudioElement whenever active scene or play state changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = muted;
    audio.playbackRate = playbackRate;
  }, [muted, playbackRate]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const scene = scenes[activeIdx];
    if (!isPlaying || viewMode !== 'interactive' || !scene?.audioUrl) {
      audio.pause();
      return;
    }

    let cancelled = false;
    (async () => {
      const url = await loadSceneAudioBlobUrl(scene.audioUrl!);
      if (cancelled || !url || !audioRef.current) return;
      if (audioRef.current.src !== url) {
        audioRef.current.src = url;
      }
      audioRef.current.muted = muted;
      audioRef.current.playbackRate = playbackRate;
      try {
        audioRef.current.currentTime = Math.min(sceneElapsedBeforePauseRef.current, Math.max(0, (scene.audioDurationSec || 20) - 0.1));
      } catch {
        // ignore seek before metadata
      }
      void audioRef.current.play().catch(() => undefined);
    })();

    return () => {
      cancelled = true;
    };
  }, [activeIdx, isPlaying, loadSceneAudioBlobUrl, muted, playbackRate, scenes, viewMode]);

  // Real-time animation & scene progression loop
  useEffect(() => {
    if (!isPlaying || viewMode !== 'interactive' || scenes.length === 0) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    sceneStartWallRef.current = performance.now();
    const initialOffset = sceneElapsedBeforePauseRef.current;
    const dur = sceneDurations[activeIdx] || 20;

    const step = (now: number) => {
      const audio = audioRef.current;
      const sceneHasAudio = Boolean(scenes[activeIdx]?.audioUrl);
      let localSec = initialOffset + ((now - sceneStartWallRef.current) / 1000) * playbackRate;
      if (sceneHasAudio && audio && !audio.paused && Number.isFinite(audio.currentTime) && audio.currentTime > 0) {
        localSec = audio.currentTime;
      }

      if (localSec >= dur) {
        if (activeIdx < scenes.length - 1) {
          sceneElapsedBeforePauseRef.current = 0;
          setSceneElapsedSec(0);
          setActiveIdx(activeIdx + 1);
          return;
        } else {
          sceneElapsedBeforePauseRef.current = 0;
          setSceneElapsedSec(dur);
          setIsPlaying(false);
          paintCanvas(activeIdx, dur, totalDurationSec);
          return;
        }
      }

      setSceneElapsedSec(localSec);
      sceneElapsedBeforePauseRef.current = localSec;
      paintCanvas(activeIdx, localSec, (sceneStarts[activeIdx] ?? 0) + localSec);
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [activeIdx, isPlaying, paintCanvas, playbackRate, sceneDurations, sceneStarts, scenes, totalDurationSec, viewMode]);

  const jumpToScene = (idx: number) => {
    const clamped = Math.max(0, Math.min(scenes.length - 1, idx));
    sceneElapsedBeforePauseRef.current = 0;
    setActiveIdx(clamped);
    setSceneElapsedSec(0);
    setViewMode('interactive');
    paintCanvas(clamped, 0, sceneStarts[clamped] ?? 0);
  };

  const handleTimelineScrub = (fraction: number) => {
    const clamped = Math.max(0, Math.min(1, fraction));
    const targetSec = clamped * totalDurationSec;
    let nextIdx = scenes.length - 1;
    for (let i = 0; i < scenes.length; i += 1) {
      if (targetSec < sceneStarts[i] + sceneDurations[i]) {
        nextIdx = i;
        break;
      }
    }
    const localSec = Math.max(0, targetSec - sceneStarts[nextIdx]);
    sceneElapsedBeforePauseRef.current = localSec;
    setActiveIdx(nextIdx);
    setSceneElapsedSec(localSec);
    if (audioRef.current && scenes[nextIdx]?.audioUrl) {
      try {
        audioRef.current.currentTime = localSec;
      } catch {
        // ignore
      }
    }
    paintCanvas(nextIdx, localSec, targetSec);
  };

  const handleTogglePlay = () => {
    if (viewMode === 'video') {
      setViewMode('interactive');
    }
    if (!isPlaying && activeIdx === scenes.length - 1 && sceneElapsedSec >= (sceneDurations[activeIdx] || 20) - 0.2) {
      sceneElapsedBeforePauseRef.current = 0;
      setActiveIdx(0);
      setSceneElapsedSec(0);
    }
    setIsPlaying((prev) => !prev);
  };

  const handleSynthesizeVoiceover = async (): Promise<TlmVideoOverviewContent | null> => {
    setSynthesizingVoice(true);
    setVoiceError(null);
    try {
      const resp = await apiFetch('/api/tlm/video/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId: asset.id }),
      });
      const data = (await resp.json()) as { ok?: boolean; asset?: TlmAsset; error?: string };
      if (!resp.ok || !data.asset) {
        throw new Error(data.error || 'Could not generate voiceover audio.');
      }
      if (onAssetUpdate) onAssetUpdate(data.asset);
      return data.asset.content as unknown as TlmVideoOverviewContent;
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Voiceover generation failed.');
      return null;
    } finally {
      setSynthesizingVoice(false);
    }
  };

  const triggerDownload = (url: string, ext: 'mp4' | 'webm') => {
    const a = document.createElement('a');
    a.href = url;
    const slug = (asset.title || 'video-overview')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    a.download = `${slug || 'video-overview'}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleBuildAndDownloadVideo = async () => {
    // If already rendered, download immediately with zero wait
    if (renderedVideo?.url) {
      triggerDownload(renderedVideo.url, renderedVideo.ext);
      setViewMode('video');
      return;
    }

    setIsPlaying(false);
    setRenderError(null);
    setVoiceError(null);

    let activeContent = content;
    if (!hasAllVoiceovers) {
      const refreshed = await handleSynthesizeVoiceover();
      if (refreshed) {
        activeContent = refreshed;
      }
    }

    const controller = new AbortController();
    renderAbortRef.current = controller;
    setRendering(true);
    setRenderProgress({ sceneIndex: 0, totalScenes: activeContent.scenes?.length || 1, percent: 0 });

    try {
      const result = await renderAndRecordVideo({
        content: activeContent,
        language: asset.language,
        apiFetch,
        showCaptions,
        signal: controller.signal,
        onProgress: setRenderProgress,
      });
      const url = URL.createObjectURL(result.blob);
      setRenderedVideo({ url, ext: result.ext, mimeType: result.mimeType });
      setViewMode('video');
      triggerDownload(url, result.ext);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setRenderError(err instanceof Error ? err.message : 'Could not render video.');
      }
    } finally {
      setRendering(false);
      setRenderProgress(null);
      renderAbortRef.current = null;
    }
  };

  return (
    <div className="space-y-4">
      <audio ref={audioRef} preload="auto" className="hidden" />

      {/* Top Action Bar: Voiceover + Direct Video Download + Player Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-slate-800">
          <Film className="w-4 h-4 text-emerald-800 shrink-0" />
          <span>{content.durationLabel || `${formatClock(totalDurationSec)} · ${scenes.length} ${s.scene}`}</span>
          {hasAnyVoiceover && (
            <span className="text-[11px] font-semibold text-emerald-800">
              · {content.narratorVoice || 'Voiceover Ready'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {renderedVideo && (
            <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('interactive')}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  viewMode === 'interactive' ? 'bg-slate-900 text-white' : 'text-slate-700'
                }`}
              >
                {s.interactivePlayer}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setViewMode('video');
                }}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  viewMode === 'video' ? 'bg-slate-900 text-white' : 'text-slate-700'
                }`}
              >
                {s.watchRenderedVideo}
              </button>
            </div>
          )}

          {!hasAllVoiceovers && (
            <button
              type="button"
              disabled={synthesizingVoice || rendering}
              onClick={() => void handleSynthesizeVoiceover()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white hover:bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 cursor-pointer disabled:opacity-60"
            >
              {synthesizingVoice ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{synthesizingVoice ? s.generatingVoiceover : s.generateVoiceover}</span>
            </button>
          )}

          {rendering ? (
            <button
              type="button"
              onClick={() => renderAbortRef.current?.abort()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>
                {s.cancel} ({renderProgress?.percent ?? 0}%)
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={synthesizingVoice || scenes.length === 0}
              onClick={() => void handleBuildAndDownloadVideo()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {renderedVideo
                  ? `${s.downloadVideo} (.${renderedVideo.ext.toUpperCase()})`
                  : s.downloadVideo}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Live Voiceover / Rendering Status */}
      {rendering && renderProgress && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-sky-950 tabular-nums">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {s.renderingVideo} ({s.scene} {renderProgress.sceneIndex + 1} / {renderProgress.totalScenes})
            </span>
            <span>{renderProgress.percent}%</span>
          </div>
          <div className="h-2 rounded-full bg-sky-200 overflow-hidden">
            <div
              className="h-full bg-sky-700 transition-all duration-150"
              style={{ width: `${renderProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {(voiceError || renderError) && (
        <p className="text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
          {renderError || voiceError}
        </p>
      )}

      {/* Side-by-Side Layout: Video Player + Full Scrollable Script */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left: Video Player Stage */}
        <div className="xl:col-span-7 space-y-3">
          {viewMode === 'video' && renderedVideo ? (
            <div className="rounded-2xl overflow-hidden border border-slate-300 bg-slate-950">
              <video
                controls
                playsInline
                src={renderedVideo.url}
                className="w-full aspect-video block bg-black"
              />
            </div>
          ) : (
            <div className="rounded-2xl overflow-hidden border border-slate-300 bg-white space-y-0">
              <div className="relative aspect-video bg-slate-100">
                <canvas
                  ref={canvasRef}
                  width={1280}
                  height={720}
                  onClick={handleTogglePlay}
                  className="w-full h-full block cursor-pointer"
                />
                {!isPlaying && (
                  <button
                    type="button"
                    aria-label={s.play}
                    onClick={handleTogglePlay}
                    className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-slate-950/75 hover:bg-slate-950 text-white flex items-center justify-center shadow-lg cursor-pointer transition-transform active:scale-95"
                  >
                    <Play className="w-7 h-7 ml-1 fill-white" />
                  </button>
                )}
              </div>

              {/* Controls Bar */}
              <div className="p-3 bg-slate-950 text-white space-y-2">
                <input
                  type="range"
                  min={0}
                  max={1000}
                  value={Math.round(overallProgress * 1000)}
                  onChange={(e) => handleTimelineScrub(Number(e.target.value) / 1000)}
                  aria-label="Video progress"
                  className="w-full accent-emerald-500 h-1.5 cursor-pointer"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => jumpToScene(activeIdx - 1)}
                      disabled={activeIdx === 0}
                      aria-label="Previous scene"
                      className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-40 cursor-pointer"
                    >
                      <SkipBack className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 font-bold cursor-pointer"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlaying ? s.pause : s.play}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToScene(activeIdx + 1)}
                      disabled={activeIdx >= scenes.length - 1}
                      aria-label="Next scene"
                      className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-40 cursor-pointer"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                    <span className="ml-1.5 font-mono tabular-nums text-slate-300">
                      {formatClock(globalElapsedSec)} / {formatClock(totalDurationSec)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPlaybackRate((prev) => (prev === 1 ? 1.25 : prev === 1.25 ? 1.5 : 1))
                      }
                      className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 font-semibold tabular-nums cursor-pointer"
                    >
                      {playbackRate}×
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCaptions((prev) => !prev)}
                      aria-pressed={showCaptions}
                      title={s.captions}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        showCaptions ? 'bg-emerald-700 text-white' : 'hover:bg-white/15 text-slate-300'
                      }`}
                    >
                      <Subtitles className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMuted((prev) => !prev)}
                      aria-pressed={muted}
                      aria-label="Toggle mute"
                      className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                    >
                      {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Synced Scrollable Video Script Alongside Player */}
        <div className="xl:col-span-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              {s.videoScript} ({scenes.length})
            </h4>
            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
              {formatClock(totalDurationSec)}
            </span>
          </div>

          <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
            {scenes.map((sc, idx) => {
              const active = idx === activeIdx && viewMode === 'interactive';
              return (
                <div
                  key={idx}
                  onClick={() => jumpToScene(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      jumpToScene(idx);
                    }
                  }}
                  className={`rounded-xl border p-3.5 space-y-2 cursor-pointer transition-colors ${
                    active
                      ? 'border-emerald-700 bg-white ring-1 ring-emerald-700/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-emerald-900">
                      {s.scene} {sc.sceneNumber ?? idx + 1} · {sc.durationSec} {s.seconds}
                      {sc.audioUrl ? ' · 🔊' : ''}
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <ReadAloudButton text={sc.narration} lang={ttsLang} />
                    </div>
                  </div>
                  <p className="text-sm font-bold text-slate-950 leading-snug">
                    {sc.heading || sc.onScreenText}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {sc.narration}
                  </p>
                  {sc.funAnalogy && (
                    <p className="text-xs text-emerald-950 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                      <strong>{s.funAnalogy}: </strong>
                      {sc.funAnalogy}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
