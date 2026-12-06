import type { DatasetCategory, DetectionVerdict, ReviewStatus } from '../types';

const CW_DB_NAME = 'cleanwatch_dataset_db';
const CW_DB_STORE = 'videos';
const CW_DEFAULT_META_KEY = 'cleanwatch.dataset.defaultMeta';

export interface StoredVideoRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  duration: number;
  thumbnailUrl: string;
  category: DatasetCategory;
  eventTimestamp: number;
  locationId: string;
  locationName: string;
  cameraId?: string;
  zoneName?: string;
  confidenceScore?: number;
  wasteEstimate?: string;
  subjectDescription?: string;
  demoNotes?: string;
  reviewStatus?: ReviewStatus;
  detectionVerdict?: DetectionVerdict;
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  linkedIncidentId?: string;
  createdAt: string;
  blob: Blob;
}

export interface DefaultAssetMeta {
  assetPath?: string;
  category?: DatasetCategory;
  eventTimestamp?: number;
  locationId?: string;
  locationName?: string;
  cameraId?: string;
  zoneName?: string;
  confidenceScore?: number;
  wasteEstimate?: string;
  subjectDescription?: string;
  demoNotes?: string;
  reviewStatus?: ReviewStatus;
  detectionVerdict?: DetectionVerdict;
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  linkedIncidentId?: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(CW_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CW_DB_STORE)) {
        db.createObjectStore(CW_DB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGetAllVideos(): Promise<StoredVideoRecord[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CW_DB_STORE, 'readonly');
      const req = tx.objectStore(CW_DB_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function idbPutVideo(record: StoredVideoRecord): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CW_DB_STORE, 'readwrite');
      tx.objectStore(CW_DB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota issues in restricted environments
  }
}

export async function idbDeleteVideo(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CW_DB_STORE, 'readwrite');
      tx.objectStore(CW_DB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export function loadDefaultMeta(): DefaultAssetMeta | null {
  try {
    const raw = localStorage.getItem(CW_DEFAULT_META_KEY);
    return raw ? (JSON.parse(raw) as DefaultAssetMeta) : null;
  } catch {
    return null;
  }
}

export function saveDefaultMeta(meta: DefaultAssetMeta): void {
  try {
    localStorage.setItem(CW_DEFAULT_META_KEY, JSON.stringify(meta));
  } catch {}
}

export function extractVideoMetadataAndThumb(
  srcUrl: string,
  preferredThumbSec?: number,
): Promise<{ duration: number; thumbnailUrl: string }> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    let done = false;

    const finish = (duration: number, thumbnailUrl: string) => {
      if (done) return;
      done = true;
      try {
        v.removeAttribute('src');
        v.load();
      } catch {}
      resolve({ duration: Number.isFinite(duration) ? duration : 0, thumbnailUrl });
    };

    const timer = window.setTimeout(() => finish(v.duration || 0, ''), 5000);

    v.onloadedmetadata = () => {
      const dur = Number.isFinite(v.duration) ? v.duration : 0;
      const seekTo =
        preferredThumbSec !== undefined && dur > preferredThumbSec + 0.2
          ? preferredThumbSec
          : dur > 1.2
            ? Math.min(1.0, dur * 0.2)
            : 0;
      try {
        v.currentTime = seekTo;
      } catch {
        window.clearTimeout(timer);
        finish(dur, '');
      }
    };

    v.onseeked = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(v.duration) ? v.duration : 0;
      let thumb = '';
      try {
        const vw = v.videoWidth || 320;
        const vh = v.videoHeight || 180;
        const tw = 320;
        const th = Math.max(100, Math.round((vh / vw) * tw));
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(v, 0, 0, tw, th);
          thumb = canvas.toDataURL('image/jpeg', 0.82);
        }
      } catch {}
      finish(dur, thumb);
    };

    v.onerror = () => {
      window.clearTimeout(timer);
      finish(0, '');
    };

    v.src = srcUrl;
  });
}

export function captureVideoFrame(videoEl: HTMLVideoElement | null, fallbackText: string): string {
  if (videoEl && videoEl.readyState >= 2) {
    try {
      const vw = videoEl.videoWidth || 640;
      const vh = videoEl.videoHeight || 360;
      const maxW = 640;
      const scale = vw > maxW ? maxW / vw : 1;
      const cw = Math.round(vw * scale);
      const ch = Math.round(vh * scale);
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoEl, 0, 0, cw, ch);
        return canvas.toDataURL('image/jpeg', 0.84);
      }
    } catch {}
  }

  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 360;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0B1220';
    ctx.fillRect(0, 0, 640, 360);
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, 604, 324);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 18px sans-serif';
    ctx.fillText('EVIDENCE FRAME CAPTURED', 36, 165);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '14px sans-serif';
    ctx.fillText(fallbackText || 'Annotated Dataset Frame', 36, 196);
    return c.toDataURL('image/jpeg', 0.85);
  }
  return '';
}

function drawSyntheticScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tSec: number,
): void {
  // Street scene backdrop (twilight urban alley / municipal bin zone)
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0F172A');
  sky.addColorStop(0.58, '#1E293B');
  sky.addColorStop(1, '#111827');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Pavement & kerb
  ctx.fillStyle = '#1F2937';
  ctx.fillRect(0, h * 0.62, w, h * 0.38);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  ctx.lineTo(w, h * 0.62);
  ctx.stroke();

  // Municipal boundary wall + signage
  ctx.fillStyle = '#273549';
  ctx.fillRect(28, h * 0.25, w - 56, h * 0.37);
  ctx.fillStyle = '#334155';
  ctx.fillRect(w * 0.72, h * 0.32, 92, 42);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 10px monospace';
  ctx.fillText('NO DUMPING', w * 0.72 + 12, h * 0.32 + 24);

  // Streetlight cone
  const cone = ctx.createRadialGradient(w * 0.45, h * 0.14, 8, w * 0.45, h * 0.6, w * 0.48);
  cone.addColorStop(0, 'rgba(248, 250, 252, 0.18)');
  cone.addColorStop(1, 'rgba(248, 250, 252, 0)');
  ctx.fillStyle = cone;
  ctx.fillRect(0, 0, w, h);

  // Moving person silhouette + CVAT bounding box
  const progress = Math.min(1, tSec / 5.0);
  const px = 110 + progress * 175;
  const py = h * 0.5;

  // Person body
  ctx.fillStyle = '#94A3B8';
  ctx.beginPath();
  ctx.arc(px + 20, py + 12, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#64748B';
  ctx.fillRect(px + 8, py + 24, 24, 46);
  ctx.fillStyle = '#475569';
  ctx.fillRect(px + 10, py + 70, 8, 30);
  ctx.fillRect(px + 22, py + 70, 8, 30);

  // Person CVAT box
  ctx.strokeStyle = '#3B82F6';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py - 2, 44, 106);
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(px, py - 20, 82, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 11px monospace';
  ctx.fillText('person 0.94', px + 4, py - 7);

  // Garbage bag appears & drops around t >= 2.2s
  const dropped = tSec >= 3.0;
  const bx = dropped ? 295 : px + 34;
  const by = dropped ? h * 0.72 : py + 44;

  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.ellipse(bx + 18, by + 16, 18, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Garbage bag CVAT box (turns alert red at event threshold)
  const isEvent = tSec >= 3.0;
  ctx.strokeStyle = isEvent ? '#EF4444' : '#F59E0B';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx - 2, by, 40, 34);
  ctx.fillStyle = isEvent ? '#DC2626' : '#D97706';
  ctx.fillRect(bx - 2, by - 18, 104, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 11px monospace';
  ctx.fillText('garbage_bag 0.91', bx + 2, by - 5);

  // Camera OSD header inside video frame
  ctx.fillStyle = 'rgba(11, 18, 32, 0.72)';
  ctx.fillRect(12, 12, 240, 26);
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 12px monospace';
  ctx.fillText(`CAM-LOC-01  00:${String(Math.floor(tSec)).padStart(2, '0')}.${Math.floor((tSec % 1) * 10)}`, 20, 29);

  if (tSec >= 3.0) {
    ctx.fillStyle = 'rgba(220, 38, 38, 0.9)';
    ctx.fillRect(12, h - 40, 275, 26);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 12px monospace';
    ctx.fillText('PATTERN: PERSON_DIRECT_DUMPING', 20, h - 23);
  }
}

async function generateSyntheticAnnotatedClip(): Promise<{
  objectUrl: string;
  size: number;
  duration: number;
  thumbnailUrl: string;
  mimeType: string;
} | null> {
  if (
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    !('captureStream' in HTMLCanvasElement.prototype)
  ) {
    return null;
  }

  try {
    const w = 640;
    const h = 360;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Render initial thumbnail at t=3.2s
    drawSyntheticScene(ctx, w, h, 3.2);
    const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.8);

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : '';

    const stream = canvas.captureStream(15);
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const durationSec = 5.5;
    const recordedBlob = await new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
      };
      recorder.start(100);
      const start = performance.now();
      const tick = () => {
        const elapsed = (performance.now() - start) / 1000;
        drawSyntheticScene(ctx, w, h, Math.min(elapsed, durationSec));
        if (elapsed < durationSec) {
          window.setTimeout(tick, 66);
        } else {
          try {
            recorder.stop();
          } catch {
            resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
          }
        }
      };
      tick();
    });

    const objectUrl = URL.createObjectURL(recordedBlob);
    return {
      objectUrl,
      size: recordedBlob.size,
      duration: durationSec,
      thumbnailUrl,
      mimeType: recordedBlob.type || 'video/webm',
    };
  } catch {
    return null;
  }
}

export async function probeOrBuildDefaultAsset(): Promise<{
  available: boolean;
  objectUrl: string;
  isBlob: boolean;
  size: number;
  duration: number;
  thumbnailUrl: string;
  mimeType: string;
  name: string;
}> {
  const candidates = [
    { path: '/assets/aistudio/vid0473_annotated_168fac61.mp4', name: 'vid0473_annotated.mp4', fallbackDur: 8.64 },
    { path: './vid0473_annotated.mp4', name: 'vid0473_annotated.mp4', fallbackDur: 8.64 },
  ];

  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    for (const candidate of candidates) {
      try {
        const resp = await fetch(candidate.path, { method: 'HEAD' });
        const ctype = resp.headers.get('content-type') || '';
        if (resp.ok && !ctype.includes('text/html')) {
          const contentLen = Number(resp.headers.get('content-length') || 0);
          const info = await extractVideoMetadataAndThumb(candidate.path, 6.0);
          return {
            available: true,
            objectUrl: candidate.path,
            isBlob: false,
            size: Number.isFinite(contentLen) && contentLen > 0 ? contentLen : 1911263,
            duration: info.duration > 0 ? info.duration : candidate.fallbackDur,
            thumbnailUrl: info.thumbnailUrl,
            mimeType: ctype.includes('video/') ? ctype : 'video/mp4',
            name: candidate.name,
          };
        }
      } catch {}
    }
  }

  // Fallback: generate a real playable CVAT-annotated sample WebM in browser so Demo Mode works out of the box
  const synthetic = await generateSyntheticAnnotatedClip();
  if (synthetic) {
    return {
      available: true,
      objectUrl: synthetic.objectUrl,
      isBlob: true,
      size: synthetic.size,
      duration: synthetic.duration,
      thumbnailUrl: synthetic.thumbnailUrl,
      mimeType: synthetic.mimeType,
      name: 'vid0473_annotated_sample.webm',
    };
  }

  return {
    available: false,
    objectUrl: '',
    isBlob: false,
    size: 0,
    duration: 0,
    thumbnailUrl: '',
    mimeType: 'video/mp4',
    name: 'vid0473_annotated.mp4',
  };
}
