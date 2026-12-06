import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Flag,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { formatVideoTime } from '../../utils/formatters';
import {
  buildFrameFilename,
  clampFrameTime,
  downloadCanvasFrame,
  formatPreciseVideoTime,
  FRAME_STEP_SECONDS,
  stepFrameTimestamp,
} from '../../utils/footageDownload';
import { Button } from '../ui/Primitives';

export interface FramePickerModalProps {
  open: boolean;
  onClose: () => void;
  videoUrl: string;
  baseName: string;
  initialTimestampSec?: number;
  eventTimestampSec?: number;
}

export function FramePickerModal({
  open,
  onClose,
  videoUrl,
  baseName,
  initialTimestampSec,
  eventTimestampSec,
}: FramePickerModalProps) {
  const toast = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const seekedInitRef = useRef(false);

  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [frameReady, setFrameReady] = useState(false);
  const [seeking, setSeeking] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);

  const drawFrame = useCallback(() => {
    const v = videoRef.current;
    const canvas = canvasRef.current;
    if (!v || !canvas || v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) return false;
    if (canvas.width !== v.videoWidth || canvas.height !== v.videoHeight) {
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    setDimensions((prev) =>
      prev && prev.width === v.videoWidth && prev.height === v.videoHeight
        ? prev
        : { width: v.videoWidth, height: v.videoHeight },
    );
    setFrameReady(true);
    setSeeking(false);
    return true;
  }, []);

  const scheduleDrawAfterSeek = useCallback(() => {
    const v = videoRef.current as (HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
    }) | null;
    if (!v) return;
    if (typeof v.requestVideoFrameCallback === 'function') {
      let done = false;
      v.requestVideoFrameCallback(() => {
        if (done) return;
        done = true;
        drawFrame();
      });
      window.setTimeout(() => {
        if (!done) {
          done = true;
          drawFrame();
        }
      }, 65);
    } else {
      window.requestAnimationFrame(() => {
        drawFrame();
      });
    }
  }, [drawFrame]);

  useEffect(() => {
    if (!open) return;
    seekedInitRef.current = false;
    setFrameReady(false);
    setSeeking(true);
    setLoadError(false);
    setPlaying(false);
    setDimensions(null);
    const startSec =
      typeof initialTimestampSec === 'number' && Number.isFinite(initialTimestampSec) && initialTimestampSec > 0
        ? initialTimestampSec
        : 0;
    setCurrentTime(startSec);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [open, videoUrl, initialTimestampSec, onClose]);

  useEffect(() => {
    if (!open || !playing) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }
    const tick = () => {
      const v = videoRef.current;
      if (!v || v.paused || v.ended) {
        setPlaying(false);
        return;
      }
      setCurrentTime(v.currentTime || 0);
      drawFrame();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [open, playing, drawFrame]);

  const seekTo = useCallback(
    (targetSec: number) => {
      const v = videoRef.current;
      if (!v) return;
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : duration;
      const clamped = clampFrameTime(targetSec, dur);
      if (!v.paused) {
        v.pause();
        setPlaying(false);
      }
      setSeeking(true);
      setCurrentTime(clamped);
      try {
        if (Math.abs(v.currentTime - clamped) < 0.005) {
          scheduleDrawAfterSeek();
        } else {
          v.currentTime = clamped;
        }
      } catch {
        setSeeking(false);
      }
    },
    [duration, scheduleDrawAfterSeek],
  );

  const handleTogglePlay = async () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      if (v.ended) v.currentTime = 0;
      try {
        await v.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    } else {
      v.pause();
      setPlaying(false);
      setCurrentTime(v.currentTime || 0);
      scheduleDrawAfterSeek();
    }
  };

  const handleDownload = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !frameReady) return;
    setExporting(true);
    try {
      drawFrame();
      const res = await downloadCanvasFrame(canvas, baseName, currentTime);
      if (res.ok) {
        toast.push({
          variant: 'success',
          title: 'Particular frame downloaded',
          description: res.filename,
        });
        onClose();
      } else {
        toast.push({
          variant: 'warning',
          title: 'Could not export frame',
          description: 'Wait for the preview frame to finish decoding and try again.',
        });
      }
    } finally {
      setExporting(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const targetFilename = buildFrameFilename(baseName, currentTime);
  const eventPct =
    typeof eventTimestampSec === 'number' && duration > 0
      ? Math.min(100, Math.max(0, (eventTimestampSec / duration) * 100))
      : null;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="frame-picker-title"
        className="relative flex w-full max-w-3xl flex-col rounded-card border border-line bg-surface shadow-raised"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
          <div className="min-w-0">
            <h2 id="frame-picker-title" className="text-card-title text-content">
              Select Particular Frame to Download
            </h2>
            <p className="mt-0.5 truncate text-meta text-content-muted">
              Scrub the timeline or step frame-by-frame to capture the exact frame from {baseName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close frame selector"
            className="rounded-btn p-1 text-content-muted transition hover:bg-elevated hover:text-content"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <video
          ref={videoRef}
          src={videoUrl}
          muted
          playsInline
          preload="auto"
          aria-hidden="true"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
            setDuration(dur);
          }}
          onLoadedData={(e) => {
            const v = e.currentTarget;
            const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
            if (dur > 0) setDuration(dur);
            if (!seekedInitRef.current) {
              seekedInitRef.current = true;
              const preferred =
                typeof initialTimestampSec === 'number' && Number.isFinite(initialTimestampSec) && initialTimestampSec > 0
                  ? clampFrameTime(initialTimestampSec, dur)
                  : dur > 0.1
                    ? 0.08
                    : 0;
              setCurrentTime(preferred);
              if (preferred > 0 && Math.abs(v.currentTime - preferred) > 0.01) {
                try {
                  v.currentTime = preferred;
                  return;
                } catch {}
              }
            }
            scheduleDrawAfterSeek();
          }}
          onSeeked={(e) => {
            setCurrentTime(e.currentTarget.currentTime || 0);
            scheduleDrawAfterSeek();
          }}
          onEnded={() => {
            setPlaying(false);
            scheduleDrawAfterSeek();
          }}
          onError={() => {
            setLoadError(true);
            setSeeking(false);
          }}
          className="pointer-events-none fixed -left-[9999px] top-0 h-px w-px opacity-0"
        />

        <div className="space-y-4 px-6 py-4">
          <div className="relative aspect-video w-full overflow-hidden rounded-btn border border-line bg-video">
            <canvas
              ref={canvasRef}
              aria-label={`Selected frame preview at ${formatPreciseVideoTime(currentTime)}`}
              className="h-full w-full object-contain"
            />

            <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
              <span className="rounded bg-video/85 px-2.5 py-1 font-[var(--font-mono)] text-[11px] font-medium text-white tnum">
                Frame @ {formatPreciseVideoTime(currentTime)}
                {dimensions ? ` · ${dimensions.width}×${dimensions.height}` : ''}
              </span>
              {seeking && !loadError ? (
                <span className="rounded bg-accent-strong/90 px-2 py-1 text-[11px] font-medium text-white">
                  Decoding frame…
                </span>
              ) : null}
            </div>

            {loadError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-video/95 px-6 text-center">
                <Film className="h-8 w-8 text-content-muted" aria-hidden="true" />
                <p className="text-body font-medium text-content">Unable to decode frames from this video source</p>
                <p className="text-meta text-content-muted">
                  Try downloading the full video clip instead, or upload an MP4/WebM file.
                </p>
              </div>
            ) : !frameReady ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="rounded-btn border border-line bg-surface/90 px-3 py-1.5 text-meta text-content-secondary">
                  Loading video frame preview…
                </span>
              </div>
            ) : null}
          </div>

          <div className="space-y-3 rounded-btn border border-line bg-canvas/50 p-3.5">
            <div className="flex items-center gap-3">
              <span className="w-14 font-[var(--font-mono)] text-meta text-content-secondary tnum">
                {formatPreciseVideoTime(currentTime)}
              </span>
              <div className="relative flex flex-1 items-center">
                <input
                  type="range"
                  min={0}
                  max={duration > 0 ? duration : 1}
                  step={0.04}
                  disabled={duration <= 0 || loadError}
                  value={Math.min(currentTime, duration || 1)}
                  onChange={(e) => seekTo(parseFloat(e.target.value) || 0)}
                  aria-label="Select video frame timestamp"
                  className="cw-range w-full"
                />
                {eventPct !== null ? (
                  <span
                    title={`Detected event at ${formatVideoTime(eventTimestampSec || 0)}`}
                    className="pointer-events-none absolute top-1/2 h-3.5 w-1.5 -translate-y-1/2 rounded bg-alert"
                    style={{ left: `calc(${eventPct}% - 3px)` }}
                  />
                ) : null}
              </div>
              <span className="w-14 text-right font-[var(--font-mono)] text-meta text-content-muted tnum">
                {formatPreciseVideoTime(duration)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!frameReady || loadError}
                  onClick={() => seekTo(stepFrameTimestamp(currentTime, -1, duration))}
                  icon={<SkipBack className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  -1s
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!frameReady || loadError}
                  onClick={() => seekTo(stepFrameTimestamp(currentTime, -FRAME_STEP_SECONDS, duration))}
                  icon={<ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  -1 Frame
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!frameReady || loadError}
                  onClick={() => void handleTogglePlay()}
                  icon={playing ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  {playing ? 'Pause' : 'Play'}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!frameReady || loadError}
                  onClick={() => seekTo(stepFrameTimestamp(currentTime, FRAME_STEP_SECONDS, duration))}
                  iconRight={<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  +1 Frame
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!frameReady || loadError}
                  onClick={() => seekTo(stepFrameTimestamp(currentTime, 1, duration))}
                  iconRight={<SkipForward className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  +1s
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!frameReady || loadError}
                  onClick={() => seekTo(duration > 0.1 ? 0.04 : 0)}
                  icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Start
                </Button>
                {typeof eventTimestampSec === 'number' && eventTimestampSec > 0 && duration >= eventTimestampSec ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!frameReady || loadError}
                    onClick={() => seekTo(eventTimestampSec)}
                    icon={<Flag className="h-3.5 w-3.5 text-alert" aria-hidden="true" />}
                  >
                    Event @ {formatVideoTime(eventTimestampSec)}
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-3.5">
          <p className="min-w-0 truncate font-[var(--font-mono)] text-meta text-content-muted tnum">
            {targetFilename}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose} disabled={exporting}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={exporting}
              disabled={!frameReady || loadError}
              onClick={() => void handleDownload()}
              icon={<Download className="h-4 w-4" aria-hidden="true" />}
            >
              {exporting ? 'Saving Frame…' : 'Download Selected Frame (.jpg)'}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
