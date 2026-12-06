import { captureVideoFrame } from './videoStorage';

export const FRAME_STEP_SECONDS = 1 / 25;

export function sanitizeFilenamePart(input: string): string {
  const cleaned = input
    .trim()
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'cleanwatch_footage';
}

export function clampFrameTime(seconds: number, durationSec: number): number {
  const safeDur = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const val = Number.isFinite(seconds) ? seconds : 0;
  const clamped = safeDur > 0 ? Math.min(safeDur, Math.max(0, val)) : Math.max(0, val);
  return Number(clamped.toFixed(3));
}

export function stepFrameTimestamp(currentSec: number, deltaSec: number, durationSec: number): number {
  return clampFrameTime((Number.isFinite(currentSec) ? currentSec : 0) + deltaSec, durationSec);
}

export function formatPreciseVideoTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const totalTenths = Math.round(seconds * 10);
  const mins = Math.floor(totalTenths / 600);
  const secs = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function formatFilenameTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}m${String(secs).padStart(2, '0')}s`;
}

export function buildFrameFilename(baseName: string, timestampSec?: number): string {
  const stem = sanitizeFilenamePart(baseName);
  if (typeof timestampSec === 'number' && Number.isFinite(timestampSec) && timestampSec >= 0) {
    return `${stem}-frame-${formatFilenameTimestamp(timestampSec)}.jpg`;
  }
  return `${stem}-frame.jpg`;
}

export function buildVideoFilename(baseName: string, mimeType?: string): string {
  const trimmed = (baseName || '').trim();
  const extMatch = trimmed.match(/\.([a-z0-9]{2,5})$/i);
  const inferredExt =
    extMatch?.[1]?.toLowerCase() ||
    (mimeType?.includes('webm')
      ? 'webm'
      : mimeType?.includes('quicktime')
        ? 'mov'
        : mimeType?.includes('ogg')
          ? 'ogv'
          : 'mp4');
  const stem = sanitizeFilenamePart(trimmed || 'cleanwatch_footage');
  return `${stem}.${inferredExt}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {}
  }, 1500);
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.94): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
    } catch {
      resolve(null);
    }
  });
}

function isCanvasMostlyBlack(canvas: HTMLCanvasElement): boolean {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx || canvas.width === 0 || canvas.height === 0) return true;
    const cols = 5;
    const rows = 5;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = Math.min(canvas.width - 1, Math.floor(((c + 0.5) / cols) * canvas.width));
        const y = Math.min(canvas.height - 1, Math.floor(((r + 0.5) / rows) * canvas.height));
        const px = ctx.getImageData(x, y, 1, 1).data;
        if (px[0] > 4 || px[1] > 4 || px[2] > 4) return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [header, data] = dataUrl.split(',');
    if (!header || !data) return null;
    const mimeMatch = header.match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const binary = atob(data);
    const arr = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      arr[i] = binary.charCodeAt(i);
    }
    return new Blob([arr], { type: mime });
  } catch {
    return null;
  }
}

export async function downloadCanvasFrame(
  canvas: HTMLCanvasElement,
  baseName: string,
  timestampSec?: number,
): Promise<{ ok: boolean; filename: string; timestampSec?: number }> {
  const filename = buildFrameFilename(baseName, timestampSec);
  const blob = await canvasToJpegBlob(canvas, 0.94);
  if (!blob) return { ok: false, filename, timestampSec };
  triggerBlobDownload(blob, filename);
  return { ok: true, filename, timestampSec };
}

export async function captureFrameBlobFromVideo(
  videoEl: HTMLVideoElement | null | undefined,
  fallbackImageUrl?: string,
  fallbackLabel?: string,
): Promise<Blob | null> {
  if (videoEl && videoEl.readyState >= 2) {
    try {
      const vw = videoEl.videoWidth || 1280;
      const vh = videoEl.videoHeight || 720;
      const canvas = document.createElement('canvas');
      canvas.width = vw;
      canvas.height = vh;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoEl, 0, 0, vw, vh);
        if (!isCanvasMostlyBlack(canvas) || !fallbackImageUrl) {
          const blob = await canvasToJpegBlob(canvas, 0.94);
          if (blob) return blob;
        }
      }
    } catch {}
  }

  if (fallbackImageUrl && !fallbackImageUrl.startsWith('simulated://')) {
    if (fallbackImageUrl.startsWith('data:')) {
      const b = dataUrlToBlob(fallbackImageUrl);
      if (b) return b;
    } else {
      try {
        const resp = await fetch(fallbackImageUrl);
        if (resp.ok) return await resp.blob();
      } catch {}
    }
  }

  const fallbackDataUrl = captureVideoFrame(null, fallbackLabel || 'CleanWatch AI Evidence Frame');
  return fallbackDataUrl ? dataUrlToBlob(fallbackDataUrl) : null;
}

export async function downloadParticularFrame(options: {
  videoEl?: HTMLVideoElement | null;
  fallbackImageUrl?: string;
  baseName: string;
  timestampSec?: number;
  fallbackLabel?: string;
}): Promise<{ ok: boolean; filename: string; timestampSec?: number }> {
  const liveSec =
    options.videoEl && options.videoEl.readyState >= 2 && Number.isFinite(options.videoEl.currentTime)
      ? options.videoEl.currentTime
      : options.timestampSec;
  const filename = buildFrameFilename(options.baseName, liveSec);
  const blob = await captureFrameBlobFromVideo(
    options.videoEl,
    options.fallbackImageUrl,
    options.fallbackLabel || options.baseName,
  );
  if (!blob) return { ok: false, filename, timestampSec: liveSec };
  triggerBlobDownload(blob, filename);
  return { ok: true, filename, timestampSec: liveSec };
}

export async function downloadEntireVideo(options: {
  videoUrl?: string;
  baseName: string;
  mimeType?: string;
}): Promise<{ ok: boolean; filename: string }> {
  const filename = buildVideoFilename(options.baseName, options.mimeType);
  if (!options.videoUrl || options.videoUrl.startsWith('simulated://')) {
    return { ok: false, filename };
  }

  if (options.videoUrl.startsWith('blob:')) {
    const a = document.createElement('a');
    a.href = options.videoUrl;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return { ok: true, filename };
  }

  try {
    const resp = await fetch(options.videoUrl);
    if (!resp.ok) return { ok: false, filename };
    const blob = await resp.blob();
    triggerBlobDownload(blob, filename);
    return { ok: true, filename };
  } catch {
    return { ok: false, filename };
  }
}
