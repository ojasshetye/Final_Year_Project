import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Save, Sparkles } from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';
import type { DatasetCategory, DatasetVideo, ReviewStatus } from '../../types';
import {
  buildRealisticDemoPatch,
  DEMO_SCENARIO_PRESETS,
  QUICK_REVIEW_TEMPLATES,
} from '../../utils/demoPresets';
import {
  DATASET_CATEGORIES,
  formatDateTime,
  formatVideoTime,
  inferDetectionVerdict,
  LOCATIONS,
} from '../../utils/formatters';
import { ReviewDecisionCards } from '../incidents/ReviewControls';
import { DownloadFootageControl } from './DownloadFootageControl';
import { Badge, Button, Modal, ReviewStatusBadge } from '../ui/Primitives';

export function VideoReviewModal({
  video,
  open,
  onClose,
}: {
  video: DatasetVideo | null;
  open: boolean;
  onClose: () => void;
}) {
  const { incidents, locations, reviewDatasetVideo } = useAppStore();
  const availableLocations = locations.length > 0 ? locations : LOCATIONS;
  const modalVideoRef = useRef<HTMLVideoElement | null>(null);

  const [category, setCategory] = useState<DatasetCategory>('vehicle_assisted');
  const [eventTimestamp, setEventTimestamp] = useState<number>(6);
  const [locationId, setLocationId] = useState<string>(LOCATIONS[0].locationId);
  const [cameraId, setCameraId] = useState<string>(LOCATIONS[0].cameraId || 'CAM-BL-04');
  const [zoneName, setZoneName] = useState<string>(LOCATIONS[0].zoneName || '');
  const [confidenceScore, setConfidenceScore] = useState<number>(94.2);
  const [wasteEstimate, setWasteEstimate] = useState<string>('');
  const [subjectDescription, setSubjectDescription] = useState<string>('');
  const [demoNotes, setDemoNotes] = useState<string>('');
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>('pending');
  const [reviewNote, setReviewNote] = useState<string>('');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(DEMO_SCENARIO_PRESETS[0].id);
  const [saving, setSaving] = useState(false);

  const linkedIncident = video
    ? (video.linkedIncidentId ? incidents.find((i) => i.id === video.linkedIncidentId) : undefined) ||
      incidents.find((i) => i.datasetVideoId === video.id)
    : undefined;

  useEffect(() => {
    if (!video || !open) return;
    const loc = availableLocations.find((l) => l.locationId === video.locationId) || availableLocations[0];
    setCategory(video.category);
    setEventTimestamp(video.eventTimestamp ?? 0);
    setLocationId(loc.locationId);
    setCameraId(video.cameraId || loc.cameraId || 'CAM-CW-01');
    setZoneName(video.zoneName || loc.zoneName || 'Municipal Monitoring Zone');
    setConfidenceScore(video.confidenceScore ?? 94.2);
    setWasteEstimate(video.wasteEstimate || '');
    setSubjectDescription(video.subjectDescription || '');
    setDemoNotes(video.demoNotes || '');
    setReviewStatus(linkedIncident?.reviewStatus || video.reviewStatus || 'pending');
    setReviewNote(linkedIncident?.reviewNote ?? video.reviewNote ?? '');
  }, [video, open, linkedIncident?.reviewStatus, linkedIncident?.reviewNote]);

  if (!video) return null;

  const handleApplyPreset = (presetId?: string) => {
    const patch = buildRealisticDemoPatch(
      {
        name: video.name,
        category,
        duration: video.duration,
        locationId,
        eventTimestamp,
      },
      presetId,
    );
    const chosenPreset =
      (presetId ? DEMO_SCENARIO_PRESETS.find((p) => p.id === presetId) : undefined) ||
      DEMO_SCENARIO_PRESETS[0];
    const loc =
      availableLocations.find((l) => l.locationId === (patch.locationId || locationId)) || availableLocations[0];
    if (patch.category) setCategory(patch.category);
    if (typeof patch.eventTimestamp === 'number') setEventTimestamp(patch.eventTimestamp);
    setLocationId(loc.locationId);
    setCameraId(patch.cameraId || loc.cameraId || 'CAM-CW-01');
    setZoneName(patch.zoneName || loc.zoneName || '');
    if (typeof patch.confidenceScore === 'number') setConfidenceScore(patch.confidenceScore);
    setWasteEstimate(patch.wasteEstimate || '');
    setSubjectDescription(patch.subjectDescription || '');
    setDemoNotes(patch.demoNotes || '');
    if (!reviewNote.trim()) {
      setReviewNote(chosenPreset.suggestedReviewNote);
    }
  };

  const handleSelectDecision = (nextStatus: ReviewStatus) => {
    setReviewStatus(nextStatus);
    const tpl = QUICK_REVIEW_TEMPLATES.find((t) => t.status === nextStatus);
    const isUsingPresetNote =
      !reviewNote.trim() || QUICK_REVIEW_TEMPLATES.some((t) => t.note === reviewNote.trim());
    if (tpl && isUsingPresetNote) {
      setReviewNote(tpl.note);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await reviewDatasetVideo(video.id, {
        reviewStatus,
        detectionVerdict: inferDetectionVerdict(reviewStatus),
        reviewNote,
        category,
        eventTimestamp,
        locationId,
        cameraId,
        zoneName,
        confidenceScore,
        wasteEstimate,
        subjectDescription,
        demoNotes,
        videoEl: modalVideoRef.current,
        createIncidentIfMissing: true,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      widthClassName="max-w-3xl"
      title={`Review Video · ${video.name}`}
      description="Inspect footage, record operator review status, and customize realistic demo metadata"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            {linkedIncident ? (
              <Link
                to={`/incidents/${linkedIncident.id}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-meta font-medium text-accent hover:underline"
              >
                Open Incident {linkedIncident.id}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <span className="text-meta text-content-muted">
                {category === 'normal_activity'
                  ? 'Normal activity clips save review metadata without generating an incident.'
                  : 'Saving creates or updates the linked incident record in History & Alerts.'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="video-review-form"
              size="sm"
              loading={saving}
              icon={<Save className="h-4 w-4" aria-hidden="true" />}
            >
              {saving ? 'Saving…' : 'Save Review & Demo Data'}
            </Button>
          </div>
        </div>
      }
    >
      <form id="video-review-form" onSubmit={handleSave} className="max-h-[72vh] space-y-5 overflow-y-auto pr-1 scroll-thin">
        <div className="rounded-btn border border-line bg-video">
          <video
            ref={modalVideoRef}
            key={video.id}
            src={video.objectUrl}
            poster={video.thumbnailUrl || undefined}
            controls
            muted
            playsInline
            preload="metadata"
            className="aspect-video w-full rounded-t-btn bg-video object-contain"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-btn border-t border-line bg-canvas/80 px-3 py-2 text-meta">
            <div className="flex flex-wrap items-center gap-2">
              <ReviewStatusBadge status={reviewStatus} />
              {linkedIncident ? (
                <Badge tone="info">Incident {linkedIncident.id}</Badge>
              ) : (
                <Badge tone="neutral">Not yet logged</Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-[var(--font-mono)] text-content-muted tnum">
                Duration {formatVideoTime(video.duration)} · Trigger @ {formatVideoTime(eventTimestamp)}
              </span>
              <DownloadFootageControl
                size="sm"
                variant="secondary"
                placement="up"
                getVideoEl={() => modalVideoRef.current}
                baseName={video.name}
                videoUrl={video.objectUrl}
                mimeType={video.mimeType}
                fallbackImageUrl={video.thumbnailUrl}
                timestampSec={eventTimestamp}
              />
            </div>
          </div>
        </div>

        <div className="rounded-btn border border-line bg-canvas/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-body font-semibold text-content">Realistic Demo Metadata</h3>
              <p className="text-meta text-content-muted">
                Used when generating alerts, captured evidence details, and incident reports
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Realistic demo scenario preset"
                value={selectedPresetId}
                onChange={(e) => setSelectedPresetId(e.target.value)}
                className="h-9 rounded-btn border border-line bg-surface px-2.5 text-meta text-content"
              >
                {DEMO_SCENARIO_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleApplyPreset(selectedPresetId)}
                icon={<Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />}
              >
                Fill Realistic Data
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="rev-category" className="label">
                Video category
              </label>
              <select
                id="rev-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as DatasetCategory)}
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
              <label htmlFor="rev-ts" className="label">
                Event timestamp (sec)
              </label>
              <input
                id="rev-ts"
                type="number"
                min={0}
                max={video.duration > 0 ? Math.max(1, Math.floor(video.duration)) : 3600}
                step={0.5}
                disabled={category === 'normal_activity'}
                value={eventTimestamp}
                onChange={(e) => setEventTimestamp(Math.max(0, parseFloat(e.target.value) || 0))}
                className="input-base tnum disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="rev-loc" className="label">
                Monitoring location
              </label>
              <select
                id="rev-loc"
                value={locationId}
                onChange={(e) => {
                  const loc =
                    availableLocations.find((l) => l.locationId === e.target.value) || availableLocations[0];
                  setLocationId(loc.locationId);
                  setCameraId(loc.cameraId || 'CAM-CW-01');
                  setZoneName(loc.zoneName || '');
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="rev-cam" className="label">
                Camera ID
              </label>
              <input
                id="rev-cam"
                type="text"
                value={cameraId}
                onChange={(e) => setCameraId(e.target.value)}
                placeholder="CAM-BL-04"
                className="input-base"
              />
            </div>
            <div>
              <label htmlFor="rev-zone" className="label">
                Municipal zone / ward
              </label>
              <input
                id="rev-zone"
                type="text"
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                placeholder="Municipal Enforcement Zone B"
                className="input-base"
              />
            </div>
            <div>
              <label htmlFor="rev-conf" className="label">
                AI confidence (%)
              </label>
              <input
                id="rev-conf"
                type="number"
                min={50}
                max={99.9}
                step={0.1}
                value={confidenceScore}
                onChange={(e) => setConfidenceScore(Math.min(99.9, Math.max(50, parseFloat(e.target.value) || 90)))}
                className="input-base tnum"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="rev-waste" className="label">
                Estimated waste & volume
              </label>
              <input
                id="rev-waste"
                type="text"
                value={wasteEstimate}
                onChange={(e) => setWasteEstimate(e.target.value)}
                placeholder="e.g. Blue domestic refuse bag (~15 kg)"
                className="input-base"
              />
            </div>
            <div>
              <label htmlFor="rev-subject" className="label">
                Subject / vehicle details
              </label>
              <input
                id="rev-subject"
                type="text"
                value={subjectDescription}
                onChange={(e) => setSubjectDescription(e.target.value)}
                placeholder="e.g. Silver hatchback trunk offload"
                className="input-base"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rev-demo-notes" className="label">
              Detection summary (for demo report)
            </label>
            <textarea
              id="rev-demo-notes"
              rows={2}
              value={demoNotes}
              onChange={(e) => setDemoNotes(e.target.value)}
              placeholder="Summary of detected dumping activity and environmental context…"
              className="input-base min-h-[68px] resize-y"
            />
          </div>
        </div>

        <div className="rounded-btn border border-line bg-canvas/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-ok" aria-hidden="true" />
              <h3 className="text-body font-semibold text-content">Operator Video Review</h3>
            </div>
            {video.reviewedBy && video.reviewedAt ? (
              <span className="text-meta text-content-muted tnum">
                Reviewed by {video.reviewedBy} · {formatDateTime(video.reviewedAt)}
              </span>
            ) : null}
          </div>

          <div className="space-y-3">
            <div>
              <span className="label">Review decision & section routing</span>
              <ReviewDecisionCards value={reviewStatus} onChange={handleSelectDecision} />
            </div>
            <div>
              <span className="label">Quick review templates</span>
              <div className="flex flex-wrap gap-2">
                {QUICK_REVIEW_TEMPLATES.map((tpl) => (
                  <Button
                    key={tpl.label}
                    variant={reviewStatus === tpl.status ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => {
                      setReviewStatus(tpl.status);
                      setReviewNote(tpl.note);
                    }}
                  >
                    {tpl.label}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="rev-note" className="label">
              Operator review note
            </label>
            <textarea
              id="rev-note"
              rows={3}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Document verification decision, field team dispatch, or false-positive reasoning…"
              className="input-base min-h-[84px] resize-y"
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}
