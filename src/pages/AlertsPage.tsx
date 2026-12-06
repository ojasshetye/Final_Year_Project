import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Film,
  MailOpen,
} from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import { useToast } from '../context/ToastContext';
import { errorMsg } from '../services/demoClient';
import type { AlertItemRecord, DatasetVideo, Incident, ReviewSection } from '../types';
import { computeAlertSectionCounts, filterAlerts } from '../utils/analytics';
import { cn, formatDateTime, formatVideoTime, patternLabel, timeAgo } from '../utils/formatters';
import {
  DateInput,
  FilterBar,
  PATTERN_OPTIONS,
  REVIEW_OPTIONS,
  SearchInput,
  SelectFilter,
} from '../components/incidents/FilterControls';
import { ReviewSectionTabs } from '../components/incidents/ReviewControls';
import { DownloadFootageControl } from '../components/monitoring/DownloadFootageControl';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  ReviewStatusBadge,
  TableSkeleton,
  WarningStatusBadge,
} from '../components/ui/Primitives';

function SimulatedAlertThumb({ alert, incident }: { alert: AlertItemRecord; incident?: Incident }) {
  const hasVehicle = alert.detectionPattern === 'vehicle_assisted';
  const locId = incident?.locationId || incident?.location?.locationId || 'LOC-01';
  return (
    <svg
      viewBox="0 0 320 180"
      className="h-full w-full"
      role="img"
      aria-label={`Simulated detection preview for ${alert.incidentId || alert.id}`}
    >
      <rect width="320" height="180" fill="#0B1220" />
      <rect x="0" y="110" width="320" height="70" fill="#1E293B" />
      <line x1="0" y1="110" x2="320" y2="110" stroke="#334155" strokeWidth="1.5" />
      {hasVehicle ? (
        <g>
          <rect x="38" y="68" width="102" height="56" fill="#334155" rx="4" />
          <rect x="34" y="64" width="110" height="70" fill="none" stroke="#F59E0B" strokeWidth="2" />
          <rect x="34" y="50" width="66" height="14" fill="#D97706" />
          <text x="38" y="60" fill="#FFFFFF" fontSize="8" fontFamily="monospace" fontWeight="700">
            vehicle
          </text>
        </g>
      ) : null}
      <g transform={hasVehicle ? 'translate(168, 70)' : 'translate(115, 68)'}>
        <circle cx="12" cy="8" r="6" fill="#94A3B8" />
        <rect x="6" y="16" width="12" height="24" fill="#64748B" rx="2" />
        <rect x="0" y="-2" width="24" height="58" fill="none" stroke="#3B82F6" strokeWidth="2" />
        <rect x="0" y="-15" width="52" height="13" fill="#1D4ED8" />
        <text x="4" y="-5" fill="#FFFFFF" fontSize="8" fontFamily="monospace" fontWeight="700">
          person
        </text>
      </g>
      <g transform={hasVehicle ? 'translate(210, 114)' : 'translate(156, 114)'}>
        <ellipse cx="12" cy="10" rx="10" ry="7" fill="#0F172A" stroke="#475569" strokeWidth="1" />
        <rect x="-2" y="0" width="28" height="20" fill="none" stroke="#EF4444" strokeWidth="2" />
        <rect x="-2" y="-13" width="66" height="13" fill="#DC2626" />
        <text x="2" y="-3" fill="#FFFFFF" fontSize="8" fontFamily="monospace" fontWeight="700">
          garbage_bag
        </text>
      </g>
      <rect x="8" y="8" width="118" height="16" fill="rgba(15, 23, 42, 0.85)" rx="3" />
      <text x="14" y="19" fill="#CBD5E1" fontSize="8.5" fontFamily="monospace">
        {locId} · SIMULATED
      </text>
    </svg>
  );
}

function AlertItem({
  alert,
  incident,
  matchedVideo,
  isOpen,
  onToggleOpen,
  onMarkRead,
  markingRead,
}: {
  alert: AlertItemRecord;
  incident?: Incident;
  matchedVideo?: DatasetVideo;
  isOpen: boolean;
  onToggleOpen: (alert: AlertItemRecord) => void;
  onMarkRead: (id: string) => void;
  markingRead: boolean;
}) {
  const alertVideoRef = useRef<HTMLVideoElement | null>(null);
  const unread = !alert.read;
  const videoName = alert.datasetVideoName || incident?.datasetVideoName;
  const videoSrc =
    alert.videoUrl ||
    matchedVideo?.objectUrl ||
    (videoName && videoName.toLowerCase().includes('vid0473_annotated')
      ? '/assets/aistudio/vid0473_annotated_168fac61.mp4'
      : '');
  const posterUrl =
    (alert.evidenceUrl && !alert.evidenceUrl.startsWith('simulated://') ? alert.evidenceUrl : '') ||
    matchedVideo?.thumbnailUrl ||
    undefined;
  const eventSec = alert.videoEventTimestamp ?? incident?.videoEventTimestamp;
  const generatedTimestamp = alert.generatedAt || alert.createdAt;

  return (
    <article
      className={cn(
        'border-b border-line px-4 py-4 transition-colors sm:px-6',
        unread ? 'bg-alert/[0.06]' : 'hover:bg-elevated/35',
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <button
          type="button"
          onClick={() => onToggleOpen(alert)}
          aria-expanded={isOpen}
          className="min-w-0 flex-1 rounded-btn text-left transition focus-visible:outline-none"
        >
          <div className="flex flex-wrap items-center gap-2 text-meta">
            <span className="tnum font-[var(--font-mono)] font-semibold text-content">{alert.id}</span>
            {alert.incidentId ? (
              <>
                <span className="text-content-muted" aria-hidden="true">·</span>
                <span className="tnum font-[var(--font-mono)] text-content-muted">{alert.incidentId}</span>
              </>
            ) : null}
            {incident?.location ? (
              <>
                <span className="text-content-muted" aria-hidden="true">·</span>
                <span className="text-content-secondary">
                  {incident.location.locationName} ({incident.locationId})
                </span>
              </>
            ) : null}
            {videoName ? (
              <>
                <span className="text-content-muted" aria-hidden="true">·</span>
                <span className="text-accent">{videoName}</span>
              </>
            ) : null}
            <span className="text-content-muted" aria-hidden="true">·</span>
            {unread ? (
              <span className="inline-flex items-center gap-1 font-semibold text-alert">
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                Unread
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-content-muted">
                <MailOpen className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
                Read
              </span>
            )}
          </div>

          <p className={cn('mt-1.5 text-body', unread ? 'font-medium text-content' : 'text-content-secondary')}>
            {alert.message}
          </p>
          <p className="mt-0.5 text-meta text-content-muted">
            {patternLabel(alert.detectionPattern)} · Generated{' '}
            <span className="tnum">
              {formatDateTime(generatedTimestamp)} ({timeAgo(generatedTimestamp)})
            </span>
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <WarningStatusBadge status={alert.warningStatus} />
            {incident ? (
              <ReviewStatusBadge status={incident.reviewStatus} />
            ) : (
              <span className="text-[11px] text-content-muted">Incident record unavailable</span>
            )}
          </div>
        </button>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
          <Button
            variant={isOpen ? 'secondary' : unread ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => onToggleOpen(alert)}
            icon={
              isOpen ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )
            }
          >
            {isOpen ? 'Close Message' : 'Open Message'}
          </Button>
          {alert.incidentId ? (
            <Link
              to={`/incidents/${alert.incidentId}`}
              onClick={() => {
                if (!alert.read) onMarkRead(alert.id);
              }}
              className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-btn border border-line bg-surface/70 px-3 text-meta font-medium text-content transition hover:bg-elevated"
            >
              View Incident
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
          {unread ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onMarkRead(alert.id)}
              loading={markingRead}
              icon={<Check className="h-4 w-4" aria-hidden="true" />}
            >
              Mark Read
            </Button>
          ) : null}
        </div>
      </div>

      {isOpen ? (
        <div className="mt-4 grid grid-cols-1 gap-4 rounded-card border border-line bg-canvas/70 p-4 sm:grid-cols-12 animate-fade-in">
          <div className="relative aspect-video w-full overflow-hidden rounded-btn border border-line bg-video sm:col-span-5">
            {videoSrc ? (
              <>
                <video
                  ref={alertVideoRef}
                  src={videoSrc}
                  poster={posterUrl}
                  controls
                  muted
                  playsInline
                  preload="metadata"
                  aria-label={`Incident alert video: ${videoName || alert.incidentId || alert.id}`}
                  className="h-full w-full bg-video object-contain"
                />
                {typeof eventSec === 'number' ? (
                  <span className="pointer-events-none absolute left-2 top-2 rounded bg-video/85 px-1.5 py-0.5 font-[var(--font-mono)] text-[10px] font-medium text-white tnum">
                    Event @ {formatVideoTime(eventSec)}
                  </span>
                ) : null}
              </>
            ) : alert.evidenceUrl && !alert.evidenceUrl.startsWith('simulated://') ? (
              <img src={alert.evidenceUrl} alt="Captured evidence thumbnail" className="h-full w-full object-cover" />
            ) : alert.evidenceUrl ? (
              <SimulatedAlertThumb alert={alert} incident={incident} />
            ) : (
              <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-content-muted">
                <Film className="h-5 w-5" aria-hidden="true" />
                <span className="text-[11px]">No video</span>
              </span>
            )}
          </div>

          <div className="flex flex-col justify-between gap-3 sm:col-span-7">
            <div>
              <p className="text-meta font-semibold text-content">Notification Message Details (ALERTS)</p>
              <p className="mt-1 text-body text-content-secondary">{alert.message}</p>
            </div>

            <dl className="grid grid-cols-1 gap-2 rounded-btn border border-line bg-surface/80 p-3 text-meta sm:grid-cols-2">
              <div>
                <dt className="text-[11px] text-content-muted">Alert ID (PK)</dt>
                <dd className="font-[var(--font-mono)] font-medium text-content tnum">{alert.id}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-content-muted">Incident ID (FK)</dt>
                <dd className="font-[var(--font-mono)] text-content-secondary tnum">{alert.incidentId || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-content-muted">Generated at</dt>
                <dd className="text-content-secondary tnum">{formatDateTime(generatedTimestamp)}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-content-muted">Location (FK)</dt>
                <dd className="text-content-secondary">
                  {incident?.location ? `${incident.location.locationName} (${incident.locationId})` : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-content-muted">Read by (Admin FK)</dt>
                <dd className="text-content-secondary">
                  {alert.readByAdminId ? `${alert.readByAdminId} · ` : ''}
                  {alert.readBy || 'Marked on open'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-content-muted">Read at</dt>
                <dd className="text-content-secondary tnum">
                  {alert.readAt ? formatDateTime(alert.readAt) : formatDateTime(new Date().toISOString())}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <DownloadFootageControl
                size="sm"
                variant="secondary"
                placement="up"
                getVideoEl={() => alertVideoRef.current}
                baseName={videoName || alert.incidentId || alert.id}
                videoUrl={videoSrc || undefined}
                mimeType={matchedVideo?.mimeType}
                fallbackImageUrl={
                  posterUrl ||
                  (alert.evidenceUrl && !alert.evidenceUrl.startsWith('simulated://')
                    ? alert.evidenceUrl
                    : undefined)
                }
                timestampSec={eventSec}
                fallbackLabel={`${alert.id} · ${alert.message}`}
              />
              {alert.incidentId ? (
                <Link
                  to={`/incidents/${alert.incidentId}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-btn bg-accent-strong px-3 text-meta font-medium text-white shadow-sm transition hover:bg-accent-hover"
                >
                  Open Incident Record
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </article>
  );
}

export function AlertsPage() {
  const { alerts, incidents, datasetVideos, unreadCount, markAlertRead, markAllAlertsRead, status, error, refresh } =
    useAppStore();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [pattern, setPattern] = useState('all');
  const [section, setSection] = useState<ReviewSection>('all');
  const [reviewStatus, setReviewStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [openAlertId, setOpenAlertId] = useState<string | null>(null);

  const sectionCounts = useMemo(() => computeAlertSectionCounts(alerts, incidents), [alerts, incidents]);

  const filtered = useMemo(
    () => filterAlerts(alerts, incidents, { search, pattern, section, reviewStatus, from, to }),
    [alerts, incidents, search, pattern, section, reviewStatus, from, to],
  );
  const unreadInView = filtered.filter((a) => !a.read).length;

  const clear = () => {
    setSearch('');
    setPattern('all');
    setSection('all');
    setReviewStatus('all');
    setFrom('');
    setTo('');
  };

  const onMarkAll = async () => {
    setMarkingAll(true);
    try {
      await markAllAlertsRead();
      toast.push({ variant: 'success', title: 'All notifications marked as read' });
    } catch (err) {
      toast.push({ variant: 'danger', title: 'Could not mark notifications', description: errorMsg(err) });
    } finally {
      setMarkingAll(false);
    }
  };

  const onMarkOne = async (id: string) => {
    setMarkingId(id);
    try {
      await markAlertRead(id);
    } catch (err) {
      toast.push({ variant: 'danger', title: 'Could not update notification', description: errorMsg(err) });
    } finally {
      setMarkingId(null);
    }
  };

  const handleToggleOpen = (al: AlertItemRecord) => {
    setOpenAlertId((prev) => {
      const opening = prev !== al.id;
      if (opening && !al.read) {
        void onMarkOne(al.id);
      }
      return opening ? al.id : null;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-page-title text-content">Incident Alerts & Notifications</h2>
            {unreadCount > 0 ? (
              <span className="tnum inline-flex items-center gap-1.5 rounded-md border border-alert/40 bg-alert/10 px-2.5 py-0.5 text-meta font-medium text-alert">
                <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                {unreadCount} pending to read
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-ok/40 bg-ok/10 px-2.5 py-0.5 text-meta font-medium text-ok">
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                0 pending to read · All caught up
              </span>
            )}
          </div>
          <p className="mt-1 text-body text-content-muted">
            Click any notification message to open its full alert details—opening a message automatically reduces the pending count.
          </p>
        </div>

        <Button
          variant="secondary"
          onClick={onMarkAll}
          loading={markingAll}
          disabled={unreadCount === 0}
          icon={<CheckCheck className="h-4 w-4" aria-hidden="true" />}
        >
          Mark All as Read
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-line bg-canvas/30 px-6 py-3.5">
          <ReviewSectionTabs value={section} counts={sectionCounts} onChange={setSection} />
        </div>
        <FilterBar onClear={clear}>
          <SearchInput
            id="alert-search"
            label="Search"
            value={search}
            onChange={setSearch}
            placeholder="Alert, incident or video"
          />
          <SelectFilter
            id="alert-pattern"
            label="Detection type"
            value={pattern}
            onChange={setPattern}
            options={PATTERN_OPTIONS}
          />
          <SelectFilter
            id="alert-review"
            label="Review status"
            value={reviewStatus}
            onChange={setReviewStatus}
            options={REVIEW_OPTIONS}
          />
          <DateInput id="alert-from" label="From" value={from} onChange={setFrom} />
          <DateInput id="alert-to" label="To" value={to} onChange={setTo} />
        </FilterBar>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas/40 px-6 py-2.5">
          <p className="text-meta text-content-muted tnum">
            {filtered.length} notification{filtered.length === 1 ? '' : 's'} · {unreadInView} pending in view
          </p>
          <p className="text-meta font-medium text-content-secondary tnum" role="status" aria-live="polite">
            {unreadCount} pending to read
          </p>
        </div>

        {status === 'loading' ? (
          <div className="px-6 py-6">
            <TableSkeleton rows={5} />
          </div>
        ) : status === 'error' ? (
          <ErrorState title="Notifications unavailable" description={error} onRetry={refresh} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No notifications match these filters"
            description="Clear the filters or run a dataset demonstration in Live Monitoring."
            action={
              alerts.length > 0 ? (
                <Button variant="secondary" size="sm" onClick={clear}>
                  Clear filters
                </Button>
              ) : null
            }
          />
        ) : (
          <ul>
            {filtered.map((al) => {
              const inc = incidents.find((i) => i.id === al.incidentId);
              const matchedVideo = datasetVideos.find(
                (v) =>
                  (al.datasetVideoId && v.id === al.datasetVideoId) ||
                  (inc?.datasetVideoId && v.id === inc.datasetVideoId) ||
                  (al.datasetVideoName && v.name === al.datasetVideoName) ||
                  (inc?.datasetVideoName && v.name === inc.datasetVideoName),
              );
              return (
                <li key={al.id}>
                  <AlertItem
                    alert={al}
                    incident={inc}
                    matchedVideo={matchedVideo}
                    isOpen={openAlertId === al.id}
                    onToggleOpen={handleToggleOpen}
                    onMarkRead={onMarkOne}
                    markingRead={markingId === al.id}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
