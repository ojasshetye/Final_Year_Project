export type DetectionPattern = 'person_direct' | 'vehicle_assisted';
export type DatasetCategory = DetectionPattern | 'normal_activity';
export type ReviewStatus = 'pending' | 'under_review' | 'resolved' | 'false_positive';
export type DetectionVerdict = 'activity_detected' | 'false_detection';
export type ReviewSection = 'all' | 'pending' | 'activity_detected' | 'resolved' | 'false_positive';
export type WarningExecutionStatus = 'ready' | 'triggering' | 'played' | 'failed' | 'unknown';
export type EvidenceState = 'available' | 'pending' | 'unavailable';
export type PlaybackStatus = 'stopped' | 'playing' | 'paused';
export type WarningSystemStatus = 'standby' | 'triggered';
export type AlertSystemStatus = 'ready' | 'alert_generated';

export interface MonitoringLocation {
  locationId: string;
  locationName: string;
  latitude: number;
  longitude: number;
  createdAt: string;
  cameraId?: string;
  zoneName?: string;
}

export interface WarningLog {
  warningId: string;
  incidentId: string;
  warningType: string;
  triggeredAt: string;
  executionStatus: WarningExecutionStatus;
  errorMessage?: string;
}

export interface IncidentEvidence {
  kind: 'image';
  url: string;
  simulated?: boolean;
  datasetCaptured?: boolean;
  availableAt: string;
}

export interface DetectionMetadata {
  objectsDetected: string[];
  temporalWindowSeconds: number;
  framesAnalysed: number;
  confidenceScore?: number;
  wasteEstimate?: string;
  subjectDescription?: string;
  demoNotes?: string;
}

export interface IncidentTimeline {
  detectedAt: string;
  warningRequestedAt?: string;
  warningResultAt?: string;
  alertDeliveredAt?: string;
  evidenceAvailableAt?: string;
}

export interface Incident {
  id: string;
  detectedAt: string;
  detectionPattern: DetectionPattern;
  locationId: string;
  location: MonitoringLocation;
  warningStatus: WarningExecutionStatus;
  warningLog: WarningLog;
  warningLogs: WarningLog[];
  reviewStatus: ReviewStatus;
  detectionVerdict?: DetectionVerdict;
  reviewNote?: string;
  reviewedBy?: string;
  reviewedByAdminId?: string;
  reviewedAt?: string;
  evidenceState: EvidenceState;
  evidence?: IncidentEvidence;
  imagePath?: string;
  videoPath?: string;
  datasetVideoName?: string;
  datasetVideoId?: string;
  videoEventTimestamp?: number;
  detectionMetadata: DetectionMetadata;
  timeline: IncidentTimeline;
  simulated?: boolean;
  demoGenerated?: boolean;
}

export interface AlertItemRecord {
  id: string;
  incidentId?: string;
  message: string;
  createdAt: string;
  generatedAt?: string;
  detectionPattern: DetectionPattern;
  warningStatus: WarningExecutionStatus;
  read: boolean;
  readBy?: string;
  readByAdminId?: string;
  readAt?: string;
  evidenceUrl?: string;
  datasetVideoId?: string;
  datasetVideoName?: string;
  videoUrl?: string;
  videoEventTimestamp?: number;
  simulated?: boolean;
  demoGenerated?: boolean;
}

export interface AdminUser {
  adminId: string;
  name: string;
  email: string;
  role: string;
  initials: string;
  isActive: boolean;
  createdAt: string;
}

export interface AdminSession {
  token: string;
  admin: AdminUser;
}

export interface NotificationPrefs {
  dashboardNotifications: boolean;
  browserNotifications: boolean;
  notificationSound: boolean;
}

export interface DatasetVideo {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  duration: number;
  thumbnailUrl: string;
  category: DatasetCategory;
  eventTimestamp: number;
  locationId: string;
  locationName: string;
  cameraId?: string;
  zoneName?: string;
  confidenceScore?: number;
  wasteEstimate?: string;
  subjectDescription?: string;
  demoNotes?: string;
  reviewStatus?: ReviewStatus;
  detectionVerdict?: DetectionVerdict;
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  linkedIncidentId?: string;
  isDefaultAsset: boolean;
  createdAt: string;
  objectUrl: string;
}

export interface SystemStatus {
  connection: 'online' | 'offline';
  stream: {
    status: string;
    sourceLabel: string;
    endpoint: string;
    lastUpdateAt: string;
    simulated?: boolean;
  };
  detection: {
    status: string;
    modelAvailable: boolean;
    modelName: string;
    supportedPatterns: DetectionPattern[];
  };
  warningInProgress: boolean;
  demoMode: boolean;
  updatedAt: string;
}

export interface IncidentFilters {
  search?: string;
  pattern?: string;
  reviewStatus?: string;
  section?: ReviewSection;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}
