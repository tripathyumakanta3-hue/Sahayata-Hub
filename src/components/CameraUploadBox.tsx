import { useEffect, useRef, useState } from 'react';
import { Camera, Upload, RefreshCw, X, FileText } from 'lucide-react';
import type { Language } from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import {
  compressFileForUpload,
  compressMediaElementToJpeg,
  MAX_UPLOAD_IMAGE_WIDTH,
  UPLOAD_JPEG_QUALITY,
} from '../utils/imageCompression';
import { subscribeVoiceAction } from '../utils/voiceCommands';

interface CameraUploadBoxProps {
  lang: Language;
  value: string | null;
  fileName?: string | null;
  onChange: (dataUrl: string | null, fileName?: string | null) => void;
  accept?: string;
  defaultFacingMode?: 'environment' | 'user';
  largeMode?: boolean;
  cameraButtonLabel?: string;
  uploadButtonLabel?: string;
  helperText?: string;
  maxImageWidth?: number;
  jpegQuality?: number;
}

export function CameraUploadBox({
  lang,
  value,
  fileName,
  onChange,
  accept = 'image/*',
  defaultFacingMode = 'environment',
  largeMode = false,
  cameraButtonLabel,
  uploadButtonLabel,
  helperText,
  maxImageWidth = MAX_UPLOAD_IMAGE_WIDTH,
  jpegQuality = UPLOAD_JPEG_QUALITY,
}: CameraUploadBoxProps) {
  const t = TRANSLATIONS[lang];
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(defaultFacingMode);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(t.cameraError);
    }
  };

  const handleSwitchCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    startCamera(next);
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const dataUrl = compressMediaElementToJpeg(
      video,
      video.videoWidth,
      video.videoHeight,
      maxImageWidth,
      jpegQuality
    );
    onChange(dataUrl, 'camera-capture.jpg');
    stopCamera();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCameraError(null);

    try {
      const dataUrl = await compressFileForUpload(
        file,
        maxImageWidth,
        jpegQuality
      );
      onChange(dataUrl, file.name);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onChange(reader.result, file.name);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const voiceHandlersRef = useRef({
    cameraOpen,
    startCamera,
    stopCamera,
    handleCaptureFrame,
  });
  voiceHandlersRef.current = {
    cameraOpen,
    startCamera,
    stopCamera,
    handleCaptureFrame,
  };

  useEffect(() => {
    return subscribeVoiceAction((detail) => {
      const container = containerRef.current;
      if (!container || container.offsetParent === null) return;

      const {
        cameraOpen: isOpen,
        startCamera: openCam,
        stopCamera: closeCam,
        handleCaptureFrame: capture,
      } = voiceHandlersRef.current;

      if (detail.action === 'start_camera' && !detail.handled) {
        detail.handled = true;
        container.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (!isOpen) {
          void openCam();
        }
      } else if (detail.action === 'capture_photo' && !detail.handled && isOpen) {
        detail.handled = true;
        capture();
      } else if (detail.action === 'close_camera' && !detail.handled && isOpen) {
        detail.handled = true;
        closeCam();
      }
    });
  }, []);

  const isImagePreview = value && value.startsWith('data:image/');

  return (
    <div ref={containerRef} className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        onChange={handleFileSelect}
        className="hidden"
      />

      {cameraOpen ? (
        <div className="rounded-xl border border-slate-300 bg-slate-950 overflow-hidden">
          <div className="relative aspect-video max-h-[380px] w-full bg-slate-950 flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-900">
            <button
              type="button"
              onClick={handleSwitchCamera}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 text-slate-100 text-sm font-semibold hover:bg-slate-700 whitespace-nowrap cursor-pointer min-h-[44px]"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{t.switchCamera}</span>
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-700 text-white text-sm font-semibold hover:bg-slate-600 whitespace-nowrap cursor-pointer min-h-[44px]"
              >
                <X className="w-4 h-4" />
                <span>{t.closeCamera}</span>
              </button>
              <button
                type="button"
                onClick={handleCaptureFrame}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-emerald-600 text-white text-base font-semibold hover:bg-emerald-500 whitespace-nowrap cursor-pointer min-h-[48px]"
              >
                <Camera className="w-5 h-5" />
                <span>{t.capturePhoto}</span>
              </button>
            </div>
          </div>
        </div>
      ) : value ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            {isImagePreview ? (
              <img
                src={value}
                alt={fileName || 'Uploaded preview'}
                referrerPolicy="no-referrer"
                className="w-full sm:w-48 h-40 object-cover rounded-lg border border-slate-200 bg-white"
              />
            ) : (
              <div className="w-full sm:w-48 h-32 rounded-lg border border-slate-200 bg-white flex flex-col items-center justify-center p-3 text-slate-700">
                <FileText className="w-10 h-10 text-emerald-700 mb-2" />
                <span className="text-xs font-medium text-center truncate max-w-full">
                  {fileName || 'Document Attached'}
                </span>
              </div>
            )}

            <div className="flex-1 space-y-3">
              <p className="text-sm font-medium text-slate-700 truncate">
                {fileName || 'Captured Image'}
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => startCamera()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[44px]"
                >
                  <Camera className="w-4 h-4" />
                  <span>{t.retakePhoto}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-100 whitespace-nowrap cursor-pointer min-h-[44px]"
                >
                  <Upload className="w-4 h-4" />
                  <span>{t.uploadFile}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChange(null, null)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm font-semibold hover:bg-red-100 whitespace-nowrap cursor-pointer min-h-[44px]"
                >
                  <X className="w-4 h-4" />
                  <span>{t.removeFile}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/80 ${
            largeMode ? 'p-6 sm:p-8' : 'p-5 sm:p-6'
          }`}
        >
          {helperText && (
            <p className={`${largeMode ? 'text-lg' : 'text-sm'} text-slate-700 mb-4 font-medium`}>
              {helperText}
            </p>
          )}
          <div className={`grid gap-3 ${largeMode ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
            <button
              type="button"
              onClick={() => startCamera()}
              className={`inline-flex items-center justify-center gap-3 rounded-xl bg-emerald-800 text-white font-semibold hover:bg-emerald-900 transition-colors cursor-pointer ${
                largeMode ? 'px-6 py-6 text-xl min-h-[76px]' : 'px-5 py-3.5 text-base min-h-[52px]'
              }`}
            >
              <Camera className={largeMode ? 'w-7 h-7 shrink-0' : 'w-5 h-5 shrink-0'} />
              <span>{cameraButtonLabel || t.openCamera}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`inline-flex items-center justify-center gap-3 rounded-xl border-2 border-slate-300 bg-white text-slate-900 font-semibold hover:bg-slate-100 transition-colors cursor-pointer ${
                largeMode ? 'px-6 py-6 text-xl min-h-[76px]' : 'px-5 py-3.5 text-base min-h-[52px]'
              }`}
            >
              <Upload className={largeMode ? 'w-7 h-7 shrink-0' : 'w-5 h-5 shrink-0'} />
              <span>{uploadButtonLabel || t.uploadFile}</span>
            </button>
          </div>
        </div>
      )}

      {cameraError && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950"
        >
          {cameraError}
        </div>
      )}
    </div>
  );
}
