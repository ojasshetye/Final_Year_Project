import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, Film, Image } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { cn } from '../../utils/formatters';
import { downloadEntireVideo, downloadParticularFrame } from '../../utils/footageDownload';
import { FramePickerModal } from './FramePickerModal';

export interface DownloadFootageControlProps {
  baseName: string;
  videoUrl?: string;
  mimeType?: string;
  videoEl?: HTMLVideoElement | null;
  getVideoEl?: () => HTMLVideoElement | null;
  fallbackImageUrl?: string;
  timestampSec?: number;
  fallbackLabel?: string;
  size?: 'sm' | 'md';
  variant?: 'secondary' | 'primary' | 'ghost';
  className?: string;
  align?: 'left' | 'right';
  placement?: 'down' | 'up';
}

export function DownloadFootageControl({
  baseName,
  videoUrl,
  mimeType,
  videoEl,
  getVideoEl,
  fallbackImageUrl,
  timestampSec,
  fallbackLabel,
  size = 'sm',
  variant = 'secondary',
  className,
  align = 'right',
  placement = 'down',
}: DownloadFootageControlProps) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerInitialSec, setPickerInitialSec] = useState<number | undefined>(timestampSec);
  const [busyKind, setBusyKind] = useState<'frame' | 'video' | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  const resolvedVideoEl = getVideoEl ? getVideoEl() : videoEl;
  const hasVideo = Boolean(videoUrl && !videoUrl.startsWith('simulated://'));
  const hasFrame = Boolean(
    hasVideo || (resolvedVideoEl && resolvedVideoEl.readyState >= 2) || fallbackImageUrl || fallbackLabel,
  );

  const handleDownloadFrame = async () => {
    setOpen(false);
    if (hasVideo && videoUrl) {
      const targetEl = getVideoEl ? getVideoEl() : videoEl;
      const liveTime =
        targetEl && targetEl.readyState >= 2 && Number.isFinite(targetEl.currentTime) && targetEl.currentTime > 0.05
          ? targetEl.currentTime
          : timestampSec;
      setPickerInitialSec(liveTime);
      setPickerOpen(true);
      return;
    }

    setBusyKind('frame');
    try {
      const targetEl = getVideoEl ? getVideoEl() : videoEl;
      const res = await downloadParticularFrame({
        videoEl: targetEl,
        fallbackImageUrl,
        baseName,
        timestampSec,
        fallbackLabel,
      });
      if (res.ok) {
        toast.push({
          variant: 'success',
          title: 'Frame downloaded',
          description: res.filename,
        });
      } else {
        toast.push({
          variant: 'warning',
          title: 'Could not capture frame',
          description: 'Wait for the video preview to load before capturing a frame.',
        });
      }
    } finally {
      setBusyKind(null);
    }
  };

  const handleDownloadVideo = async () => {
    if (!hasVideo) return;
    setBusyKind('video');
    setOpen(false);
    try {
      const res = await downloadEntireVideo({
        videoUrl,
        baseName,
        mimeType,
      });
      if (res.ok) {
        toast.push({
          variant: 'success',
          title: 'Full video downloaded',
          description: res.filename,
        });
      } else {
        toast.push({
          variant: 'danger',
          title: 'Could not download video',
          description: 'The source footage file is unavailable.',
        });
      }
    } finally {
      setBusyKind(null);
    }
  };

  const sizeClass = size === 'sm' ? 'h-9 px-3 text-meta' : 'h-10 px-4 text-body';
  const variantClass =
    variant === 'primary'
      ? 'bg-accent-strong text-white hover:bg-accent-hover shadow-sm'
      : variant === 'ghost'
        ? 'bg-transparent text-content-secondary hover:bg-elevated hover:text-content'
        : 'border border-line bg-surface/80 text-content hover:bg-elevated';

  return (
    <div ref={wrapRef} className={cn('relative inline-flex', className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={busyKind !== null || (!hasVideo && !hasFrame)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cn(
          'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-btn font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
          sizeClass,
          variantClass,
        )}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>{busyKind === 'video' ? 'Downloading…' : busyKind === 'frame' ? 'Capturing…' : 'Download Footage'}</span>
        <ChevronDown className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Download footage options"
          className={cn(
            'absolute z-50 w-64 rounded-card border border-line bg-surface p-1.5 shadow-raised',
            placement === 'up' ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleDownloadFrame()}
            className="flex w-full items-start gap-2.5 rounded-btn px-3 py-2 text-left transition hover:bg-elevated"
          >
            <Image className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-meta font-medium text-content">Download Particular Frame</p>
              <p className="text-[11px] text-content-muted">
                {hasVideo ? 'Select any frame from the video (.jpg)' : 'Saves current evidence frame (.jpg)'}
              </p>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={!hasVideo}
            onClick={() => void handleDownloadVideo()}
            className="mt-0.5 flex w-full items-start gap-2.5 rounded-btn px-3 py-2 text-left transition hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Film className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-meta font-medium text-content">Download Entire Video</p>
              <p className="truncate text-[11px] text-content-muted">
                {hasVideo ? `Saves full clip (${baseName})` : 'No video file attached to this record'}
              </p>
            </div>
          </button>
        </div>
      ) : null}

      {hasVideo && videoUrl ? (
        <FramePickerModal
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          videoUrl={videoUrl}
          baseName={baseName}
          initialTimestampSec={pickerInitialSec}
          eventTimestampSec={timestampSec}
        />
      ) : null}
    </div>
  );
}
