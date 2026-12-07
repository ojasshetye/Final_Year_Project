import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ClipboardCheck,
  Expand,
  Film,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  TriangleAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import type { DatasetCategory, DatasetVideo, ReviewSection } from '../types';
import {
  computeVideoSectionCounts,
  filterDatasetVideosBySection,
  resolveActiveWarningIncident,
} from '../utils/analytics';
import { cwAudio } from '../utils/audio';
import {
  categoryLabel,
  cn,
  DATASET_CATEGORIES,
  formatFileSize,
  formatLocationLabel,
  formatVideoTime,
  LOCATIONS,
  patternLabel,
} from '../utils/formatters';
import { ReviewSectionTabs } from '../components/incidents/ReviewControls';
import { DirectUploadButton } from '../components/monitoring/DirectUploadButton';
import { DownloadFootageControl } from '../components/monitoring/DownloadFootageControl';
import { MonitoringStatusPanel } from '../components/monitoring/MonitoringStatusPanel';
import { RecentEventsList } from '../components/monitoring/RecentEventsList';
import { VideoReviewModal } from '../components/monitoring/VideoReviewModal';
import { Badge, Button, Card, CardHeader, EmptyState, ReviewStatusBadge } from '../components/ui/Primitives';

export function LiveMonitoringPage() {
  const {
    incidents,
    locations,
    datasetReady,
    datasetVideos,
    activeVideo,
    activeVideoId,
    monitoringActive,
    playbackStatus,
    warningSystemStatus,
    triggeredVideoIds,
    activeWarningIncidentId,
    loopPlayback,
    playbackSpeed,
    volume,
    muted,
    demoResetNonce,
    registerVideoElement,
    selectDatasetVideo,
    updateDatasetVideo,
    removeDatasetVideo,
    startDemo,
    stopDemo,
    resetDemo,
    rearmVideoDetection,
    triggerDatasetDetection,
    populateAllDemoData,
    setPlaybackStatus,
    setPlayerPrefs,
    dismissWarningBanner,
  } = useAppStore();
  const availableLocations = locations.length > 0 ? locations : LOCATIONS;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerBoxRef = useRef<HTMLDivElement>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [reviewingVideoId, setReviewingVideoId] = useState<string | null>(null);
  const [librarySection, setLibrarySection] = useState<ReviewSection>('all');

  const videoSectionCounts = useMemo(() => computeVideoSectionCounts(datasetVideos), [datasetVideos]);
  const filteredDatasetVideos = useMemo(
    () => filterDatasetVideosBySection(datasetVideos, librarySection),
    [datasetVideos, librarySection],
  );

  const reviewingVideo: DatasetVideo | null = useMemo(
    () => (reviewingVideoId ? datasetVideos.find((v) => v.id === reviewingVideoId) || null : null),
    [datasetVideos, reviewingVideoId],
  );

  const activeWarningIncident = useMemo(
    () => resolveActiveWarningIncident(activeWarningIncidentId, incidents),
    [activeWarningIncidentId, incidents],
  );

  const setVideoEl = useCallback(
    (el: HTMLVideoElement | null) => {
      videoRef.current = el;
      registerVideoElement(el);
    },
    [registerVideoElement],
  );

  useEffect(() => {
    setCurrentTime(0);
    setDuration(activeVideo?.duration || 0);
    const v = videoRef.current;
    if (v) {
      v.playbackRate = playbackSpeed;
      v.volume = volume;
      v.muted = muted;
    }
  }, [activeVideoId, demoResetNonce]);

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = volume;
    v.muted = muted;
  }, [volume, muted]);

  const activeIdx = useMemo(
    () => datasetVideos.findIndex((v) => v.id === activeVideoId),
    [datasetVideos, activeVideoId],
  );

  const handlePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (activeVideo && activeVideo.category !== 'normal_activity') {
      cwAudio.unlock();
      if (!monitoringActive) startDemo();
    } else if (monitoringActive) {
      cwAudio.unlock();
    }
    if (v.ended) v.currentTime = 0;
    v.play().catch(() => {});
  };

  const handlePause = () => {
    videoRef.current?.pause();
  };

  const handleTogglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) handlePlay();
    else handlePause();
  };

  const handleRestart = () => {
    const v = videoRef.current;
    if (!v) return;
    if (activeVideo && activeVideo.category !== 'normal_activity') {
      cwAudio.unlock();
      if (!monitoringActive) startDemo();
    }
    v.currentTime = 0;
    setCurrentTime(0);
    v.play().catch(() => {});
  };

  const handlePrevVideo = () => {
    if (datasetVideos.length < 2) return;
    const prevIdx = (activeIdx - 1 + datasetVideos.length) % datasetVideos.length;
    selectDatasetVideo(datasetVideos[prevIdx].id);
  };

  const handleNextVideo = () => {
    if (datasetVideos.length < 2) return;
    const nextIdx = (activeIdx + 1) % datasetVideos.length;
    selectDatasetVideo(datasetVideos[nextIdx].id);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    const v = videoRef.current;
    if (v && Number.isFinite(val)) {
      v.currentTime = val;
      setCurrentTime(val);
    }
  };

  const handleFullscreen = async () => {
    const box = playerBoxRef.current;
    if (!box) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await box.requestFullscreen();
    } catch {}
  };

  const checkAndTrigger = (vEl: HTMLVideoElement | null) => {
    if (!vEl || !activeVideo || !monitoringActive) return;
    if (activeVideo.category === 'normal_activity') return;
    const targetTs = Number(activeVideo.eventTimestamp ?? 0);
    if (vEl.currentTime >= targetTs) {
      triggerDatasetDetection(activeVideo, vEl.currentTime, vEl);
    }
  };

  const effectiveDuration = Number.isFinite(duration) && duration > 0 ? duration : activeVideo?.duration || 0;
  const playbackDisplay =
    playbackStatus === 'playing' ? 'Playing' : playbackStatus === 'paused' ? 'Paused' : 'Stopped';
  const eventMarkerPct =
    activeVideo && effectiveDuration > 0 && activeVideo.category !== 'normal_activity'
      ? Math.min(100, Math.max(0, (Number(activeVideo.eventTimestamp || 0) / effectiveDuration) * 100))
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-page-title text-content">Live Monitoring</h2>
          <p className="mt-1 text-body text-content-muted">
            CVAT-annotated dataset playback · Prerecorded footage (live CCTV not connected)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          <DirectUploadButton variant="secondary" locationId={activeVideo?.locationId} />
          <Button
            variant="primary"
            onClick={startDemo}
            disabled={!activeVideo}
            icon={<Play className="h-4 w-4" aria-hidden="true" />}
          >
            {monitoringActive ? 'Resume Demo' : 'Start Demo'}
          </Button>
          <Button
            variant="secondary"
            onClick={stopDemo}
            disabled={!monitoringActive && playbackStatus !== 'playing'}
            icon={<Square className="h-4 w-4" aria-hidden="true" />}
          >
            Stop Demo
          </Button>
          <Button
            variant="ghost"
            onClick={resetDemo}
            icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
          >
            Reset Demo
          </Button>
        </div>
      </div>

      {activeWarningIncident ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-card border border-alert bg-alert/15 p-4 sm:flex-row sm:items-center sm:gap-4 animate-fade-in"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-alert-fill text-white shadow-sm">
            <TriangleAlert className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-card-title font-semibold text-content">
              Illegal Dumping Detected – Warning System Triggered.
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-content-secondary">
              <span className="tnum font-[var(--font-mono)] font-medium text-content">
                {activeWarningIncident.id}
              </span>
              <span aria-hidden="true">·</span>
              <span>{patternLabel(activeWarningIncident.detectionPattern)}</span>
              <span aria-hidden="true">·</span>
              <span>{activeWarningIncident.datasetVideoName || 'Dataset video'}</span>
              <span aria-hidden="true">·</span>
              <span className="tnum">Event @ {formatVideoTime(activeWarningIncident.videoEventTimestamp || 0)}</span>
              <span aria-hidden="true">·</span>
              <span>Laptop speaker alert active</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {activeVideo ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setReviewingVideoId(activeVideo.id)}
                icon={<ClipboardCheck className="h-4 w-4" aria-hidden="true" />}
              >
                Review Video
              </Button>
            ) : null}
            <Link
              to={`/incidents/${activeWarningIncident.id}`}
              className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-btn bg-accent-strong px-3 text-meta font-medium text-white shadow-sm transition hover:bg-accent-hover"
            >
              View Incident Details
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={dismissWarningBanner}
              className="rounded-btn p-1.5 text-content-muted transition hover:bg-elevated hover:text-content"
              aria-label="Dismiss warning banner"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          <div className={cn('card', warningSystemStatus === 'triggered' && 'border-alert')}>
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              <Badge
                tone={playbackStatus === 'playing' ? 'ok' : playbackStatus === 'paused' ? 'warn' : 'neutral'}
                dot
              >
                {playbackDisplay}
              </Badge>
              {monitoringActive ? (
                <Badge tone="ok" dot>
                  Monitoring Active
                </Badge>
              ) : null}
              <span className="min-w-0 flex-1 truncate text-meta font-medium text-content-secondary">
                {activeVideo ? activeVideo.name : 'No annotated dataset video loaded'}
              </span>
              {activeVideo ? (
                <>
                  <ReviewStatusBadge status={activeVideo.reviewStatus || 'pending'} />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setReviewingVideoId(activeVideo.id)}
                    icon={<ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Review Video
                  </Button>
                </>
              ) : null}
            </div>

            <div ref={playerBoxRef} className="relative aspect-video w-full overflow-hidden bg-video">
              {activeVideo ? (
                <>
                  <video
                    key={activeVideo.id}
                    ref={setVideoEl}
                    src={activeVideo.objectUrl}
                    playsInline
                    loop={loopPlayback}
                    preload="auto"
                    onClick={handleTogglePlay}
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget;
                      const dur =
                        Number.isFinite(v.duration) && v.duration > 0 ? v.duration : activeVideo.duration || 0;
                      setDuration(dur);
                      v.playbackRate = playbackSpeed;
                      v.volume = volume;
                      v.muted = muted;
                      if (
                        Number.isFinite(v.duration) &&
                        v.duration > 0 &&
                        (!activeVideo.duration || Math.abs(activeVideo.duration - v.duration) > 0.5)
                      ) {
                        updateDatasetVideo(activeVideo.id, { duration: v.duration });
                      }
                    }}
                    onTimeUpdate={(e) => {
                      const v = e.currentTarget;
                      setCurrentTime(v.currentTime || 0);
                      checkAndTrigger(v);
                    }}
                    onPlay={() => setPlaybackStatus('playing')}
                    onPause={() =>
                      setPlaybackStatus(videoRef.current && videoRef.current.currentTime > 0 ? 'paused' : 'stopped')
                    }
                    onEnded={(e) => {
                      checkAndTrigger(e.currentTarget);
                      if (!loopPlayback) setPlaybackStatus('stopped');
                    }}
                    className="h-full w-full cursor-pointer bg-video object-contain"
                  />
                  <div className="pointer-events-none absolute right-3 top-3 rounded bg-video/85 px-2 py-1 font-[var(--font-mono)] text-[11px] text-[#CBD5E1] tnum">
                    {formatVideoTime(currentTime)} / {formatVideoTime(effectiveDuration)} · {playbackSpeed}x
                  </div>
                </>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-elevated text-content-muted">
                    <Film className="h-7 w-7" aria-hidden="true" />
                  </span>
                  <p className="text-card-title text-content">
                    {datasetReady ? 'Upload an annotated dataset video to begin monitoring.' : 'Checking dataset library…'}
                  </p>
                  <p className="max-w-md text-meta text-content-muted">
                    Select any CVAT-annotated MP4 or WebM video from your computer.
                  </p>
                  <DirectUploadButton variant="primary" size="sm" />
                </div>
              )}
            </div>

            {activeVideo ? (
              <div className="space-y-2 border-t border-line px-4 pb-2 pt-3">
                <div className="flex items-center gap-3">
                  <span className="w-12 font-[var(--font-mono)] text-meta text-content-secondary tnum">
                    {formatVideoTime(currentTime)}
                  </span>
                  <div className="relative flex flex-1 items-center">
                    <input
                      type="range"
                      min={0}
                      max={effectiveDuration > 0 ? effectiveDuration : 1}
                      step={0.1}
                      value={Math.min(currentTime, effectiveDuration || 1)}
                      onChange={handleSeek}
                      aria-label="Video progress bar"
                      className="cw-range w-full"
                    />
                    {eventMarkerPct !== null ? (
                      <span
                        title={`Configured dumping event at ${formatVideoTime(activeVideo.eventTimestamp || 0)}`}
                        className="pointer-events-none absolute top-1/2 h-3.5 w-1.5 -translate-y-1/2 rounded bg-alert"
                        style={{ left: `calc(${eventMarkerPct}% - 3px)` }}
                      />
                    ) : null}
                  </div>
                  <span className="w-12 text-right font-[var(--font-mono)] text-meta text-content-muted tnum">
                    {formatVideoTime(effectiveDuration)}
                  </span>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={!activeVideo}
                onClick={handlePlay}
                icon={<Play className="h-4 w-4" aria-hidden="true" />}
              >
                Play
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!activeVideo}
                onClick={handlePause}
                icon={<Pause className="h-4 w-4" aria-hidden="true" />}
              >
                Pause
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!activeVideo}
                onClick={handleRestart}
                icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
              >
                Restart
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={datasetVideos.length < 2}
                onClick={handlePrevVideo}
                icon={<SkipBack className="h-4 w-4" aria-hidden="true" />}
                title="Previous video"
              >
                Prev
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={datasetVideos.length < 2}
                onClick={handleNextVideo}
                iconRight={<SkipForward className="h-4 w-4" aria-hidden="true" />}
                title="Next video"
              >
                Next
              </Button>
              <Button
                variant={loopPlayback ? 'primary' : 'ghost'}
                size="sm"
                disabled={!activeVideo}
                aria-pressed={loopPlayback}
                onClick={() => setPlayerPrefs({ loopPlayback: !loopPlayback })}
                icon={<Repeat className="h-4 w-4" aria-hidden="true" />}
              >
                Loop
              </Button>
              <div className="flex items-center gap-1.5">
                <label htmlFor="playback-speed" className="sr-only">
                  Playback speed
                </label>
                <select
                  id="playback-speed"
                  value={String(playbackSpeed)}
                  disabled={!activeVideo}
                  onChange={(e) => setPlayerPrefs({ playbackSpeed: parseFloat(e.target.value) || 1 })}
                  className="h-9 cursor-pointer rounded-btn border border-line bg-canvas px-2 text-meta text-content"
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((sp) => (
                    <option key={sp} value={String(sp)}>
                      {sp}x
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2 px-1">
                <button
                  type="button"
                  onClick={() => setPlayerPrefs({ muted: !muted })}
                  className="rounded-btn p-1.5 text-content-secondary transition hover:bg-elevated hover:text-content"
                  aria-label={muted ? 'Unmute video' : 'Mute video'}
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => setPlayerPrefs({ volume: parseFloat(e.target.value), muted: false })}
                  aria-label="Video volume"
                  className="cw-range w-20"
                />
              </div>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {activeVideo ? (
                  <DownloadFootageControl
                    size="sm"
                    variant="secondary"
                    placement="up"
                    getVideoEl={() => videoRef.current}
                    baseName={activeVideo.name}
                    videoUrl={activeVideo.objectUrl}
                    mimeType={activeVideo.mimeType}
                    fallbackImageUrl={activeVideo.thumbnailUrl}
                    timestampSec={
                      activeVideo.category !== 'normal_activity' ? activeVideo.eventTimestamp : undefined
                    }
                  />
                ) : null}
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!activeVideo}
                  onClick={handleFullscreen}
                  icon={<Expand className="h-4 w-4" aria-hidden="true" />}
                >
                  Fullscreen
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-b-card border-t border-line bg-canvas/40 px-4 py-3 sm:grid-cols-3">
              <div>
                <p className="text-[11px] text-content-muted">Input Source</p>
                <p className="text-meta font-medium text-content">Annotated Dataset</p>
              </div>
              <div>
                <p className="text-[11px] text-content-muted">Monitoring Mode</p>
                <p className="text-meta font-medium text-content">Demo Mode</p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-content-muted">Video Name</p>
                <p className="truncate text-meta font-medium text-content">{activeVideo ? activeVideo.name : '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-content-muted">Playback Duration</p>
                <p className="font-[var(--font-mono)] text-meta font-medium text-content tnum">
                  {activeVideo
                    ? `${formatVideoTime(currentTime)} / ${formatVideoTime(effectiveDuration)}`
                    : '00:00 / 00:00'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-content-muted">Playback Status</p>
                <p className="text-meta font-medium text-content">{playbackDisplay}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-content-muted">Monitoring Location</p>
                <p className="truncate text-meta font-medium text-content">
                  {activeVideo
                    ? formatLocationLabel(
                        availableLocations.find((l) => l.locationId === activeVideo.locationId) || {
                          locationId: activeVideo.locationId,
                          locationName: activeVideo.locationName,
                        },
                      )
                    : '—'}
                </p>
              </div>
            </div>
          </div>

          <Card>
            <CardHeader
              title="Dataset Library"
              subtitle={`${datasetVideos.length} video${datasetVideos.length === 1 ? '' : 's'} available · review or customize demo data per clip`}
              icon={<Film className="h-5 w-5" aria-hidden="true" />}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  {datasetVideos.length > 0 ? (
                    <>
                      <select
                        aria-label="Select dataset video"
                        value={activeVideoId || ''}
                        onChange={(e) => selectDatasetVideo(e.target.value)}
                        className="h-9 max-w-[200px] cursor-pointer rounded-btn border border-line bg-canvas px-3 text-meta text-content"
                      >
                        {datasetVideos.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void populateAllDemoData()}
                        icon={<Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />}
                        title="Fill realistic camera, zone, and waste details on all videos"
                      >
                        Fill Demo Data
                      </Button>
                    </>
                  ) : null}
                  <DirectUploadButton variant="secondary" size="sm" locationId={activeVideo?.locationId} />
                </div>
              }
            />

            {activeVideo ? (
              <div className="border-b border-line bg-canvas/40 px-6 py-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-meta font-semibold text-content-secondary">
                    Event Configuration · {activeVideo.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {triggeredVideoIds.includes(activeVideo.id) ? (
                      <>
                        <Badge tone="danger">Event triggered in demo session</Badge>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => rearmVideoDetection(activeVideo.id)}
                          icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                        >
                          Re-arm Alert
                        </Button>
                      </>
                    ) : activeVideo.category === 'normal_activity' ? (
                      <Badge tone="neutral">Normal activity · alerts disabled</Badge>
                    ) : (
                      <Badge tone="info">Triggers at {formatVideoTime(activeVideo.eventTimestamp || 0)}</Badge>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="cfg-category" className="label">
                      Video category
                    </label>
                    <select
                      id="cfg-category"
                      value={activeVideo.category}
                      onChange={(e) =>
                        updateDatasetVideo(activeVideo.id, { category: e.target.value as DatasetCategory })
                      }
                      className="input-base cursor-pointer"
                    >
                      {DATASET_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cfg-ts" className="label">
                      Dumping event timestamp (sec)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="cfg-ts"
                        type="number"
                        min={0}
                        max={effectiveDuration > 0 ? Math.floor(effectiveDuration) : 3600}
                        step={0.5}
                        disabled={activeVideo.category === 'normal_activity'}
                        value={activeVideo.eventTimestamp ?? 0}
                        onChange={(e) => {
                          const val = Math.max(0, parseFloat(e.target.value) || 0);
                          const clamped =
                            effectiveDuration > 0 ? Math.min(val, Math.max(0, effectiveDuration - 0.2)) : val;
                          updateDatasetVideo(activeVideo.id, { eventTimestamp: Number(clamped.toFixed(1)) });
                        }}
                        className="input-base tnum disabled:opacity-60"
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={activeVideo.category === 'normal_activity'}
                        onClick={() =>
                          updateDatasetVideo(activeVideo.id, { eventTimestamp: Number(currentTime.toFixed(1)) })
                        }
                        title="Set timestamp to current playback position"
                      >
                        Use current
                      </Button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="cfg-loc" className="label">
                      Monitoring location
                    </label>
                    <select
                      id="cfg-loc"
                      value={activeVideo.locationId}
                      onChange={(e) => {
                        const loc =
                          availableLocations.find((l) => l.locationId === e.target.value) || availableLocations[0];
                        updateDatasetVideo(activeVideo.id, {
                          locationId: loc.locationId,
                          locationName: loc.locationName,
                        });
                      }}
                      className="input-base cursor-pointer"
                    >
                      {availableLocations.map((l) => (
                        <option key={l.locationId} value={l.locationId}>
                          {l.locationName} ({l.locationId})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {activeVideo.category === 'normal_activity' ? (
                  <p className="mt-2 text-meta text-content-muted">
                    Normal activity videos do not generate illegal dumping alerts or trigger the warning system.
                  </p>
                ) : null}
              </div>
            ) : null}

            {datasetVideos.length > 0 ? (
              <div className="border-b border-line bg-canvas/30 px-6 py-3">
                <ReviewSectionTabs
                  compact
                  value={librarySection}
                  counts={videoSectionCounts}
                  onChange={setLibrarySection}
                />
              </div>
            ) : null}

            {datasetVideos.length === 0 ? (
              <EmptyState
                title="Upload an annotated dataset video to begin monitoring."
                description="Supports MP4 and WebM formats. Uploaded videos are stored locally in IndexedDB."
                icon={<Film className="h-5 w-5" aria-hidden="true" />}
                action={<DirectUploadButton variant="secondary" size="sm" />}
              />
            ) : filteredDatasetVideos.length === 0 ? (
              <EmptyState
                title="No videos in this review section"
                description="Review a video and categorize it as Activity Detected, Resolved Incident, or False Detection."
                icon={<Film className="h-5 w-5" aria-hidden="true" />}
                action={
                  <Button variant="secondary" size="sm" onClick={() => setLibrarySection('all')}>
                    Show All Videos
                  </Button>
                }
              />
            ) : (
              <ul className="max-h-[340px] divide-y divide-line overflow-y-auto scroll-thin">
                {filteredDatasetVideos.map((v) => {
                  const isSel = v.id === activeVideoId;
                  const wasTriggered = triggeredVideoIds.includes(v.id);
                  return (
                    <li
                      key={v.id}
                      className={cn(
                        'flex flex-col gap-3 px-6 py-3 transition sm:flex-row sm:items-center sm:justify-between',
                        isSel ? 'bg-accent/10' : 'hover:bg-elevated/40',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => selectDatasetVideo(v.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <div
                          className={cn(
                            'flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded-btn border bg-video',
                            isSel ? 'border-accent' : 'border-line',
                          )}
                        >
                          {v.thumbnailUrl ? (
                            <img src={v.thumbnailUrl} alt={v.name} className="h-full w-full object-cover" />
                          ) : (
                            <Film className="h-5 w-5 text-content-muted" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-body font-medium text-content">{v.name}</span>
                            {isSel ? <Badge tone="ok">Selected</Badge> : null}
                            <ReviewStatusBadge status={v.reviewStatus || 'pending'} />
                            {wasTriggered ? <Badge tone="danger">Alert Triggered</Badge> : null}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-content-muted tnum">
                            <span>Duration: {formatVideoTime(v.duration)}</span>
                            {v.size ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{formatFileSize(v.size)}</span>
                              </>
                            ) : null}
                            <span aria-hidden="true">·</span>
                            <span>{categoryLabel(v.category)}</span>
                            {v.category !== 'normal_activity' ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Event @ {formatVideoTime(v.eventTimestamp || 0)}</span>
                              </>
                            ) : null}
                            {v.cameraId ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{v.cameraId}</span>
                              </>
                            ) : null}
                          </div>
                          {v.wasteEstimate ? (
                            <p className="mt-1 truncate text-meta text-content-secondary">{v.wasteEstimate}</p>
                          ) : null}
                        </div>
                      </button>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setReviewingVideoId(v.id)}
                          icon={<ClipboardCheck className="h-4 w-4" aria-hidden="true" />}
                        >
                          Review Video
                        </Button>
                        {!isSel ? (
                          <Button variant="secondary" size="sm" onClick={() => selectDatasetVideo(v.id)}>
                            Load
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeDatasetVideo(v.id)}
                          aria-label={`Remove ${v.name}`}
                          icon={<Trash2 className="h-4 w-4 text-alert" aria-hidden="true" />}
                        >
                          Remove
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6 xl:col-span-4">
          <MonitoringStatusPanel />
          <RecentEventsList incidents={incidents} limit={6} />
        </div>
      </div>

      <VideoReviewModal
        video={reviewingVideo}
        open={Boolean(reviewingVideo)}
        onClose={() => setReviewingVideoId(null)}
      />
    </div>
  );
}
