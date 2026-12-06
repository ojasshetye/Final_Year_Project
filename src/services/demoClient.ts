import type {
  AdminSession,
  AdminUser,
  AlertItemRecord,
  DetectionPattern,
  DetectionVerdict,
  EvidenceState,
  Incident,
  IncidentFilters,
  MonitoringLocation,
  NotificationPrefs,
  ReviewStatus,
  SystemStatus,
  WarningExecutionStatus,
  WarningLog,
} from '../types';
import { filterIncidents, markAlertsReadForIncident } from '../utils/analytics';
import { formatVideoTime, inferDetectionVerdict, LOCATIONS, patternLabel, toLocalYMD } from '../utils/formatters';

const CW_DEMO_INCIDENTS_KEY = 'cleanwatch.dataset.incidents';
const CW_LOCATIONS_KEY = 'cleanwatch.locations';
const SESSION_KEY = 'cleanwatch.session';
const ADMINS_KEY = 'cleanwatch.admins';

interface StoredAdminRecord extends AdminUser {
  passwordHash: string;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 0, code = 'request_failed') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }
}

export function errorMsg(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

type BusEvent =
  | { type: 'incident.updated'; incident: Incident }
  | { type: 'alert.updated'; alert: AlertItemRecord }
  | { type: 'alerts.read_all' };

class EventBus {
  private listeners = new Set<(evt: BusEvent) => void>();

  publish(evt: BusEvent): void {
    for (const fn of [...this.listeners]) {
      try {
        fn(evt);
      } catch {}
    }
  }

  subscribe(fn: (evt: BusEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

export const eventBus = new EventBus();

function loadSession(): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminSession;
    return parsed?.token && parsed?.admin ? parsed : null;
  } catch {
    return null;
  }
}

function saveSession(s: AdminSession): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
  } catch {}
}

function clearSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {}
}

function seededRng(seed: number): () => number {
  let s = seed;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = seededRng(20261202);

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)] ?? arr[0];
}

function pad2(n: number, len = 2): string {
  return String(n).padStart(len, '0');
}

function makeIncidentId(date: Date, seq: number): string {
  const ymd = toLocalYMD(date.toISOString());
  if (ymd.length === 10) {
    return `CW-${ymd.slice(2, 4)}${ymd.slice(5, 7)}${ymd.slice(8, 10)}-${pad2(seq, 3)}`;
  }
  return `CW-${pad2(date.getFullYear() % 100)}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}-${pad2(seq, 3)}`;
}

function makeWarningLog(id: string, triggeredAt: string, status: WarningExecutionStatus, suffix = ''): WarningLog {
  return {
    warningId: `WL-${id.replace('CW-', '')}${suffix}`,
    incidentId: id,
    warningType: 'audible_warning',
    triggeredAt,
    executionStatus: status,
    errorMessage: status === 'failed' ? 'Speaker controller did not acknowledge the request within 5 s.' : undefined,
  };
}

function buildBaselineIncident(opts: {
  detectedAt: Date;
  sequence: number;
  pattern: DetectionPattern;
  location: MonitoringLocation;
  warningStatus: WarningExecutionStatus;
  reviewStatus: ReviewStatus;
  evidenceState: EvidenceState;
  reviewer: string;
  reviewNote?: string;
  datasetVideoName?: string;
  videoEventTimestamp?: number;
}): Incident {
  const id = makeIncidentId(opts.detectedAt, opts.sequence);
  const iso = opts.detectedAt.toISOString();
  const reqAt = new Date(opts.detectedAt.getTime() + 900).toISOString();
  const resAt = new Date(opts.detectedAt.getTime() + 2400).toISOString();
  const alertAt = new Date(opts.detectedAt.getTime() + 1100).toISOString();
  const evAt = new Date(opts.detectedAt.getTime() + 5200).toISOString();

  const timeline: Incident['timeline'] = {
    detectedAt: iso,
    warningRequestedAt: reqAt,
    alertDeliveredAt: alertAt,
  };
  if (opts.warningStatus === 'played' || opts.warningStatus === 'failed') timeline.warningResultAt = resAt;
  if (opts.evidenceState === 'available') timeline.evidenceAvailableAt = evAt;
  const reviewed = opts.reviewStatus !== 'pending';

  const primaryLog = makeWarningLog(id, reqAt, opts.warningStatus);
  const warningLogs: WarningLog[] =
    opts.warningStatus === 'played' && opts.sequence % 5 === 0
      ? [
          makeWarningLog(id, new Date(opts.detectedAt.getTime() + 500).toISOString(), 'failed', '-R1'),
          primaryLog,
        ]
      : [primaryLog];

  const imagePath = opts.evidenceState === 'available' ? `simulated://evidence/${id}` : undefined;
  const videoPath =
    opts.datasetVideoName === 'vid0473_annotated.mp4'
      ? '/assets/aistudio/vid0473_annotated_168fac61.mp4'
      : opts.datasetVideoName
        ? `/dataset/${opts.datasetVideoName}`
        : undefined;

  return {
    id,
    detectedAt: iso,
    detectionPattern: opts.pattern,
    locationId: opts.location.locationId,
    location: opts.location,
    warningStatus: opts.warningStatus,
    warningLog: primaryLog,
    warningLogs,
    reviewStatus: opts.reviewStatus,
    detectionVerdict: inferDetectionVerdict(opts.reviewStatus),
    reviewNote: opts.reviewNote,
    reviewedBy: reviewed ? opts.reviewer : undefined,
    reviewedByAdminId: reviewed ? 'ADM-001' : undefined,
    reviewedAt: reviewed
      ? new Date(opts.detectedAt.getTime() + 60000 * (12 + Math.floor(rng() * 240))).toISOString()
      : undefined,
    evidenceState: opts.evidenceState,
    evidence:
      opts.evidenceState === 'available' && imagePath
        ? { kind: 'image', url: imagePath, simulated: true, availableAt: evAt }
        : undefined,
    imagePath,
    videoPath,
    datasetVideoName: opts.datasetVideoName,
    videoEventTimestamp: opts.videoEventTimestamp,
    detectionMetadata: {
      objectsDetected:
        opts.pattern === 'vehicle_assisted' ? ['vehicle', 'person', 'garbage_bag'] : ['person', 'garbage_bag'],
      temporalWindowSeconds: Number((2.4 + rng() * 2.6).toFixed(1)),
      framesAnalysed: 60 + Math.floor(rng() * 60),
      confidenceScore: Number((88.5 + rng() * 8.2).toFixed(1)),
      wasteEstimate:
        opts.pattern === 'vehicle_assisted'
          ? 'Multiple refuse sacks / commercial bags (~28 kg)'
          : 'Uncontained domestic waste bag (~14 kg)',
      subjectDescription:
        opts.pattern === 'vehicle_assisted'
          ? 'Vehicle stopped at kerbside; individual unloaded refuse from rear compartment'
          : 'Pedestrian approached No Dumping perimeter and placed refuse bag on sidewalk',
      demoNotes: `CVAT pattern match captured on ${opts.location.cameraId || opts.location.locationId} (${opts.location.zoneName || opts.location.locationName}).`,
    },
    timeline,
    simulated: true,
  };
}

function generateBaselineIncidents(reviewer: string, now = new Date()): Incident[] {
  const out: Incident[] = [];
  let seq = 1;
  for (let i = 29; i >= 0; i -= 1) {
    const day = new Date(now);
    day.setDate(day.getDate() - i);
    const count = i === 0 ? 2 : i < 7 || rng() > 0.62 ? 2 : 1;
    for (let j = 0; j < count; j += 1) {
      const dt = new Date(day);
      dt.setHours(7 + Math.floor(rng() * 15), Math.floor(rng() * 60), Math.floor(rng() * 60), 0);
      if (dt.getTime() > now.getTime()) continue;
      const pattern: DetectionPattern = rng() > 0.42 ? 'vehicle_assisted' : 'person_direct';
      const warningStatus: WarningExecutionStatus = rng() > 0.16 ? 'played' : 'failed';
      const evR = rng();
      const evidenceState: EvidenceState = evR > 0.14 ? 'available' : evR > 0.05 ? 'pending' : 'unavailable';
      let reviewStatus: ReviewStatus =
        i <= 2
          ? pick(['pending', 'under_review', 'pending'])
          : pick(['resolved', 'resolved', 'false_positive', 'under_review', 'pending', 'resolved']);
      if (i >= 6 && reviewStatus === 'pending' && rng() > 0.35) reviewStatus = 'resolved';
      out.push(
        buildBaselineIncident({
          detectedAt: dt,
          sequence: seq,
          pattern,
          location: pick(LOCATIONS),
          warningStatus,
          reviewStatus,
          evidenceState,
          reviewer,
          reviewNote:
            reviewStatus === 'resolved'
              ? 'Field team cleared the material and logged the location.'
              : reviewStatus === 'false_positive'
                ? 'Reviewed footage — routine waste collection activity.'
                : undefined,
        }),
      );
      seq += 1;
    }
  }

  // Ensure a recent IST-today unread detection linked to the annotated dataset clip appears at the top
  const recentDt = new Date(now.getTime() - 35 * 60 * 1000);
  out.push(
    buildBaselineIncident({
      detectedAt: recentDt,
      sequence: seq,
      pattern: 'vehicle_assisted',
      location: LOCATIONS[0],
      warningStatus: 'played',
      reviewStatus: 'pending',
      evidenceState: 'available',
      reviewer,
      datasetVideoName: 'vid0473_annotated.mp4',
      videoEventTimestamp: 6,
    }),
  );

  return out.sort((a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime());
}

function generateBaselineAlerts(incidents: Incident[], reader: string, now = new Date()): AlertItemRecord[] {
  return incidents
    .map((inc, idx) => {
      const createdAt = inc.timeline.alertDeliveredAt || inc.detectedAt;
      const read = idx === 0 ? false : !(now.getTime() - new Date(createdAt).getTime() < 3600000 * 12) && idx % 3 !== 0;
      const locName = inc.location?.locationName || 'unmapped location';
      const videoUrl =
        inc.datasetVideoName === 'vid0473_annotated.mp4'
          ? '/assets/aistudio/vid0473_annotated_168fac61.mp4'
          : undefined;
      return {
        id: `EVT-${inc.id.replace('CW-', '')}-${pad2(idx + 1, 2)}`,
        incidentId: inc.id,
        message: `Suspected ${
          inc.detectionPattern === 'vehicle_assisted' ? 'vehicle-assisted dumping' : 'direct dumping'
        } detected at ${locName}.`,
        createdAt,
        generatedAt: createdAt,
        detectionPattern: inc.detectionPattern,
        warningStatus: inc.warningStatus,
        read,
        readBy: read ? reader : undefined,
        readByAdminId: read ? 'ADM-001' : undefined,
        readAt: read ? new Date(new Date(createdAt).getTime() + 60000 * 18).toISOString() : undefined,
        evidenceUrl: inc.evidence?.url,
        datasetVideoId: inc.datasetVideoId,
        datasetVideoName: inc.datasetVideoName,
        videoUrl,
        videoEventTimestamp: inc.videoEventTimestamp,
        simulated: true,
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

const delay = (ms = 160) => new Promise((r) => setTimeout(r, ms));

async function hashPassword(email: string, pwd: string): Promise<string> {
  const text = `${email.trim().toLowerCase()}:${pwd}`;
  try {
    if (globalThis.crypto?.subtle) {
      const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {}
  let hsh = 0;
  for (let i = 0; i < text.length; i += 1) hsh = (hsh * 31 + text.charCodeAt(i)) | 0;
  return `fallback-${Math.abs(hsh).toString(16)}`;
}

function loadAdmins(): StoredAdminRecord[] {
  try {
    const raw = localStorage.getItem(ADMINS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveAdmins(list: StoredAdminRecord[]): void {
  try {
    localStorage.setItem(ADMINS_KEY, JSON.stringify(list));
  } catch {}
}

function loadCustomLocations(): MonitoringLocation[] {
  try {
    const raw = localStorage.getItem(CW_LOCATIONS_KEY);
    if (!raw) return [...LOCATIONS];
    const parsed = JSON.parse(raw) as MonitoringLocation[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...LOCATIONS];
  } catch {
    return [...LOCATIONS];
  }
}

function saveLocations(list: MonitoringLocation[]): void {
  try {
    localStorage.setItem(CW_LOCATIONS_KEY, JSON.stringify(list));
  } catch {}
}

function makeInitials(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => (w[0] || '').toUpperCase())
      .join('') || 'AD'
  );
}

class DemoClient {
  incidents: Incident[];
  alerts: AlertItemRecord[];
  system: SystemStatus;
  session: AdminSession | null;

  constructor() {
    const now = new Date();
    this.incidents = generateBaselineIncidents('Demo Operator', now);
    this.alerts = generateBaselineAlerts(this.incidents, 'Demo Operator', now);
    this.loadPersistedDemoIncidents();
    this.system = {
      connection: 'offline',
      stream: {
        status: 'offline',
        sourceLabel: 'Annotated Dataset (Demo Mode — No Live CCTV)',
        endpoint: 'Not connected (Annotated Dataset Replay)',
        lastUpdateAt: now.toISOString(),
        simulated: true,
      },
      detection: {
        status: 'active',
        modelAvailable: true,
        modelName: 'Annotation Replay – Simulation (CVAT Dataset Mode)',
        supportedPatterns: ['person_direct', 'vehicle_assisted'],
      },
      warningInProgress: false,
      demoMode: true,
      updatedAt: now.toISOString(),
    };
    this.session = loadSession();
  }

  private loadPersistedDemoIncidents(): void {
    try {
      const raw = localStorage.getItem(CW_DEMO_INCIDENTS_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Incident[];
      if (!Array.isArray(saved) || !saved.length) return;
      const existing = new Set(this.incidents.map((x) => x.id));
      const extra = saved
        .filter((x) => x && x.id && !existing.has(x.id))
        .map((x) => ({
          ...x,
          locationId: x.locationId || x.location?.locationId || 'LOC-01',
          warningLogs: x.warningLogs?.length ? x.warningLogs : x.warningLog ? [x.warningLog] : [],
        }));
      if (!extra.length) return;
      this.incidents = [...extra, ...this.incidents].sort(
        (a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime(),
      );
      const extraAlerts: AlertItemRecord[] = extra.map((r, idx) => ({
        id: `EVT-${r.id.replace('CW-', '')}-D${idx + 1}`,
        incidentId: r.id,
        message: `Illegal dumping detected (${patternLabel(r.detectionPattern)}) in ${
          r.datasetVideoName || 'dataset video'
        } at ${formatVideoTime(r.videoEventTimestamp || 0)} — Warning System Triggered.`,
        createdAt: r.detectedAt,
        generatedAt: r.detectedAt,
        detectionPattern: r.detectionPattern,
        warningStatus: r.warningStatus,
        read: true,
        readBy: r.reviewedBy || 'Demo Operator',
        readByAdminId: r.reviewedByAdminId || 'ADM-001',
        evidenceUrl: r.evidence?.url,
        datasetVideoId: r.datasetVideoId,
        datasetVideoName: r.datasetVideoName,
        videoUrl:
          r.videoPath ||
          (r.datasetVideoName === 'vid0473_annotated.mp4'
            ? '/assets/aistudio/vid0473_annotated_168fac61.mp4'
            : undefined),
        videoEventTimestamp: r.videoEventTimestamp,
        simulated: true,
        demoGenerated: true,
      }));
      this.alerts = [...extraAlerts, ...this.alerts].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } catch {}
  }

  private savePersistedDemoIncidents(): void {
    try {
      const demoOnly = this.incidents.filter((x) => x.demoGenerated).slice(0, 20);
      localStorage.setItem(CW_DEMO_INCIDENTS_KEY, JSON.stringify(demoOnly));
    } catch {
      try {
        const slim = this.incidents.filter((x) => x.demoGenerated).slice(0, 6);
        localStorage.setItem(CW_DEMO_INCIDENTS_KEY, JSON.stringify(slim));
      } catch {}
    }
  }

  addDatasetIncident(incident: Incident, alert: AlertItemRecord): void {
    this.incidents = [incident, ...this.incidents.filter((x) => x.id !== incident.id)];
    this.alerts = [alert, ...this.alerts.filter((x) => x.id !== alert.id)];
    this.savePersistedDemoIncidents();
  }

  removeDatasetIncidents(idList: string[]): void {
    const set = new Set(idList);
    this.incidents = this.incidents.filter((x) => !set.has(x.id));
    this.alerts = this.alerts.filter((x) => !x.incidentId || !set.has(x.incidentId));
    this.savePersistedDemoIncidents();
  }

  async ensureDefaultDemoAdmin(): Promise<void> {
    const admins = loadAdmins();
    if (admins.length > 0) return;
    const defaultAdmin: StoredAdminRecord = {
      adminId: 'ADM-001',
      name: 'Demo Operator',
      email: 'operator@municipality.gov.in',
      role: 'Municipal Monitoring Administrator',
      initials: 'DO',
      isActive: true,
      createdAt: new Date().toISOString(),
      passwordHash: await hashPassword('operator@municipality.gov.in', 'CleanWatch2026!'),
    };
    saveAdmins([defaultAdmin]);
  }

  async login(email: string, password: string): Promise<AdminSession> {
    await delay(260);
    await this.ensureDefaultDemoAdmin();
    const norm = email.trim().toLowerCase();
    const admins = loadAdmins();
    const found = admins.find((a) => a.email.toLowerCase() === norm);
    if (!found || (await hashPassword(found.email, password)) !== found.passwordHash) {
      throw new ApiError('Invalid administrator credentials. Please try again.', 401, 'invalid_credentials');
    }
    if (!found.isActive) {
      throw new ApiError('This administrator account is deactivated. Contact the system owner.', 403, 'inactive_account');
    }
    const { passwordHash: _, ...admin } = found;
    return this.startSession(admin);
  }

  async register(payload: { name: string; email: string; password: string }): Promise<AdminUser> {
    await delay(280);
    const email = payload.email.trim().toLowerCase();
    const name = payload.name.trim();
    if (!name) throw new ApiError('Full name is required.', 422, 'invalid_name');
    if (!email) throw new ApiError('Email is required.', 422, 'invalid_email');
    if (payload.password.length < 8) throw new ApiError('Password must be at least 8 characters.', 422, 'weak_password');
    const admins = loadAdmins();
    if (admins.some((a) => a.email.toLowerCase() === email)) {
      throw new ApiError('An administrator account with this email already exists.', 409, 'email_taken');
    }
    const adminRecord: StoredAdminRecord = {
      adminId: `ADM-${String(admins.length + 1).padStart(3, '0')}`,
      name,
      email,
      role: 'Municipal Monitoring Administrator',
      initials: makeInitials(name),
      isActive: true,
      createdAt: new Date().toISOString(),
      passwordHash: await hashPassword(email, payload.password),
    };
    saveAdmins([...admins, adminRecord]);
    const { passwordHash: _, ...admin } = adminRecord;
    return admin;
  }

  async logout(): Promise<void> {
    await delay(80);
    this.session = null;
    clearSession();
  }

  restoreSession(): AdminSession | null {
    this.session = this.session || loadSession();
    return this.session;
  }

  startSession(admin: AdminUser): AdminSession {
    const s: AdminSession = {
      token: `demo.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 10)}`,
      admin,
    };
    this.session = s;
    saveSession(s);
    return s;
  }

  get reviewerName(): string {
    return this.session?.admin.name || 'Administrator';
  }

  get reviewerId(): string {
    return this.session?.admin.adminId || 'ADM-001';
  }

  async listLocations(): Promise<MonitoringLocation[]> {
    return loadCustomLocations();
  }

  async addLocation(input: {
    locationName: string;
    latitude: number;
    longitude: number;
    cameraId?: string;
    zoneName?: string;
  }): Promise<MonitoringLocation> {
    await delay(100);
    const list = loadCustomLocations();
    const nextNum = list.length + 1;
    const loc: MonitoringLocation = {
      locationId: `LOC-${String(nextNum).padStart(2, '0')}`,
      locationName: input.locationName.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      createdAt: new Date().toISOString(),
      cameraId: input.cameraId?.trim() || `CAM-CW-${String(nextNum).padStart(2, '0')}`,
      zoneName: input.zoneName?.trim() || 'Municipal Monitoring Zone',
    };
    saveLocations([...list, loc]);
    return loc;
  }

  async listAdmins(): Promise<AdminUser[]> {
    await this.ensureDefaultDemoAdmin();
    return loadAdmins().map(({ passwordHash: _, ...admin }) => admin);
  }

  async bootstrap(): Promise<{
    incidents: Incident[];
    alerts: AlertItemRecord[];
    locations: MonitoringLocation[];
    admins: AdminUser[];
    system: SystemStatus;
  }> {
    await delay(140);
    await this.ensureDefaultDemoAdmin();
    return {
      incidents: [...this.incidents],
      alerts: [...this.alerts],
      locations: loadCustomLocations(),
      admins: loadAdmins().map(({ passwordHash: _, ...admin }) => admin),
      system: { ...this.system },
    };
  }

  async listIncidents(params: IncidentFilters) {
    await delay(100);
    const sorted = filterIncidents(this.incidents, params).sort(
      (a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime(),
    );
    const page = params.page || 1;
    const pageSize = params.pageSize || 10;
    const start = (page - 1) * pageSize;
    return { items: sorted.slice(start, start + pageSize), total: sorted.length, page, pageSize };
  }

  async updateIncident(
    id: string,
    patch: {
      reviewStatus?: ReviewStatus;
      detectionVerdict?: DetectionVerdict;
      reviewNote?: string;
      reviewedBy?: string;
      reviewedByAdminId?: string;
    },
  ): Promise<Incident> {
    await delay(140);
    const idx = this.incidents.findIndex((i) => i.id === id);
    if (idx < 0) throw new ApiError(`Incident ${id} was not found.`, 404, 'not_found');
    const cur = this.incidents[idx];
    const reviewStatus = patch.reviewStatus || cur.reviewStatus;
    const reviewed = reviewStatus !== 'pending';
    const nextAdminId = reviewed ? patch.reviewedByAdminId || this.reviewerId : undefined;
    const next: Incident = {
      ...cur,
      reviewStatus,
      detectionVerdict:
        reviewStatus === 'pending' ? undefined : inferDetectionVerdict(reviewStatus, patch.detectionVerdict),
      reviewNote: patch.reviewNote !== undefined ? patch.reviewNote : cur.reviewNote,
      reviewedBy: reviewed ? patch.reviewedBy || this.reviewerName : undefined,
      reviewedByAdminId: nextAdminId,
      reviewedAt: reviewed ? new Date().toISOString() : undefined,
    };
    this.incidents[idx] = next;
    if (next.demoGenerated) this.savePersistedDemoIncidents();
    if (reviewed) {
      const prevAlerts = this.alerts;
      const updatedAlerts = markAlertsReadForIncident(prevAlerts, id, next.reviewedBy, next.reviewedAt, nextAdminId);
      if (updatedAlerts !== prevAlerts) {
        this.alerts = updatedAlerts;
        for (let i = 0; i < updatedAlerts.length; i += 1) {
          if (updatedAlerts[i] !== prevAlerts[i]) {
            eventBus.publish({ type: 'alert.updated', alert: { ...updatedAlerts[i] } });
          }
        }
      }
    }
    eventBus.publish({ type: 'incident.updated', incident: next });
    return { ...next };
  }

  async appendWarningLog(
    incidentId: string,
    payload?: { warningType?: string; executionStatus?: WarningExecutionStatus; errorMessage?: string },
  ): Promise<Incident> {
    await delay(100);
    const idx = this.incidents.findIndex((i) => i.id === incidentId);
    if (idx < 0) throw new ApiError(`Incident ${incidentId} was not found.`, 404, 'not_found');
    const cur = this.incidents[idx];
    const nowIso = new Date().toISOString();
    const seq = (cur.warningLogs?.length || 0) + 1;
    const nextLog: WarningLog = {
      warningId: `WL-${cur.id.replace('CW-', '')}-${seq}`,
      incidentId: cur.id,
      warningType: payload?.warningType || 'audible_warning (laptop_speakers)',
      triggeredAt: nowIso,
      executionStatus: payload?.executionStatus || 'played',
      errorMessage: payload?.errorMessage,
    };
    const next: Incident = {
      ...cur,
      warningStatus: nextLog.executionStatus,
      warningLog: nextLog,
      warningLogs: [...(cur.warningLogs || [cur.warningLog]), nextLog],
      timeline: {
        ...cur.timeline,
        warningRequestedAt: cur.timeline.warningRequestedAt || nowIso,
        warningResultAt: nowIso,
      },
    };
    this.incidents[idx] = next;
    if (next.demoGenerated) this.savePersistedDemoIncidents();
    eventBus.publish({ type: 'incident.updated', incident: next });
    return { ...next };
  }

  async updateAlert(id: string, patch: { read: boolean }): Promise<AlertItemRecord> {
    await delay(80);
    const idx = this.alerts.findIndex((a) => a.id === id);
    if (idx < 0) throw new ApiError(`Alert ${id} was not found.`, 404, 'not_found');
    const next: AlertItemRecord = {
      ...this.alerts[idx],
      read: patch.read,
      readBy: patch.read ? this.reviewerName : undefined,
      readByAdminId: patch.read ? this.reviewerId : undefined,
      readAt: patch.read ? new Date().toISOString() : undefined,
    };
    this.alerts[idx] = next;
    eventBus.publish({ type: 'alert.updated', alert: next });
    return { ...next };
  }

  async markAllAlertsRead(): Promise<void> {
    await delay(100);
    const now = new Date().toISOString();
    this.alerts = this.alerts.map((a) => ({
      ...a,
      read: true,
      readBy: a.readBy || this.reviewerName,
      readByAdminId: a.readByAdminId || this.reviewerId,
      readAt: a.readAt || now,
    }));
    eventBus.publish({ type: 'alerts.read_all' });
  }

  async saveNotificationPrefs(prefs: NotificationPrefs): Promise<NotificationPrefs> {
    await delay(120);
    return { ...prefs };
  }
}

export const api = new DemoClient();
