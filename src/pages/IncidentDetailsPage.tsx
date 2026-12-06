import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BellRing,
  Camera,
  Check,
  Clock,
  Code2,
  History,
  ImageOff,
  MapPin,
  Save,
  Volume2,
} from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import { useToast } from '../context/ToastContext';
import { errorMsg } from '../services/demoClient';
import type { Incident, ReviewStatus } from '../types';
import { cwAudio } from '../utils/audio';
import {
  formatCoords,
  formatDateTime,
  formatLocationLabel,
  formatVideoTime,
  inferDetectionVerdict,
  patternLabel,
  verdictLabel,
} from '../utils/formatters';
import { QUICK_REVIEW_TEMPLATES } from '../utils/demoPresets';
import { ReviewDecisionCards } from '../components/incidents/ReviewControls';
import { DownloadFootageControl } from '../components/monitoring/DownloadFootageControl';
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  ReviewStatusBadge,
  WarningStatusBadge,
} from '../components/ui/Primitives';

function SimulatedEvidenceFrame({ incident }: { incident: Incident }) {
  const hasVehicle = incident.detectionPattern === 'vehicle_assisted';
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-btn border border-line bg-video">
      <svg viewBox="0 0 640 360" className="h-full w-full" role="img" aria-label={`Simulated evidence frame for ${incident.id}`}>
        <rect width="640" height="360" fill="#0B1220" />
        <rect x="0" y="220" width="640" height="140" fill="#1E293B" />
        <line x1="0" y1="220" x2="640" y2="220" stroke="#334155" strokeWidth="2" />
        <rect x="28" y="88" width="584" height="132" fill="#172033" />

        {hasVehicle ? (
          <g>
            <rect x="78" y="138" width="210" height="114" fill="#334155" rx="6" />
            <rect x="92" y="150" width="84" height="40" fill="#1E293B" rx="3" />
            <circle cx="122" cy="252" r="18" fill="#0F172A" stroke="#64748B" strokeWidth="4" />
            <circle cx="242" cy="252" r="18" fill="#0F172A" stroke="#64748B" strokeWidth="4" />
            <rect x="70" y="130" width="226" height="142" fill="none" stroke="#F59E0B" strokeWidth="2.5" />
            <rect x="70" y="110" width="112" height="20" fill="#D97706" />
            <text x="76" y="124" fill="#FFFFFF" fontSize="11" fontFamily="monospace" fontWeight="700">
              vehicle 0.93
            </text>
          </g>
        ) : null}

        <g transform={hasVehicle ? 'translate(335, 146)' : 'translate(220, 142)'}>
          <circle cx="22" cy="14" r="11" fill="#94A3B8" />
          <rect x="10" y="28" width="24" height="48" fill="#64748B" rx="3" />
          <rect x="12" y="76" width="8" height="32" fill="#475569" />
          <rect x="24" y="76" width="8" height="32" fill="#475569" />
          <rect x="0" y="-2" width="46" height="114" fill="none" stroke="#3B82F6" strokeWidth="2.5" />
          <rect x="0" y="-22" width="96" height="20" fill="#1D4ED8" />
          <text x="6" y="-8" fill="#FFFFFF" fontSize="11" fontFamily="monospace" fontWeight="700">
            person 0.94
          </text>
        </g>

        <g transform={hasVehicle ? 'translate(410, 232)' : 'translate(300, 232)'}>
          <ellipse cx="22" cy="18" rx="20" ry="13" fill="#0F172A" stroke="#475569" strokeWidth="1.5" />
          <rect x="-2" y="0" width="48" height="36" fill="none" stroke="#EF4444" strokeWidth="2.5" />
          <rect x="-2" y="-20" width="122" height="20" fill="#DC2626" />
          <text x="4" y="-6" fill="#FFFFFF" fontSize="11" fontFamily="monospace" fontWeight="700">
            garbage_bag 0.91
          </text>
        </g>

        <rect x="14" y="14" width="280" height="26" fill="rgba(15, 23, 42, 0.8)" rx="4" />
        <text x="22" y="31" fill="#E2E8F0" fontSize="12" fontFamily="monospace">
          {incident.location?.locationId || 'LOC-01'} · SIMULATED EVIDENCE FRAME
        </text>
      </svg>
    </div>
  );
}

export function IncidentDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { incidents, alerts, datasetVideos, updateIncidentReview, triggerIncidentWarningLog, markAlertRead } =
    useAppStore();
  const toast = useToast();

  const incident = incidents.find((i) => i.id === id);
  const linkedAlerts = incident ? alerts.filter((a) => a.incidentId === incident.id) : [];

  const matchedVideo = incident
    ? (incident.datasetVideoId ? datasetVideos.find((v) => v.id === incident.datasetVideoId) : undefined) ||
      (incident.datasetVideoName ? datasetVideos.find((v) => v.name === incident.datasetVideoName) : undefined)
    : undefined;
  const incidentVideoSrc =
    matchedVideo?.objectUrl ||
    incident?.videoPath ||
    (incident?.datasetVideoName?.toLowerCase().includes('vid0473_annotated')
      ? '/assets/aistudio/vid0473_annotated_168fac61.mp4'
      : '');

  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>(incident?.reviewStatus || 'pending');
  const [reviewNote, setReviewNote] = useState<string>(incident?.reviewNote || '');
  const [mediaView, setMediaView] = useState<'video' | 'frame'>('video');
  const [showRawMeta, setShowRawMeta] = useState(false);
  const [saving, setSaving] = useState(false);
  const [triggeringWarn, setTriggeringWarn] = useState(false);
  const incidentVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (incident) {
      setReviewStatus(incident.reviewStatus);
      setReviewNote(incident.reviewNote || '');
    }
  }, [incident?.id, incident?.reviewStatus, incident?.reviewNote]);

  if (!incident) {
    return (
      <Card>
        <EmptyState
          title="Incident not found"
          description={`No incident record matched ID "${id}".`}
          action={
            <Link
              to="/incidents"
              className="inline-flex h-10 items-center gap-2 rounded-btn bg-accent-strong px-4 text-meta font-medium text-white shadow-sm transition hover:bg-accent-hover"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Incident History
            </Link>
          }
        />
      </Card>
    );
  }

  const handleSelectDecision = (nextStatus: ReviewStatus) => {
    setReviewStatus(nextStatus);
    const tpl = QUICK_REVIEW_TEMPLATES.find((t) => t.status === nextStatus);
    const isUsingPresetNote =
      !reviewNote.trim() || QUICK_REVIEW_TEMPLATES.some((t) => t.note === reviewNote.trim());
    if (tpl && isUsingPresetNote) {
      setReviewNote(tpl.note);
    }
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateIncidentReview(incident.id, {
        reviewStatus,
        detectionVerdict: inferDetectionVerdict(reviewStatus),
        reviewNote: reviewNote.trim(),
      });
      toast.push({
        variant: 'success',
        title: `Incident ${incident.id} updated`,
        description: 'Review decision and operator notes have been saved.',
      });
    } catch (err) {
      toast.push({ variant: 'danger', title: 'Could not save review', description: errorMsg(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleLogTestWarning = async () => {
    cwAudio.unlock();
    cwAudio.playWarning(1800);
    setTriggeringWarn(true);
    try {
      await triggerIncidentWarningLog(incident.id);
      toast.push({
        variant: 'info',
        title: 'Audible warning played & logged',
        description: `New entry added to WARNING LOGS for ${incident.id}.`,
      });
    } catch (err) {
      toast.push({ variant: 'danger', title: 'Could not log warning', description: errorMsg(err) });
    } finally {
      setTriggeringWarn(false);
    }
  };

  const warningLogs = incident.warningLogs?.length
    ? [...incident.warningLogs].sort((a, b) => new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime())
    : [incident.warningLog];

  const timelineSteps = [
    { label: 'Dumping Pattern Detected', at: incident.timeline.detectedAt },
    { label: 'Warning Requested', at: incident.timeline.warningRequestedAt },
    { label: 'Warning Result Recorded', at: incident.timeline.warningResultAt },
    { label: 'Alert Delivered to Console', at: incident.timeline.alertDeliveredAt },
    { label: 'Evidence Frame Available', at: incident.timeline.evidenceAvailableAt },
    {
      label: incident.reviewedBy ? `Reviewed by ${incident.reviewedBy}` : 'Operator Review',
      at: incident.reviewedAt,
    },
  ].filter((step) => Boolean(step.at));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/incidents"
            className="inline-flex items-center gap-1.5 text-meta font-medium text-content-muted transition hover:text-content"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Incident History
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h2 className="font-[var(--font-mono)] text-page-title text-content tnum">{incident.id}</h2>
            <WarningStatusBadge status={incident.warningStatus} />
            <ReviewStatusBadge status={incident.reviewStatus} />
          </div>
          <p className="mt-1 text-body text-content-muted">
            {patternLabel(incident.detectionPattern)} · Detected {formatDateTime(incident.detectedAt)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <Card>
            <CardHeader
              title={incidentVideoSrc ? 'Captured Evidence & Video' : 'Captured Evidence Frame'}
              subtitle={
                incident.datasetVideoName
                  ? `${incident.datasetVideoName} · Event at ${formatVideoTime(incident.videoEventTimestamp || 0)}`
                  : 'Annotated frame from detection window'
              }
              icon={<Camera className="h-5 w-5" aria-hidden="true" />}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  {incidentVideoSrc ? (
                    <div className="inline-flex rounded-btn border border-line bg-canvas p-0.5">
                      <button
                        type="button"
                        onClick={() => setMediaView('video')}
                        className={`rounded px-2.5 py-1 text-meta font-medium transition ${
                          mediaView === 'video' ? 'bg-accent-strong text-white' : 'text-content-muted hover:text-content'
                        }`}
                      >
                        Video Clip
                      </button>
                      <button
                        type="button"
                        onClick={() => setMediaView('frame')}
                        className={`rounded px-2.5 py-1 text-meta font-medium transition ${
                          mediaView === 'frame' ? 'bg-accent-strong text-white' : 'text-content-muted hover:text-content'
                        }`}
                      >
                        Captured Frame
                      </button>
                    </div>
                  ) : null}
                  <DownloadFootageControl
                    size="sm"
                    variant="secondary"
                    getVideoEl={() => incidentVideoRef.current}
                    baseName={incident.datasetVideoName || incident.id}
                    videoUrl={incidentVideoSrc || undefined}
                    mimeType={matchedVideo?.mimeType}
                    fallbackImageUrl={
                      (incident.evidence?.url && !incident.evidence.url.startsWith('simulated://')
                        ? incident.evidence.url
                        : undefined) || matchedVideo?.thumbnailUrl
                    }
                    timestampSec={incident.videoEventTimestamp}
                    fallbackLabel={`${incident.id} · ${incident.location?.locationName || ''}`}
                  />
                </div>
              }
            />
            <div className="p-6">
              {incidentVideoSrc && mediaView === 'video' ? (
                <div className="overflow-hidden rounded-btn border border-line bg-video">
                  <video
                    ref={incidentVideoRef}
                    src={incidentVideoSrc}
                    poster={
                      (incident.evidence?.url && !incident.evidence.url.startsWith('simulated://')
                        ? incident.evidence.url
                        : undefined) || matchedVideo?.thumbnailUrl || undefined
                    }
                    controls
                    muted
                    playsInline
                    preload="metadata"
                    aria-label={`Incident video clip: ${incident.datasetVideoName || incident.id}`}
                    className="aspect-video w-full bg-video object-contain"
                  />
                </div>
              ) : incident.evidenceState === 'available' && incident.evidence ? (
                incident.evidence.url.startsWith('simulated://') ? (
                  <SimulatedEvidenceFrame incident={incident} />
                ) : (
                  <div className="overflow-hidden rounded-btn border border-line bg-video">
                    <img
                      src={incident.evidence.url}
                      alt={`Captured evidence frame for ${incident.id}`}
                      className="aspect-video w-full object-contain"
                    />
                  </div>
                )
              ) : (
                <div className="flex aspect-video flex-col items-center justify-center rounded-btn border border-dashed border-line bg-canvas text-center">
                  <ImageOff className="h-8 w-8 text-content-muted" aria-hidden="true" />
                  <p className="mt-2 text-body font-medium text-content">
                    {incident.evidenceState === 'pending' ? 'Evidence capture pending' : 'Evidence frame unavailable'}
                  </p>
                  <p className="mt-1 text-meta text-content-muted">
                    Incident metadata and warning execution logs remain preserved below.
                  </p>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="INCIDENT & LOCATION Metadata"
              subtitle="Entity attributes, media paths, coordinates, and detection_metadata"
              icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowRawMeta((s) => !s)}
                  icon={<Code2 className="h-4 w-4" aria-hidden="true" />}
                >
                  {showRawMeta ? 'Structured View' : 'JSON Metadata'}
                </Button>
              }
            />
            {showRawMeta ? (
              <div className="p-6">
                <pre className="max-h-72 overflow-auto rounded-btn border border-line bg-canvas p-4 font-[var(--font-mono)] text-[12px] text-content-secondary scroll-thin">
                  {JSON.stringify(
                    {
                      incident_id: incident.id,
                      location_id: incident.locationId || incident.location?.locationId,
                      detection_type: incident.detectionPattern,
                      detected_at: formatDateTime(incident.detectedAt),
                      image_path: incident.imagePath || incident.evidence?.url || null,
                      video_path: incident.videoPath || incidentVideoSrc || null,
                      status: incident.reviewStatus,
                      reviewed_by: incident.reviewedByAdminId || null,
                      reviewed_at: incident.reviewedAt ? formatDateTime(incident.reviewedAt) : null,
                      detection_metadata: incident.detectionMetadata,
                    },
                    null,
                    2,
                  )}
                </pre>
              </div>
            ) : (
              <dl className="divide-y divide-line">
                <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                  <dt className="text-meta text-content-muted">Verification verdict</dt>
                  <dd className="text-body font-medium text-content">
                    {verdictLabel(incident.reviewStatus, incident.detectionVerdict)}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                  <dt className="text-meta text-content-muted">Detection type</dt>
                  <dd className="text-body font-medium text-content">{patternLabel(incident.detectionPattern)}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                  <dt className="text-meta text-content-muted">Objects detected</dt>
                  <dd className="font-[var(--font-mono)] text-meta text-content-secondary">
                    {incident.detectionMetadata.objectsDetected.join(', ')}
                  </dd>
                </div>
                {incident.detectionMetadata.confidenceScore !== undefined ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                    <dt className="text-meta text-content-muted">Model confidence</dt>
                    <dd className="font-[var(--font-mono)] text-meta font-semibold text-ok tnum">
                      {incident.detectionMetadata.confidenceScore.toFixed(1)}%
                    </dd>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                  <dt className="text-meta text-content-muted">Temporal window / frames</dt>
                  <dd className="text-body text-content-secondary tnum">
                    {incident.detectionMetadata.temporalWindowSeconds}s · {incident.detectionMetadata.framesAnalysed}{' '}
                    frames
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                  <dt className="text-meta text-content-muted">Location (location_id FK)</dt>
                  <dd className="text-body text-content-secondary">{formatLocationLabel(incident.location)}</dd>
                </div>
                {incident.location.cameraId || incident.location.zoneName ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                    <dt className="text-meta text-content-muted">Camera & enforcement zone</dt>
                    <dd className="text-body text-content-secondary">
                      {[incident.location.cameraId, incident.location.zoneName].filter(Boolean).join(' · ')}
                    </dd>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                  <dt className="text-meta text-content-muted">GPS coordinates</dt>
                  <dd className="font-[var(--font-mono)] text-meta text-content-secondary tnum">
                    {formatCoords(incident.location)}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                  <dt className="text-meta text-content-muted">Media paths (image / video)</dt>
                  <dd className="max-w-md truncate font-[var(--font-mono)] text-[11px] text-content-secondary">
                    {incident.videoPath || incident.imagePath || incident.evidence?.url || '—'}
                  </dd>
                </div>
                {incident.detectionMetadata.wasteEstimate ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                    <dt className="text-meta text-content-muted">Estimated waste</dt>
                    <dd className="text-body text-content-secondary">{incident.detectionMetadata.wasteEstimate}</dd>
                  </div>
                ) : null}
                {incident.detectionMetadata.subjectDescription ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                    <dt className="text-meta text-content-muted">Subject / vehicle</dt>
                    <dd className="text-body text-content-secondary">{incident.detectionMetadata.subjectDescription}</dd>
                  </div>
                ) : null}
                {incident.detectionMetadata.demoNotes ? (
                  <div className="px-6 py-3">
                    <dt className="text-meta text-content-muted">Detection summary</dt>
                    <dd className="mt-1 text-body text-content-secondary">{incident.detectionMetadata.demoNotes}</dd>
                  </div>
                ) : null}
                {incident.datasetVideoName ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                    <dt className="text-meta text-content-muted">Source dataset clip</dt>
                    <dd className="text-body text-content-secondary tnum">
                      {incident.datasetVideoName} @ {formatVideoTime(incident.videoEventTimestamp || 0)}
                    </dd>
                  </div>
                ) : null}
              </dl>
            )}
          </Card>
        </div>

        <div className="space-y-6 xl:col-span-5">
          <Card>
            <CardHeader
              title="Administrator Review"
              subtitle="Verify footage and record action taken"
              icon={<Check className="h-5 w-5" aria-hidden="true" />}
            />
            <form onSubmit={handleSaveReview} className="space-y-4 p-6">
              <div>
                <span className="label">Review decision & section</span>
                <ReviewDecisionCards value={reviewStatus} onChange={handleSelectDecision} />
              </div>

              <div>
                <label htmlFor="review-note" className="label">
                  Operator review note
                </label>
                <textarea
                  id="review-note"
                  rows={4}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Document municipal dispatch action, verification details, or false-positive reason…"
                  className="input-base min-h-[104px] resize-y"
                />
              </div>

              {incident.reviewedBy && incident.reviewedAt ? (
                <p className="text-meta text-content-muted tnum">
                  Reviewed by {incident.reviewedByAdminId ? `${incident.reviewedByAdminId} · ` : ''}
                  {incident.reviewedBy} · {formatDateTime(incident.reviewedAt)}
                </p>
              ) : null}

              <Button type="submit" block loading={saving} icon={<Save className="h-4 w-4" aria-hidden="true" />}>
                {saving ? 'Saving review…' : 'Save Review'}
              </Button>
            </form>
          </Card>

          <Card>
            <CardHeader
              title={`Warning Execution Logs (${warningLogs.length})`}
              subtitle="WARNING LOGS (1 → 0*) · Audible deterrence history"
              icon={<Volume2 className="h-5 w-5" aria-hidden="true" />}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  loading={triggeringWarn}
                  onClick={handleLogTestWarning}
                  icon={<Volume2 className="h-4 w-4" aria-hidden="true" />}
                >
                  Trigger Warning
                </Button>
              }
            />
            <ul className="divide-y divide-line">
              {warningLogs.map((w) => (
                <li key={w.warningId} className="space-y-1.5 px-6 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-[var(--font-mono)] text-meta font-semibold text-content tnum">
                      {w.warningId}
                    </span>
                    <WarningStatusBadge status={w.executionStatus} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-meta text-content-secondary">
                    <span>{w.warningType}</span>
                    <span className="tnum text-content-muted">{formatDateTime(w.triggeredAt)}</span>
                  </div>
                  {w.errorMessage ? <p className="text-meta text-alert">{w.errorMessage}</p> : null}
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader
              title={`Linked Alerts (${linkedAlerts.length})`}
              subtitle="ALERTS (1 → 0*) · Notifications generated for this incident"
              icon={<BellRing className="h-5 w-5" aria-hidden="true" />}
            />
            {linkedAlerts.length === 0 ? (
              <p className="px-6 py-4 text-meta text-content-muted">No alert notifications logged for this incident.</p>
            ) : (
              <ul className="divide-y divide-line">
                {linkedAlerts.map((al) => (
                  <li key={al.id} className="space-y-1.5 px-6 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-[var(--font-mono)] text-meta font-semibold text-content tnum">
                        {al.id}
                      </span>
                      {al.read ? (
                        <span className="text-[11px] font-medium text-ok">
                          Read{al.readByAdminId ? ` · ${al.readByAdminId}` : ''}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void markAlertRead(al.id)}
                          className="text-[11px] font-semibold text-alert hover:underline"
                        >
                          Unread · Mark read
                        </button>
                      )}
                    </div>
                    <p className="text-meta text-content-secondary">{al.message}</p>
                    <p className="text-[11px] text-content-muted tnum">
                      Generated {formatDateTime(al.generatedAt || al.createdAt)}
                      {al.read && al.readAt ? ` · Read ${formatDateTime(al.readAt)}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Incident Timeline"
              subtitle="Chronological system and operator milestones"
              icon={<History className="h-5 w-5" aria-hidden="true" />}
            />
            <ul className="divide-y divide-line">
              {timelineSteps.map((step) => (
                <li key={step.label} className="flex items-center justify-between gap-3 px-6 py-3">
                  <span className="flex items-center gap-2 text-body text-content-secondary">
                    <Clock className="h-4 w-4 text-content-muted" aria-hidden="true" />
                    {step.label}
                  </span>
                  <span className="text-meta text-content-muted tnum">{formatDateTime(step.at)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
