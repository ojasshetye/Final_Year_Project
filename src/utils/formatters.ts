import type {
  DatasetCategory,
  DetectionPattern,
  DetectionVerdict,
  MonitoringLocation,
  ReviewSection,
  ReviewStatus,
  WarningExecutionStatus,
} from '../types';

export const PATTERNS: ReadonlyArray<{
  value: DetectionPattern;
  label: string;
  shortLabel: string;
}> = [
  { value: 'person_direct', label: 'Direct Dumping by Person', shortLabel: 'Direct Dumping' },
  { value: 'vehicle_assisted', label: 'Vehicle-Assisted Dumping', shortLabel: 'Vehicle Dumping' },
];

export const DATASET_CATEGORIES: ReadonlyArray<{
  value: DatasetCategory;
  label: string;
}> = [
  { value: 'person_direct', label: 'Person-based dumping' },
  { value: 'vehicle_assisted', label: 'Vehicle-assisted dumping' },
  { value: 'normal_activity', label: 'Normal activity' },
];

export const REVIEW_STATUSES: ReadonlyArray<{
  value: ReviewStatus;
  label: string;
  description: string;
  verdict?: DetectionVerdict;
}> = [
  {
    value: 'pending',
    label: 'Pending Review',
    description: 'Awaiting operator verification · falls in Pending',
  },
  {
    value: 'under_review',
    label: 'Activity Detected',
    description: 'Illegal dumping confirmed · falls in Activity Detected & Pending',
    verdict: 'activity_detected',
  },
  {
    value: 'resolved',
    label: 'Resolved Incident',
    description: 'Confirmed activity cleared · falls in Resolved Incident',
    verdict: 'activity_detected',
  },
  {
    value: 'false_positive',
    label: 'False Detection',
    description: 'Routine or non-dumping event · falls in False Detection',
    verdict: 'false_detection',
  },
];

export const REVIEW_SECTIONS: ReadonlyArray<{
  value: ReviewSection;
  label: string;
}> = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'activity_detected', label: 'Activity Detected' },
  { value: 'resolved', label: 'Resolved Incident' },
  { value: 'false_positive', label: 'False Detection' },
];

export function inferDetectionVerdict(
  status: ReviewStatus,
  explicit?: DetectionVerdict,
): DetectionVerdict | undefined {
  if (explicit) return explicit;
  if (status === 'under_review' || status === 'resolved') return 'activity_detected';
  if (status === 'false_positive') return 'false_detection';
  return undefined;
}

export function matchesReviewSection(
  status: ReviewStatus | undefined,
  section: ReviewSection | undefined,
  explicitVerdict?: DetectionVerdict,
): boolean {
  const effectiveStatus: ReviewStatus = status || 'pending';
  if (!section || section === 'all') return true;
  if (section === 'pending') {
    return effectiveStatus === 'pending' || effectiveStatus === 'under_review';
  }
  if (section === 'activity_detected') {
    return (
      inferDetectionVerdict(effectiveStatus, explicitVerdict) === 'activity_detected' ||
      effectiveStatus === 'under_review' ||
      effectiveStatus === 'resolved'
    );
  }
  if (section === 'resolved') {
    return effectiveStatus === 'resolved';
  }
  if (section === 'false_positive') {
    return (
      effectiveStatus === 'false_positive' ||
      inferDetectionVerdict(effectiveStatus, explicitVerdict) === 'false_detection'
    );
  }
  return true;
}

export function verdictLabel(status: ReviewStatus, explicit?: DetectionVerdict): string {
  const v = inferDetectionVerdict(status, explicit);
  if (v === 'activity_detected') return 'Activity Detected';
  if (v === 'false_detection') return 'False Detection';
  return 'Pending Operator Review';
}

export const LOCATIONS: ReadonlyArray<MonitoringLocation> = [
  {
    locationId: 'LOC-01',
    locationName: 'Via Imbriani Gate 04 · Bisceglie',
    latitude: 41.2408,
    longitude: 16.5019,
    createdAt: '2026-10-12T04:30:00.000Z',
    cameraId: 'CAM-BL-04',
    zoneName: 'Municipal Enforcement Zone B',
  },
  {
    locationId: 'LOC-02',
    locationName: 'Market Road Junction',
    latitude: 19.076,
    longitude: 72.8777,
    createdAt: '2026-10-14T05:15:00.000Z',
    cameraId: 'CAM-MR-01',
    zoneName: 'Central Market Ward 3',
  },
  {
    locationId: 'LOC-03',
    locationName: 'Sector 12 Bus Depot',
    latitude: 19.0178,
    longitude: 72.8478,
    createdAt: '2026-10-18T07:00:00.000Z',
    cameraId: 'CAM-BD-12',
    zoneName: 'Transit Corridor West',
  },
  {
    locationId: 'LOC-04',
    locationName: 'Riverside Walk',
    latitude: 19.0432,
    longitude: 72.8205,
    createdAt: '2026-10-21T06:20:00.000Z',
    cameraId: 'CAM-RW-07',
    zoneName: 'Greenbelt Perimeter North',
  },
  {
    locationId: 'LOC-05',
    locationName: 'Industrial Estate Gate 3',
    latitude: 19.1197,
    longitude: 72.9051,
    createdAt: '2026-10-25T08:45:00.000Z',
    cameraId: 'CAM-IE-03',
    zoneName: 'Industrial Freight Sector',
  },
];

export function patternLabel(val: string): string {
  return PATTERNS.find((p) => p.value === val)?.label ?? 'Unclassified Pattern';
}

export function patternShortLabel(val: string): string {
  return PATTERNS.find((p) => p.value === val)?.shortLabel ?? 'Unclassified';
}

export function categoryLabel(val: string): string {
  return DATASET_CATEGORIES.find((c) => c.value === val)?.label ?? 'Person-based dumping';
}

export function reviewStatusLabel(val: string): string {
  return REVIEW_STATUSES.find((s) => s.value === val)?.label ?? 'Pending Review';
}

export function warningStatusLabel(val: WarningExecutionStatus | string): string {
  switch (val) {
    case 'ready':
      return 'Ready';
    case 'triggering':
      return 'Triggering';
    case 'played':
      return 'Played';
    case 'failed':
      return 'Failed';
    default:
      return 'Unknown';
  }
}

export const TZ = 'Asia/Kolkata';

export function tzShort(_date?: Date): string {
  return 'IST';
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)} ${tzShort(d)}`;
}

export function formatTimeOnly(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(d)} ${tzShort(d)}`;
}

export function formatDateOnly(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function toLocalYMD(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function formatChartDay(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    day: '2-digit',
    month: 'short',
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

export function isSameLocalDay(iso: string, refDate: Date): boolean {
  return toLocalYMD(iso) === toLocalYMD(refDate.toISOString());
}

export function startOfLocalDay(d: Date): Date {
  const ymd = toLocalYMD(d.toISOString());
  if (!ymd) return new Date(d);
  return new Date(`${ymd}T00:00:00.000+05:30`);
}

export function timeAgo(iso?: string, now = new Date()): string {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const s = Math.round((now.getTime() - t) / 1000);
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const hr = Math.round(m / 60);
  if (hr < 24) return `${hr} hr ago`;
  const days = Math.round(hr / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function formatVideoTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatLocationLabel(loc?: Pick<MonitoringLocation, 'locationId' | 'locationName'>): string {
  return loc ? `${loc.locationName} · ${loc.locationId}` : 'Location not supplied';
}

export function formatCoords(loc?: MonitoringLocation): string {
  return loc ? `${loc.latitude.toFixed(4)}°, ${loc.longitude.toFixed(4)}°` : '—';
}

export function cn(...args: Array<string | false | null | undefined>): string {
  return args.filter(Boolean).join(' ');
}

export function buildCsvString(rows: Array<Record<string, unknown>>): string {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [keys.join(','), ...rows.map((r) => keys.map((k) => esc(r[k])).join(','))].join('\r\n');
}

export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>): void {
  const csv = buildCsvString(rows);
  if (!csv) return;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
