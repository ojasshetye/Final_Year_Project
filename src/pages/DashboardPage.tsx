import React, { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BellRing,
  CircleCheck,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Film,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import type { ReviewSection } from '../types';
import { cwAudio } from '../utils/audio';
import {
  buildPatternCounts,
  buildTrendSeries,
  computeKpis,
  computeReviewSectionCounts,
  DATE_RANGES,
  filterIncidentsByRange,
  rangeStartDate,
  resolveActiveWarningIncident,
} from '../utils/analytics';
import {
  categoryLabel,
  cn,
  formatDateOnly,
  formatTimeOnly,
  formatVideoTime,
  matchesReviewSection,
  PATTERNS,
  patternLabel,
  patternShortLabel,
} from '../utils/formatters';
import { DailyTrendChart, PatternPieChart } from '../components/charts/MonitoringCharts';
import { IncidentsTable } from '../components/incidents/IncidentsTable';
import { ReviewSectionTabs } from '../components/incidents/ReviewControls';
import { DirectUploadButton } from '../components/monitoring/DirectUploadButton';
import { DownloadFootageControl } from '../components/monitoring/DownloadFootageControl';
import { MonitoringStatusPanel } from '../components/monitoring/MonitoringStatusPanel';
import { VideoReviewModal } from '../components/monitoring/VideoReviewModal';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  MetricCard,
  MetricSkeleton,
  ReviewStatusBadge,
  WarningStatusBadge,
} from '../components/ui/Primitives';

function DashboardDatasetPreviewCard({ onReviewVideo }: { onReviewVideo: () => void }) {
  const {
    activeVideo,
    monitoringActive,
    playbackStatus,
    startDemo,
    setPlaybackStatus,
    triggerDatasetDetection,
  } = useAppStore();
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  return (
    <div className="card">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <Badge tone={monitoringActive ? 'ok' : 'warn'} dot>
          {monitoringActive ? 'Monitoring Active' : 'Dataset Demo'}
        </Badge>
        <span className="min-w-0 flex-1 truncate text-meta text-content-secondary">
          {activeVideo ? `${activeVideo.name} · ${activeVideo.locationName}` : 'Annotated Dataset · No video selected'}
        </span>
        {activeVideo ? (
          <>
            <ReviewStatusBadge status={activeVideo.reviewStatus || 'pending'} />
            <span className="font-[var(--font-mono)] text-meta text-content-muted tnum">
              {playbackStatus.toUpperCase()} · {formatVideoTime(activeVideo.duration)}
            </span>
          </>
        ) : null}
      </div>

      <div className="relative aspect-video w-full overflow-hidden bg-video">
        {activeVideo ? (
          <video
            ref={previewVideoRef}
            key={activeVideo.id}
            src={activeVideo.objectUrl}
            poster={activeVideo.thumbnailUrl || undefined}
            controls
            muted
            playsInline
            preload="metadata"
            aria-label={`Dataset video preview: ${activeVideo.name}`}
            onPlay={() => {
              setPlaybackStatus('playing');
              if (activeVideo.category !== 'normal_activity') {
                cwAudio.unlock();
                if (!monitoringActive) startDemo();
              }
            }}
            onPause={(e) => setPlaybackStatus(e.currentTarget.currentTime > 0 ? 'paused' : 'stopped')}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (activeVideo.category !== 'normal_activity') {
                const targetTs = Number(activeVideo.eventTimestamp ?? 0);
                if (v.currentTime >= targetTs) {
                  triggerDatasetDetection(activeVideo, v.currentTime, v);
                }
              }
            }}
            onEnded={(e) => {
              if (activeVideo.category !== 'normal_activity') {
                const targetTs = Number(activeVideo.eventTimestamp ?? 0);
                if (e.currentTarget.currentTime >= targetTs) {
                  triggerDatasetDetection(activeVideo, e.currentTarget.currentTime, e.currentTarget);
                }
              }
              setPlaybackStatus('stopped');
            }}
            className="h-full w-full bg-video object-contain"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
            <Film className="h-8 w-8 text-content-muted" aria-hidden="true" />
            <p className="text-card-title text-content">Annotated Dataset Preview</p>
            <p className="max-w-sm text-meta text-content-muted">
              Select an MP4 or WebM dataset video to auto-configure monitoring and start playback.
            </p>
            <DirectUploadButton size="sm" variant="primary" />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
        <p className="text-meta text-content-muted">
          {activeVideo
            ? `Prerecorded CVAT Dataset · ${categoryLabel(activeVideo.category)} · Event @ ${formatVideoTime(activeVideo.eventTimestamp || 0)}`
            : 'Input Source: Annotated Dataset · Waiting for video'}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <DirectUploadButton size="sm" variant="secondary" locationId={activeVideo?.locationId} />
          {activeVideo ? (
            <>
              <DownloadFootageControl
                size="sm"
                variant="secondary"
                placement="up"
                getVideoEl={() => previewVideoRef.current}
                baseName={activeVideo.name}
                videoUrl={activeVideo.objectUrl}
                mimeType={activeVideo.mimeType}
                fallbackImageUrl={activeVideo.thumbnailUrl}
                timestampSec={activeVideo.eventTimestamp}
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={onReviewVideo}
                icon={<ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Review Video
              </Button>
            </>
          ) : null}
          <Link
            to="/monitoring"
            className="inline-flex items-center gap-1 pl-1 text-meta font-medium text-accent hover:underline"
          >
            Open Live Monitoring
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function RecentAlertsPanel({ limit = 5 }: { limit?: number }) {
  const { alerts, incidents, markAlertRead } = useAppStore();
  const list = alerts.slice(0, limit);
  const unread = alerts.filter((a) => !a.read).length;

  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        title="Recent alerts"
        subtitle={unread > 0 ? `${unread} pending to read` : 'All caught up'}
        icon={<BellRing className="h-5 w-5" aria-hidden="true" />}
        action={
          <Link
            to="/alerts"
            className="inline-flex items-center gap-1 text-meta font-medium text-accent hover:underline"
          >
            View All Alerts
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />
      {list.length === 0 ? (
        <EmptyState title="No alerts yet" description="New detections will appear here instantly." />
      ) : (
        <ul className="flex-1 divide-y divide-line overflow-y-auto scroll-thin">
          {list.map((al) => {
            const inc = incidents.find((i) => i.id === al.incidentId);
            return (
              <li key={al.id} className={cn('px-4 py-3', !al.read && 'bg-alert/[0.06]')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="tnum font-[var(--font-mono)] text-meta font-medium text-content">
                      {al.incidentId || al.id}
                    </p>
                    <p className="truncate text-meta text-content-muted">
                      {patternShortLabel(al.detectionPattern)}
                    </p>
                  </div>
                  <span className="tnum shrink-0 text-[11px] text-content-muted">
                    {formatTimeOnly(al.createdAt)}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <WarningStatusBadge status={al.warningStatus} />
                  {inc ? <ReviewStatusBadge status={inc.reviewStatus} /> : null}
                </div>
                {al.incidentId ? (
                  <Link
                    to={`/incidents/${al.incidentId}`}
                    onClick={() => {
                      if (!al.read) void markAlertRead(al.id);
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-meta font-medium text-accent hover:underline"
                  >
                    View Details
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function DashboardPage() {
  const { incidents, status, error, refresh, activeVideo, activeWarningIncidentId, dismissWarningBanner } =
    useAppStore();
  const navigate = useNavigate();
  const [rangeVal, setRangeVal] = useState<'today' | '7d' | '30d'>('7d');
  const [recentSection, setRecentSection] = useState<ReviewSection>('all');
  const [reviewOpen, setReviewOpen] = useState(false);
  const range = DATE_RANGES.find((r) => r.value === rangeVal) || DATE_RANGES[1];
  const now = new Date();

  const activeWarningIncident = useMemo(
    () => resolveActiveWarningIncident(activeWarningIncidentId, incidents),
    [activeWarningIncidentId, incidents],
  );
  const rangeIncidents = useMemo(() => filterIncidentsByRange(incidents, range, now), [incidents, range]);
  const sectionCounts = useMemo(() => computeReviewSectionCounts(rangeIncidents), [rangeIncidents]);
  const kpis = useMemo(() => computeKpis(incidents, range, now), [incidents, range]);
  const trendData = useMemo(() => buildTrendSeries(incidents, range, now), [incidents, range]);
  const pieData = useMemo(() => buildPatternCounts(incidents, range, now), [incidents, range]);
  const recentIncidents = useMemo(
    () =>
      rangeIncidents
        .filter((i) => matchesReviewSection(i.reviewStatus, recentSection, i.detectionVerdict))
        .slice(0, 5),
    [rangeIncidents, recentSection],
  );

  if (status === 'error') {
    return (
      <Card>
        <ErrorState
          title="Dashboard data unavailable"
          description={error || 'Could not load monitoring data.'}
          onRetry={refresh}
        />
      </Card>
    );
  }

  const loading = status === 'loading';

  return (
    <div className="space-y-6">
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
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {activeVideo ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setReviewOpen(true)}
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

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-page-title text-content">Monitoring Overview</h2>
          <p className="mt-1 text-body text-content-muted tnum">
            {formatDateOnly(rangeStartDate(range, now).toISOString())} — {formatDateOnly(now.toISOString())} ·{' '}
            {kpis.totalInRange} incidents in range
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="range" className="mb-2 block text-meta font-medium text-content-secondary">
              Date range
            </label>
            <select
              id="range"
              value={rangeVal}
              onChange={(e) => setRangeVal(e.target.value as 'today' | '7d' | '30d')}
              className="input-base w-44 cursor-pointer"
            >
              {DATE_RANGES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="pb-2">
            <Badge tone={activeVideo ? 'ok' : 'neutral'} dot>
              {activeVideo ? 'Dataset Loaded · Demo Mode' : 'Dataset Not Loaded'}
            </Badge>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? (
          <>
            <MetricSkeleton />
            <MetricSkeleton />
            <MetricSkeleton />
            <MetricSkeleton />
          </>
        ) : (
          <>
            <MetricCard
              label="Incidents today"
              value={kpis.incidentsToday}
              icon={<BellRing className="h-5 w-5" aria-hidden="true" />}
              hint="Detected since 00:00 IST"
            />
            <MetricCard
              label="Pending review"
              value={kpis.pendingReview}
              tone="warn"
              icon={<Clock className="h-5 w-5" aria-hidden="true" />}
              hint="Includes pending & activity detected"
            />
            <MetricCard
              label="Resolved incidents"
              value={kpis.resolved}
              tone="ok"
              icon={<CircleCheck className="h-5 w-5" aria-hidden="true" />}
              hint={`${kpis.falseDetections} false detections in range`}
            />
            <MetricCard
              label="Total incidents"
              value={kpis.totalInRange}
              icon={<ClipboardList className="h-5 w-5" aria-hidden="true" />}
              hint={`${kpis.activityDetected} confirmed activity detected`}
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <DashboardDatasetPreviewCard onReviewVideo={() => setReviewOpen(true)} />
        </div>
        <div className="xl:col-span-4">
          <RecentAlertsPanel />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader title="Daily incident trend" subtitle={`Suspected dumping detections · ${range.label}`} />
          <DailyTrendChart data={trendData} rangeLabel={range.label} />
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader title="Detection type summary" subtitle={`Grouped by pattern · ${range.label}`} />
          <PatternPieChart data={pieData} />
          <div className="border-t border-line px-6 py-3">
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-meta text-content-muted">
              {PATTERNS.map((p) => (
                <li key={p.value} className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      background: p.value === 'person_direct' ? 'var(--cw-accent)' : 'var(--cw-warn)',
                    }}
                    aria-hidden="true"
                  />
                  {p.shortLabel}
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-8">
          <CardHeader
            title="Recent incidents"
            subtitle="Review outcomes organize incidents into Pending, Activity Detected, Resolved, and False Detection"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Link to="/monitoring" className="text-meta font-medium text-content-secondary hover:text-content">
                  Live Monitoring
                </Link>
                <span className="text-line" aria-hidden="true">
                  |
                </span>
                <Link to="/alerts" className="text-meta font-medium text-accent hover:underline">
                  Incident Alerts
                </Link>
              </div>
            }
          />
          <div className="border-b border-line bg-canvas/30 px-6 py-3">
            <ReviewSectionTabs
              compact
              value={recentSection}
              counts={sectionCounts}
              onChange={setRecentSection}
            />
          </div>
          <IncidentsTable
            incidents={recentIncidents}
            emptyTitle="No incidents in this section"
            emptyDescription="Review a video or switch sections to view Pending, Activity Detected, Resolved, or False Detection records."
          />
          <div className="border-t border-line px-6 py-3 text-right">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/incidents')}
              iconRight={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
            >
              Open Incident History
            </Button>
          </div>
        </Card>

        <div className="space-y-6 xl:col-span-4">
          <MonitoringStatusPanel compact />
        </div>
      </div>

      <VideoReviewModal video={activeVideo} open={reviewOpen} onClose={() => setReviewOpen(false)} />
    </div>
  );
}
