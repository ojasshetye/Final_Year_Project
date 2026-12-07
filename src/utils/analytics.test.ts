import test from 'node:test';
import assert from 'node:assert/strict';
import type { AlertItemRecord, DatasetVideo, Incident, MonitoringLocation } from '../types';
import {
  buildPatternCounts,
  buildTrendSeries,
  collectWarningLogs,
  computeKpis,
  computeLocationStats,
  computeReviewSectionCounts,
  DATE_RANGES,
  evaluateTriggerTimestamp,
  filterAlerts,
  filterDatasetVideosBySection,
  filterIncidents,
  markAlertsReadForIncident,
  resolveActiveWarningIncident,
} from './analytics';
import {
  buildCsvString,
  formatDateTime,
  formatTimeOnly,
  formatVideoTime,
  matchesReviewSection,
  patternLabel,
} from './formatters';
import { buildRealisticDemoPatch } from './demoPresets';
import {
  buildFrameFilename,
  buildVideoFilename,
  clampFrameTime,
  formatPreciseVideoTime,
  FRAME_STEP_SECONDS,
  sanitizeFilenamePart,
  stepFrameTimestamp,
} from './footageDownload';

function makeIncident(overrides: Partial<Incident>): Incident {
  const baseTime = '2026-12-03T10:00:00.000Z';
  const defaultWarningLog = {
    warningId: 'WL-261203-001',
    incidentId: overrides.id || 'CW-261203-001',
    warningType: 'audible_warning',
    triggeredAt: baseTime,
    executionStatus: 'played' as const,
  };
  return {
    id: 'CW-261203-001',
    detectedAt: baseTime,
    detectionPattern: 'person_direct',
    locationId: 'LOC-01',
    location: {
      locationId: 'LOC-01',
      locationName: 'Market Road Junction',
      latitude: 19.076,
      longitude: 72.8777,
      createdAt: baseTime,
    },
    warningStatus: 'played',
    warningLog: overrides.warningLog || defaultWarningLog,
    warningLogs: overrides.warningLogs || [overrides.warningLog || defaultWarningLog],
    reviewStatus: 'pending',
    evidenceState: 'available',
    detectionMetadata: {
      objectsDetected: ['person', 'garbage_bag'],
      temporalWindowSeconds: 3.0,
      framesAnalysed: 75,
    },
    timeline: {
      detectedAt: baseTime,
    },
    ...overrides,
  };
}

test('computeKpis accurately counts today, pending/under_review, resolved, false detections, and activity detected', () => {
  const now = new Date('2026-12-03T18:00:00.000Z');
  const range7d = DATE_RANGES[1];
  const incidents: Incident[] = [
    makeIncident({ id: 'CW-1', detectedAt: '2026-12-03T12:00:00.000Z', reviewStatus: 'pending' }),
    makeIncident({ id: 'CW-2', detectedAt: '2026-12-03T14:00:00.000Z', reviewStatus: 'under_review' }),
    makeIncident({ id: 'CW-3', detectedAt: '2026-12-01T11:00:00.000Z', reviewStatus: 'resolved' }),
    makeIncident({ id: 'CW-4', detectedAt: '2026-12-02T11:00:00.000Z', reviewStatus: 'false_positive' }),
    makeIncident({ id: 'CW-5', detectedAt: '2026-11-10T11:00:00.000Z', reviewStatus: 'resolved' }),
  ];

  const kpis = computeKpis(incidents, range7d, now);
  assert.equal(kpis.incidentsToday, 2);
  assert.equal(kpis.pendingReview, 2);
  assert.equal(kpis.resolved, 1);
  assert.equal(kpis.falseDetections, 1);
  assert.equal(kpis.activityDetected, 2);
  assert.equal(kpis.totalInRange, 4);
});

test('buildTrendSeries and buildPatternCounts split person_direct and vehicle_assisted correctly', () => {
  const now = new Date('2026-12-03T18:00:00.000Z');
  const range7d = DATE_RANGES[1];
  const incidents: Incident[] = [
    makeIncident({ id: 'CW-1', detectedAt: '2026-12-03T10:00:00.000Z', detectionPattern: 'person_direct' }),
    makeIncident({ id: 'CW-2', detectedAt: '2026-12-03T11:00:00.000Z', detectionPattern: 'vehicle_assisted' }),
    makeIncident({ id: 'CW-3', detectedAt: '2026-12-02T09:00:00.000Z', detectionPattern: 'vehicle_assisted' }),
  ];

  const trend = buildTrendSeries(incidents, range7d, now);
  assert.equal(trend.length, 7);
  const sumTotal = trend.reduce((s, d) => s + d.total, 0);
  assert.equal(sumTotal, 3);

  const patterns = buildPatternCounts(incidents, range7d, now);
  assert.deepEqual(patterns, [
    { pattern: 'person_direct', label: 'Direct Dumping', value: 1 },
    { pattern: 'vehicle_assisted', label: 'Vehicle Dumping', value: 2 },
  ]);
});

test('filterIncidents and filterAlerts filter by query, pattern, reviewStatus, and review section', () => {
  const incidents: Incident[] = [
    makeIncident({ id: 'CW-101', detectionPattern: 'person_direct', reviewStatus: 'pending', datasetVideoName: 'vid0473.mp4' }),
    makeIncident({ id: 'CW-102', detectionPattern: 'vehicle_assisted', reviewStatus: 'resolved', datasetVideoName: 'truck_dump.mp4' }),
    makeIncident({ id: 'CW-103', detectionPattern: 'person_direct', reviewStatus: 'under_review', datasetVideoName: 'bag_drop.mp4' }),
    makeIncident({ id: 'CW-104', detectionPattern: 'person_direct', reviewStatus: 'false_positive', datasetVideoName: 'walk.mp4' }),
  ];
  const alerts: AlertItemRecord[] = [
    {
      id: 'EVT-1',
      incidentId: 'CW-101',
      message: 'Direct dumping detected',
      createdAt: '2026-12-03T10:00:00.000Z',
      detectionPattern: 'person_direct',
      warningStatus: 'played',
      read: false,
      datasetVideoName: 'vid0473.mp4',
    },
    {
      id: 'EVT-2',
      incidentId: 'CW-102',
      message: 'Vehicle dumping detected',
      createdAt: '2026-12-03T11:00:00.000Z',
      detectionPattern: 'vehicle_assisted',
      warningStatus: 'played',
      read: true,
      datasetVideoName: 'truck_dump.mp4',
    },
    {
      id: 'EVT-4',
      incidentId: 'CW-104',
      message: 'False detection',
      createdAt: '2026-12-03T12:00:00.000Z',
      detectionPattern: 'person_direct',
      warningStatus: 'ready',
      read: true,
      datasetVideoName: 'walk.mp4',
    },
  ];

  assert.equal(filterIncidents(incidents, { search: 'truck' }).length, 1);
  assert.equal(filterIncidents(incidents, { pattern: 'person_direct', reviewStatus: 'pending' }).length, 1);
  assert.equal(filterIncidents(incidents, { section: 'pending' }).length, 2);
  assert.equal(filterIncidents(incidents, { section: 'activity_detected' }).length, 2);
  assert.equal(filterIncidents(incidents, { section: 'resolved' }).length, 1);
  assert.equal(filterIncidents(incidents, { section: 'false_positive' }).length, 1);
  assert.equal(filterAlerts(alerts, incidents, { reviewStatus: 'resolved' }).length, 1);
  assert.equal(filterAlerts(alerts, incidents, { section: 'false_positive' }).length, 1);
  assert.equal(filterAlerts(alerts, incidents, { search: 'vid0473' }).length, 1);

  assert.deepEqual(computeReviewSectionCounts(incidents), {
    all: 4,
    pending: 2,
    activity_detected: 2,
    resolved: 1,
    false_positive: 1,
  });
});

test('matchesReviewSection and filterDatasetVideosBySection route videos cleanly into sections', () => {
  const baseVideo: DatasetVideo = {
    id: 'v1',
    name: 'clip.mp4',
    mimeType: 'video/mp4',
    size: 1000,
    duration: 8,
    thumbnailUrl: '',
    category: 'vehicle_assisted',
    eventTimestamp: 6,
    locationId: 'LOC-01',
    locationName: 'Gate',
    isDefaultAsset: false,
    createdAt: '2026-12-03T10:00:00.000Z',
    objectUrl: 'blob:v1',
  };
  const videos: DatasetVideo[] = [
    { ...baseVideo, id: 'v1', reviewStatus: 'pending' },
    { ...baseVideo, id: 'v2', reviewStatus: 'under_review', detectionVerdict: 'activity_detected' },
    { ...baseVideo, id: 'v3', reviewStatus: 'resolved', detectionVerdict: 'activity_detected' },
    { ...baseVideo, id: 'v4', reviewStatus: 'false_positive', detectionVerdict: 'false_detection' },
  ];

  assert.equal(matchesReviewSection('false_positive', 'false_positive'), true);
  assert.equal(matchesReviewSection('false_positive', 'pending'), false);
  assert.equal(filterDatasetVideosBySection(videos, 'pending').map((v) => v.id).join(','), 'v1,v2');
  assert.equal(filterDatasetVideosBySection(videos, 'activity_detected').map((v) => v.id).join(','), 'v2,v3');
  assert.equal(filterDatasetVideosBySection(videos, 'resolved').map((v) => v.id).join(','), 'v3');
  assert.equal(filterDatasetVideosBySection(videos, 'false_positive').map((v) => v.id).join(','), 'v4');
});

test('evaluateTriggerTimestamp respects monitoringActive, normal_activity, threshold, and single trigger', () => {
  assert.equal(
    evaluateTriggerTimestamp({ monitoringActive: true, category: 'person_direct', currentTime: 5.1, eventTimestamp: 5.0, alreadyTriggered: false }),
    true,
  );
  assert.equal(
    evaluateTriggerTimestamp({ monitoringActive: false, category: 'person_direct', currentTime: 5.5, eventTimestamp: 5.0, alreadyTriggered: false }),
    false,
  );
  assert.equal(
    evaluateTriggerTimestamp({ monitoringActive: true, category: 'normal_activity', currentTime: 8.0, eventTimestamp: 5.0, alreadyTriggered: false }),
    false,
  );
  assert.equal(
    evaluateTriggerTimestamp({ monitoringActive: true, category: 'vehicle_assisted', currentTime: 5.5, eventTimestamp: 5.0, alreadyTriggered: true }),
    false,
  );
});

test('formatters format video durations, labels, and CSV rows properly', () => {
  assert.equal(formatVideoTime(65.4), '01:05');
  assert.equal(formatVideoTime(-1), '00:00');
  assert.equal(patternLabel('vehicle_assisted'), 'Vehicle-Assisted Dumping');
  const csv = buildCsvString([{ id: 'CW-1', note: 'Quoted "text"' }]);
  assert.equal(csv, 'id,note\r\n"CW-1","Quoted ""text"""');
});

test('buildRealisticDemoPatch populates camera, waste estimate, and 6s timestamp for vid0473', () => {
  const patch = buildRealisticDemoPatch({
    name: 'vid0473_annotated.mp4',
    category: 'vehicle_assisted',
    duration: 8.64,
    locationId: 'LOC-01',
    eventTimestamp: 6,
  });
  assert.equal(patch.category, 'vehicle_assisted');
  assert.equal(patch.eventTimestamp, 6);
  assert.equal(patch.cameraId, 'CAM-BL-04');
  assert.ok(patch.wasteEstimate && patch.wasteEstimate.length > 5);
  assert.ok(patch.confidenceScore && patch.confidenceScore > 90);
});

test('timestamps format strictly in IST (Asia/Kolkata, UTC+05:30)', () => {
  const iso = '2026-12-03T18:30:00.000Z';
  const dt = formatDateTime(iso);
  const t = formatTimeOnly(iso);
  assert.ok(dt.endsWith('IST'), `Expected IST suffix, got: ${dt}`);
  assert.ok(dt.includes('04 Dec 2026'), `Expected next IST date at 18:30 UTC, got: ${dt}`);
  assert.ok(dt.includes('00:00'), `Expected 00:00 IST, got: ${dt}`);
  assert.equal(t, '00:00:00 IST');
});

test('markAlertsReadForIncident marks matching unread alerts as read with readByAdminId and reduces unread count', () => {
  const alerts: AlertItemRecord[] = [
    {
      id: 'EVT-1',
      incidentId: 'CW-1',
      message: 'Alert 1',
      createdAt: '2026-12-03T10:00:00.000Z',
      detectionPattern: 'vehicle_assisted',
      warningStatus: 'played',
      read: false,
    },
    {
      id: 'EVT-2',
      incidentId: 'CW-2',
      message: 'Alert 2',
      createdAt: '2026-12-03T11:00:00.000Z',
      detectionPattern: 'person_direct',
      warningStatus: 'played',
      read: false,
    },
  ];
  const updated = markAlertsReadForIncident(alerts, 'CW-1', 'Demo Operator', '2026-12-03T12:00:00.000Z', 'ADM-001');
  assert.equal(updated.filter((a) => !a.read).length, 1);
  assert.equal(updated[0].read, true);
  assert.equal(updated[0].readBy, 'Demo Operator');
  assert.equal(updated[0].readByAdminId, 'ADM-001');
  assert.equal(updated[1].read, false);
});

test('collectWarningLogs flattens 1 -> 0* warningLogs across incidents sorted newest first', () => {
  const incidents: Incident[] = [
    makeIncident({
      id: 'CW-1',
      locationId: 'LOC-01',
      warningLogs: [
        {
          warningId: 'WL-1A',
          incidentId: 'CW-1',
          warningType: 'audible_warning',
          triggeredAt: '2026-12-03T08:00:00.000Z',
          executionStatus: 'failed',
          errorMessage: 'Relay timeout',
        },
        {
          warningId: 'WL-1B',
          incidentId: 'CW-1',
          warningType: 'audible_warning',
          triggeredAt: '2026-12-03T10:30:00.000Z',
          executionStatus: 'played',
        },
      ],
    }),
    makeIncident({
      id: 'CW-2',
      locationId: 'LOC-02',
      warningLogs: [
        {
          warningId: 'WL-2A',
          incidentId: 'CW-2',
          warningType: 'audible_warning',
          triggeredAt: '2026-12-03T09:00:00.000Z',
          executionStatus: 'played',
        },
      ],
    }),
  ];

  const collected = collectWarningLogs(incidents);
  assert.equal(collected.length, 3);
  assert.equal(collected[0].warningId, 'WL-1B');
  assert.equal(collected[1].warningId, 'WL-2A');
  assert.equal(collected[2].warningId, 'WL-1A');
  assert.equal(collected[2].errorMessage, 'Relay timeout');
});

test('computeLocationStats summarizes 1 -> 0* incident counts per locationId', () => {
  const locations: MonitoringLocation[] = [
    {
      locationId: 'LOC-01',
      locationName: 'Market Road Junction',
      latitude: 19.076,
      longitude: 72.8777,
      createdAt: '2026-11-01T00:00:00.000Z',
    },
    {
      locationId: 'LOC-02',
      locationName: 'East Canal Gate',
      latitude: 19.08,
      longitude: 72.88,
      createdAt: '2026-11-02T00:00:00.000Z',
    },
  ];
  const incidents: Incident[] = [
    makeIncident({ id: 'CW-1', locationId: 'LOC-01', reviewStatus: 'pending', detectedAt: '2026-12-03T09:00:00.000Z' }),
    makeIncident({ id: 'CW-2', locationId: 'LOC-01', reviewStatus: 'resolved', detectedAt: '2026-12-03T11:00:00.000Z' }),
  ];

  const stats = computeLocationStats(locations, incidents);
  assert.equal(stats.length, 2);
  assert.equal(stats[0].totalIncidents, 2);
  assert.equal(stats[0].pendingCount, 1);
  assert.equal(stats[0].resolvedCount, 1);
  assert.equal(stats[0].lastDetectedAt, '2026-12-03T11:00:00.000Z');
  assert.equal(stats[1].totalIncidents, 0);
  assert.equal(stats[1].lastDetectedAt, undefined);
});

test('footageDownload helpers build clean frame and full-video filenames', () => {
  assert.equal(sanitizeFilenamePart('vid0473 annotated (v2).mp4'), 'vid0473_annotated_v2');
  assert.equal(buildFrameFilename('vid0473_annotated.mp4', 6.4), 'vid0473_annotated-frame-00m06s.jpg');
  assert.equal(buildFrameFilename('CW-261204-047'), 'CW-261204-047-frame.jpg');
  assert.equal(buildVideoFilename('vid0473_annotated.mp4', 'video/mp4'), 'vid0473_annotated.mp4');
  assert.equal(buildVideoFilename('clip_capture', 'video/webm'), 'clip_capture.webm');
});

test('buildRealisticDemoPatch resolves custom availableLocations passed at runtime', () => {
  const customLocations: MonitoringLocation[] = [
    {
      locationId: 'LOC-06',
      locationName: 'North Harbor Yard',
      latitude: 19.12,
      longitude: 72.91,
      cameraId: 'CAM-NH-06',
      zoneName: 'Port Ward',
      createdAt: '2026-12-04T00:00:00.000Z',
    },
  ];
  const patch = buildRealisticDemoPatch(
    {
      name: 'harbor_dump.mp4',
      category: 'vehicle_assisted',
      duration: 12,
      locationId: 'LOC-06',
      eventTimestamp: 4,
    },
    undefined,
    customLocations,
  );
  assert.equal(patch.locationId, 'LOC-06');
  assert.equal(patch.locationName, 'North Harbor Yard');
  assert.equal(patch.cameraId, 'CAM-NH-06');
  assert.equal(patch.zoneName, 'Port Ward');
});

test('frame-stepping helpers clamp within video duration and format tenths', () => {
  assert.equal(clampFrameTime(-1.5, 8.64), 0);
  assert.equal(clampFrameTime(12.2, 8.64), 8.64);
  assert.equal(stepFrameTimestamp(6.0, FRAME_STEP_SECONDS, 8.64), 6.04);
  assert.equal(stepFrameTimestamp(0.02, -FRAME_STEP_SECONDS, 8.64), 0);
  assert.equal(formatPreciseVideoTime(6.24), '00:06.2');
  assert.equal(formatPreciseVideoTime(65.0), '01:05.0');
});

test('resolveActiveWarningIncident hides warning popup once incident is reviewed', () => {
  const pending = makeIncident({ id: 'CW-261207-101', reviewStatus: 'pending' });
  const activity = makeIncident({ id: 'CW-261207-101', reviewStatus: 'under_review' });
  const resolved = makeIncident({ id: 'CW-261207-101', reviewStatus: 'resolved' });
  const falsePos = makeIncident({ id: 'CW-261207-101', reviewStatus: 'false_positive' });

  assert.equal(resolveActiveWarningIncident('CW-261207-101', [pending])?.id, 'CW-261207-101');
  assert.equal(resolveActiveWarningIncident('CW-261207-101', [activity]), null);
  assert.equal(resolveActiveWarningIncident('CW-261207-101', [resolved]), null);
  assert.equal(resolveActiveWarningIncident('CW-261207-101', [falsePos]), null);
  assert.equal(resolveActiveWarningIncident(null, [pending]), null);
});


