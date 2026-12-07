import type {
  AlertItemRecord,
  DatasetVideo,
  DetectionPattern,
  Incident,
  IncidentFilters,
  MonitoringLocation,
  ReviewSection,
  WarningLog,
} from '../types';
import { isSameLocalDay, matchesReviewSection, startOfLocalDay, toLocalYMD } from './formatters';

export interface DateRangeOption {
  value: 'today' | '7d' | '30d';
  label: string;
  days: number;
}

export const DATE_RANGES: ReadonlyArray<DateRangeOption> = [
  { value: 'today', label: 'Today', days: 1 },
  { value: '7d', label: 'Last 7 days', days: 7 },
  { value: '30d', label: 'Last 30 days', days: 30 },
];

const DAY_MS = 24 * 60 * 60 * 1000;

export function rangeStartDate(range: DateRangeOption, now = new Date()): Date {
  const d = startOfLocalDay(now);
  return new Date(d.getTime() - (range.days - 1) * DAY_MS);
}

export function isInRange(iso: string, range: DateRangeOption, now = new Date()): boolean {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  return t >= rangeStartDate(range, now).getTime() && t <= now.getTime();
}

export function filterIncidentsByRange(
  incidents: Incident[],
  range: DateRangeOption,
  now = new Date(),
): Incident[] {
  return incidents.filter((inc) => isInRange(inc.detectedAt, range, now));
}

export function filterIncidents(incidents: Incident[], f: IncidentFilters): Incident[] {
  const q = (f.search || '').trim().toLowerCase();
  return incidents.filter((inc) => {
    if (
      q &&
      !`${inc.id} ${inc.datasetVideoName || ''} ${inc.location?.locationName || ''} ${inc.location?.locationId || ''}`
        .toLowerCase()
        .includes(q)
    ) {
      return false;
    }
    if (f.pattern && f.pattern !== 'all' && inc.detectionPattern !== f.pattern) return false;
    if (f.reviewStatus && f.reviewStatus !== 'all' && inc.reviewStatus !== f.reviewStatus) return false;
    if (f.section && f.section !== 'all' && !matchesReviewSection(inc.reviewStatus, f.section, inc.detectionVerdict)) {
      return false;
    }
    if (f.from && new Date(inc.detectedAt).getTime() < new Date(`${f.from}T00:00:00.000+05:30`).getTime()) return false;
    if (f.to && new Date(inc.detectedAt).getTime() > new Date(`${f.to}T23:59:59.999+05:30`).getTime()) return false;
    return true;
  });
}

export function filterAlerts(
  alerts: AlertItemRecord[],
  incidents: Incident[],
  f: IncidentFilters,
): AlertItemRecord[] {
  const q = (f.search || '').trim().toLowerCase();
  return alerts.filter((al) => {
    const inc = al.incidentId ? incidents.find((x) => x.id === al.incidentId) : undefined;
    if (q && !`${al.id} ${al.incidentId || ''} ${al.datasetVideoName || ''} ${al.message}`.toLowerCase().includes(q)) {
      return false;
    }
    if (f.pattern && f.pattern !== 'all' && al.detectionPattern !== f.pattern) return false;
    if (f.reviewStatus && f.reviewStatus !== 'all' && (inc?.reviewStatus || 'pending') !== f.reviewStatus) {
      return false;
    }
    if (
      f.section &&
      f.section !== 'all' &&
      !matchesReviewSection(inc?.reviewStatus || 'pending', f.section, inc?.detectionVerdict)
    ) {
      return false;
    }
    if (f.from && new Date(al.createdAt).getTime() < new Date(`${f.from}T00:00:00.000+05:30`).getTime()) return false;
    if (f.to && new Date(al.createdAt).getTime() > new Date(`${f.to}T23:59:59.999+05:30`).getTime()) return false;
    return true;
  });
}

export function markAlertsReadForIncident(
  alerts: AlertItemRecord[],
  incidentId: string,
  readBy = 'Administrator',
  readAt = new Date().toISOString(),
  readByAdminId?: string,
): AlertItemRecord[] {
  let changed = false;
  const next = alerts.map((al) => {
    if (al.incidentId !== incidentId || al.read) return al;
    changed = true;
    return {
      ...al,
      read: true,
      readBy: al.readBy || readBy,
      readByAdminId: al.readByAdminId || readByAdminId,
      readAt: al.readAt || readAt,
    };
  });
  return changed ? next : alerts;
}

export type ReviewSectionCounts = Record<ReviewSection, number>;

export function computeReviewSectionCounts(incidents: Incident[]): ReviewSectionCounts {
  return {
    all: incidents.length,
    pending: incidents.filter((i) => matchesReviewSection(i.reviewStatus, 'pending', i.detectionVerdict)).length,
    activity_detected: incidents.filter((i) =>
      matchesReviewSection(i.reviewStatus, 'activity_detected', i.detectionVerdict),
    ).length,
    resolved: incidents.filter((i) => matchesReviewSection(i.reviewStatus, 'resolved', i.detectionVerdict)).length,
    false_positive: incidents.filter((i) =>
      matchesReviewSection(i.reviewStatus, 'false_positive', i.detectionVerdict),
    ).length,
  };
}

export function computeAlertSectionCounts(alerts: AlertItemRecord[], incidents: Incident[]): ReviewSectionCounts {
  const counts: ReviewSectionCounts = {
    all: alerts.length,
    pending: 0,
    activity_detected: 0,
    resolved: 0,
    false_positive: 0,
  };
  for (const al of alerts) {
    const inc = al.incidentId ? incidents.find((x) => x.id === al.incidentId) : undefined;
    const status = inc?.reviewStatus || 'pending';
    if (matchesReviewSection(status, 'pending', inc?.detectionVerdict)) counts.pending += 1;
    if (matchesReviewSection(status, 'activity_detected', inc?.detectionVerdict)) counts.activity_detected += 1;
    if (matchesReviewSection(status, 'resolved', inc?.detectionVerdict)) counts.resolved += 1;
    if (matchesReviewSection(status, 'false_positive', inc?.detectionVerdict)) counts.false_positive += 1;
  }
  return counts;
}

export function filterDatasetVideosBySection(videos: DatasetVideo[], section: ReviewSection): DatasetVideo[] {
  if (section === 'all') return videos;
  return videos.filter((v) => matchesReviewSection(v.reviewStatus, section, v.detectionVerdict));
}

export function computeVideoSectionCounts(videos: DatasetVideo[]): ReviewSectionCounts {
  return {
    all: videos.length,
    pending: videos.filter((v) => matchesReviewSection(v.reviewStatus, 'pending', v.detectionVerdict)).length,
    activity_detected: videos.filter((v) =>
      matchesReviewSection(v.reviewStatus, 'activity_detected', v.detectionVerdict),
    ).length,
    resolved: videos.filter((v) => matchesReviewSection(v.reviewStatus, 'resolved', v.detectionVerdict)).length,
    false_positive: videos.filter((v) => matchesReviewSection(v.reviewStatus, 'false_positive', v.detectionVerdict))
      .length,
  };
}

export interface TrendPoint {
  day: string;
  label: string;
  total: number;
  directDumping: number;
  vehicleDumping: number;
}

export function buildTrendSeries(
  incidents: Incident[],
  range: DateRangeOption,
  now = new Date(),
): TrendPoint[] {
  const arr: TrendPoint[] = [];
  let curMs = rangeStartDate(range, now).getTime();
  const endMs = now.getTime();
  while (curMs <= endMs) {
    const ymd = toLocalYMD(new Date(curMs).toISOString());
    arr.push({ day: ymd, label: ymd, total: 0, directDumping: 0, vehicleDumping: 0 });
    curMs += DAY_MS;
  }
  for (const inc of filterIncidentsByRange(incidents, range, now)) {
    const ymd = toLocalYMD(inc.detectedAt);
    const item = arr.find((d) => d.day === ymd);
    if (item) {
      item.total += 1;
      if (inc.detectionPattern === 'person_direct') item.directDumping += 1;
      if (inc.detectionPattern === 'vehicle_assisted') item.vehicleDumping += 1;
    }
  }
  return arr;
}

export interface PatternCount {
  pattern: DetectionPattern;
  label: string;
  value: number;
}

export function buildPatternCounts(
  incidents: Incident[],
  range: DateRangeOption,
  now = new Date(),
): PatternCount[] {
  const inRange = filterIncidentsByRange(incidents, range, now);
  return [
    {
      pattern: 'person_direct',
      label: 'Direct Dumping',
      value: inRange.filter((i) => i.detectionPattern === 'person_direct').length,
    },
    {
      pattern: 'vehicle_assisted',
      label: 'Vehicle Dumping',
      value: inRange.filter((i) => i.detectionPattern === 'vehicle_assisted').length,
    },
  ];
}

export interface DashboardKpis {
  incidentsToday: number;
  pendingReview: number;
  resolved: number;
  falseDetections: number;
  activityDetected: number;
  totalInRange: number;
}

export function computeKpis(
  incidents: Incident[],
  range: DateRangeOption,
  now = new Date(),
): DashboardKpis {
  const inRange = filterIncidentsByRange(incidents, range, now);
  return {
    incidentsToday: incidents.filter((i) => isSameLocalDay(i.detectedAt, now)).length,
    pendingReview: incidents.filter((i) => i.reviewStatus === 'pending' || i.reviewStatus === 'under_review').length,
    resolved: inRange.filter((i) => i.reviewStatus === 'resolved').length,
    falseDetections: inRange.filter((i) => i.reviewStatus === 'false_positive').length,
    activityDetected: inRange.filter((i) => matchesReviewSection(i.reviewStatus, 'activity_detected', i.detectionVerdict))
      .length,
    totalInRange: inRange.length,
  };
}

export function evaluateTriggerTimestamp(params: {
  monitoringActive: boolean;
  category: string;
  currentTime: number;
  eventTimestamp: number;
  alreadyTriggered: boolean;
}): boolean {
  if (!params.monitoringActive) return false;
  if (params.category === 'normal_activity') return false;
  if (params.alreadyTriggered) return false;
  return params.currentTime >= params.eventTimestamp;
}

export interface EnrichedWarningLog extends WarningLog {
  locationName: string;
  locationId: string;
  detectionPattern: DetectionPattern;
  reviewStatus: Incident['reviewStatus'];
}

export function collectWarningLogs(incidents: Incident[]): EnrichedWarningLog[] {
  const rows: EnrichedWarningLog[] = [];
  for (const inc of incidents) {
    const logs = inc.warningLogs?.length ? inc.warningLogs : inc.warningLog ? [inc.warningLog] : [];
    for (const log of logs) {
      rows.push({
        ...log,
        locationName: inc.location?.locationName || 'Unmapped location',
        locationId: inc.locationId || inc.location?.locationId || 'LOC-01',
        detectionPattern: inc.detectionPattern,
        reviewStatus: inc.reviewStatus,
      });
    }
  }
  return rows.sort((a, b) => new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime());
}

export interface LocationIncidentSummary {
  location: MonitoringLocation;
  totalIncidents: number;
  pendingCount: number;
  resolvedCount: number;
  lastDetectedAt?: string;
}

export function computeLocationStats(
  locations: ReadonlyArray<MonitoringLocation>,
  incidents: Incident[],
): LocationIncidentSummary[] {
  return locations.map((loc) => {
    const matched = incidents.filter(
      (inc) => (inc.locationId || inc.location?.locationId) === loc.locationId,
    );
    const sorted = [...matched].sort(
      (a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime(),
    );
    return {
      location: loc,
      totalIncidents: matched.length,
      pendingCount: matched.filter((i) => i.reviewStatus === 'pending' || i.reviewStatus === 'under_review').length,
      resolvedCount: matched.filter((i) => i.reviewStatus === 'resolved').length,
      lastDetectedAt: sorted[0]?.detectedAt,
    };
  });
}

export function resolveActiveWarningIncident(
  activeWarningIncidentId: string | null,
  incidents: ReadonlyArray<Incident>,
): Incident | null {
  if (!activeWarningIncidentId) return null;
  const found = incidents.find((i) => i.id === activeWarningIncidentId);
  return found && found.reviewStatus === 'pending' ? found : null;
}
