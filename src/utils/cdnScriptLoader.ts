// ============================================================================
// ON-DEMAND EXTERNAL CDN SCRIPT LOADER
// Keeps heavy client-side ML & conversion runtimes (TensorFlow.js, coco-ssd,
// face-api, heic2any) out of the production build bundle and loads them by URL
// only when the user opens that specific feature.
// ============================================================================

const inflightLoads = new Map<string, Promise<void>>();

export function loadExternalScript(src: string): Promise<void> {
  if (typeof document === 'undefined') {
    return Promise.reject(new Error('External scripts can only be loaded in a browser environment.'));
  }

  const existing = document.querySelector<HTMLScriptElement>(`script[data-cdn-src="${src}"]`);
  if (existing && existing.dataset.loaded === 'true') {
    return Promise.resolve();
  }

  const inflight = inflightLoads.get(src);
  if (inflight) {
    return inflight;
  }

  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.cdnSrc = src;

    script.onload = () => {
      script.dataset.loaded = 'true';
      inflightLoads.delete(src);
      resolve();
    };

    script.onerror = () => {
      script.remove();
      inflightLoads.delete(src);
      reject(new Error(`Failed to load runtime script from ${src}`));
    };

    document.head.appendChild(script);
  });

  inflightLoads.set(src, promise);
  return promise;
}
