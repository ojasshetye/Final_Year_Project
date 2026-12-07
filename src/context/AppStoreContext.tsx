import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from 'react';
import type {
  AdminSession,
  AdminUser,
  AlertItemRecord,
  AlertSystemStatus,
  DatasetCategory,
  DatasetVideo,
  DetectionVerdict,
  Incident,
  MonitoringLocation,
  NotificationPrefs,
  PlaybackStatus,
  ReviewStatus,
  SystemStatus,
  WarningExecutionStatus,
  WarningLog,
  WarningSystemStatus,
} from '../types';
import { api, errorMsg } from '../services/demoClient';
import { markAlertsReadForIncident } from '../utils/analytics';
import { cwAudio } from '../utils/audio';
import { buildRealisticDemoPatch } from '../utils/demoPresets';
import { categoryLabel, formatVideoTime, inferDetectionVerdict, LOCATIONS, patternLabel, toLocalYMD } from '../utils/formatters';
import {
  captureVideoFrame,
  extractVideoMetadataAndThumb,
  idbDeleteVideo,
  idbGetAllVideos,
  idbPutVideo,
  loadDefaultMeta,
  probeOrBuildDefaultAsset,
  saveDefaultMeta,
  type StoredVideoRecord,
} from '../utils/videoStorage';
import { useToast } from './ToastContext';

const PREFS_KEY = 'cleanwatch.prefs';
const DEFAULT_PREFS: NotificationPrefs = {
  dashboardNotifications: true,
  browserNotifications: false,
  notificationSound: false,
};

function loadPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

function sortIncidentsDesc(list: Incident[]): Incident[] {
  return [...list].sort((a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime());
}

function sortAlertsDesc(list: AlertItemRecord[]): AlertItemRecord[] {
  return [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

interface AppState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error?: string;
  session: AdminSession | null;
  incidents: Incident[];
  alerts: AlertItemRecord[];
  locations: MonitoringLocation[];
  admins: AdminUser[];
  system: SystemStatus | null;
  prefs: NotificationPrefs;
  datasetReady: boolean;
  datasetVideos: DatasetVideo[];
  activeVideoId: string | null;
  monitoringActive: boolean;
  playbackStatus: PlaybackStatus;
  warningSystemStatus: WarningSystemStatus;
  alertSystemStatus: AlertSystemStatus;
  triggeredVideoIds: string[];
  demoSessionIncidentIds: string[];
  activeWarningIncidentId: string | null;
  loopPlayback: boolean;
  playbackSpeed: number;
  volume: number;
  muted: boolean;
  demoResetNonce: number;
  lastAnnouncement: string;
}

type AppAction =
  | { type: 'BOOTSTRAP_START' }
  | {
      type: 'BOOTSTRAP_SUCCESS';
      payload: {
        incidents: Incident[];
        alerts: AlertItemRecord[];
        locations: MonitoringLocation[];
        admins: AdminUser[];
        system: SystemStatus;
      };
    }
  | { type: 'BOOTSTRAP_ERROR'; payload: string }
  | { type: 'SESSION'; payload: AdminSession | null }
  | { type: 'PREFS'; payload: NotificationPrefs }
  | { type: 'LOCATION_ADDED'; payload: MonitoringLocation }
  | { type: 'ADMINS_UPDATED'; payload: AdminUser[] }
  | { type: 'ANNOUNCE'; payload: string }
  | { type: 'DATASET_INIT'; payload: { videos: DatasetVideo[]; activeVideoId: string | null } }
  | { type: 'DATASET_ADD'; payload: { videos: DatasetVideo[]; selectId?: string } }
  | { type: 'DATASET_SELECT'; payload: string }
  | { type: 'DATASET_UPDATE'; payload: { id: string; patch: Partial<DatasetVideo> } }
  | { type: 'DATASET_REMOVE'; payload: string }
  | { type: 'DEMO_START' }
  | { type: 'DEMO_STOP' }
  | { type: 'DEMO_RESET' }
  | { type: 'PLAYBACK_STATUS'; payload: PlaybackStatus }
  | { type: 'PLAYER_PREFS'; payload: Partial<Pick<AppState, 'loopPlayback' | 'playbackSpeed' | 'volume' | 'muted'>> }
  | { type: 'DATASET_INCIDENT'; payload: { incident: Incident; alert: AlertItemRecord; videoId: string; activateBanner?: boolean } }
  | { type: 'REARM_VIDEO'; payload: string }
  | { type: 'WARNING_STANDBY' }
  | { type: 'DISMISS_WARNING_BANNER' }
  | {
      type: 'EVENT';
      payload:
        | { type: 'incident.updated'; incident: Incident }
        | { type: 'alert.updated'; alert: AlertItemRecord }
        | { type: 'alerts.read_all'; readBy?: string; readByAdminId?: string; readAt?: string };
    };

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'BOOTSTRAP_START':
      return { ...state, status: 'loading', error: undefined };
    case 'BOOTSTRAP_SUCCESS':
      return {
        ...state,
        status: 'ready',
        error: undefined,
        incidents: sortIncidentsDesc(action.payload.incidents),
        alerts: sortAlertsDesc(action.payload.alerts),
        locations: action.payload.locations,
        admins: action.payload.admins,
        system: action.payload.system,
      };
    case 'BOOTSTRAP_ERROR':
      return { ...state, status: 'error', error: action.payload };
    case 'SESSION':
      return action.payload
        ? { ...state, session: action.payload }
        : { ...state, session: null, incidents: [], alerts: [], system: null, status: 'idle' };
    case 'PREFS':
      return { ...state, prefs: action.payload };
    case 'LOCATION_ADDED':
      return { ...state, locations: [...state.locations, action.payload] };
    case 'ADMINS_UPDATED':
      return { ...state, admins: action.payload };
    case 'ANNOUNCE':
      return { ...state, lastAnnouncement: action.payload };
    case 'DATASET_INIT':
      return {
        ...state,
        datasetReady: true,
        datasetVideos: action.payload.videos,
        activeVideoId: action.payload.activeVideoId,
      };
    case 'DATASET_ADD': {
      const nextVideos = [...state.datasetVideos, ...action.payload.videos];
      return {
        ...state,
        datasetVideos: nextVideos,
        activeVideoId: action.payload.selectId || state.activeVideoId || nextVideos[0]?.id || null,
      };
    }
    case 'DATASET_SELECT':
      return {
        ...state,
        activeVideoId: action.payload,
        playbackStatus: 'stopped',
      };
    case 'DATASET_UPDATE':
      return {
        ...state,
        datasetVideos: state.datasetVideos.map((v) =>
          v.id === action.payload.id ? { ...v, ...action.payload.patch } : v,
        ),
      };
    case 'DATASET_REMOVE': {
      const next = state.datasetVideos.filter((v) => v.id !== action.payload);
      const nextActive = state.activeVideoId === action.payload ? next[0]?.id || null : state.activeVideoId;
      return {
        ...state,
        datasetVideos: next,
        activeVideoId: nextActive,
        playbackStatus: nextActive ? state.playbackStatus : 'stopped',
        monitoringActive: nextActive ? state.monitoringActive : false,
      };
    }
    case 'DEMO_START':
      return { ...state, monitoringActive: true };
    case 'DEMO_STOP':
      return { ...state, monitoringActive: false, playbackStatus: 'paused', warningSystemStatus: 'standby' };
    case 'DEMO_RESET': {
      const removeSet = new Set(state.demoSessionIncidentIds);
      return {
        ...state,
        monitoringActive: false,
        playbackStatus: 'stopped',
        warningSystemStatus: 'standby',
        alertSystemStatus: 'ready',
        triggeredVideoIds: [],
        demoSessionIncidentIds: [],
        activeWarningIncidentId: null,
        demoResetNonce: state.demoResetNonce + 1,
        datasetVideos: state.datasetVideos.map((v) =>
          v.linkedIncidentId && removeSet.has(v.linkedIncidentId)
            ? { ...v, linkedIncidentId: undefined, reviewStatus: 'pending', detectionVerdict: undefined }
            : v,
        ),
        incidents: state.incidents.filter((i) => !removeSet.has(i.id)),
        alerts: state.alerts.filter((a) => !a.incidentId || !removeSet.has(a.incidentId)),
      };
    }
    case 'PLAYBACK_STATUS':
      return { ...state, playbackStatus: action.payload };
    case 'PLAYER_PREFS':
      return { ...state, ...action.payload };
    case 'DATASET_INCIDENT': {
      const { incident, alert, videoId, activateBanner = true } = action.payload;
      return {
        ...state,
        incidents: sortIncidentsDesc([incident, ...state.incidents.filter((i) => i.id !== incident.id)]),
        alerts: sortAlertsDesc([alert, ...state.alerts.filter((a) => a.id !== alert.id)]),
        datasetVideos: state.datasetVideos.map((v) =>
          v.id === videoId
            ? {
                ...v,
                linkedIncidentId: incident.id,
                reviewStatus: incident.reviewStatus,
                detectionVerdict: incident.detectionVerdict,
                reviewNote: incident.reviewNote ?? v.reviewNote,
              }
            : v,
        ),
        triggeredVideoIds: state.triggeredVideoIds.includes(videoId)
          ? state.triggeredVideoIds
          : [...state.triggeredVideoIds, videoId],
        demoSessionIncidentIds: [...state.demoSessionIncidentIds, incident.id],
        warningSystemStatus: activateBanner ? 'triggered' : state.warningSystemStatus,
        alertSystemStatus: 'alert_generated',
        activeWarningIncidentId: activateBanner ? incident.id : state.activeWarningIncidentId,
      };
    }
    case 'REARM_VIDEO':
      return {
        ...state,
        triggeredVideoIds: state.triggeredVideoIds.filter((id) => id !== action.payload),
      };
    case 'WARNING_STANDBY':
      return { ...state, warningSystemStatus: 'standby' };
    case 'DISMISS_WARNING_BANNER':
      return { ...state, activeWarningIncidentId: null };
    case 'EVENT': {
      const evt = action.payload;
      if (evt.type === 'incident.updated') {
        const idx = state.incidents.findIndex((i) => i.id === evt.incident.id);
        const next =
          idx < 0
            ? [evt.incident, ...state.incidents]
            : state.incidents.map((i) => (i.id === evt.incident.id ? evt.incident : i));
        const shouldClearBanner =
          state.activeWarningIncidentId === evt.incident.id && evt.incident.reviewStatus !== 'pending';
        const nextAlerts =
          evt.incident.reviewStatus !== 'pending'
            ? markAlertsReadForIncident(
                state.alerts,
                evt.incident.id,
                evt.incident.reviewedBy || 'Administrator',
                evt.incident.reviewedAt || new Date().toISOString(),
                evt.incident.reviewedByAdminId,
              )
            : state.alerts;
        return {
          ...state,
          incidents: sortIncidentsDesc(next),
          alerts: nextAlerts,
          activeWarningIncidentId: shouldClearBanner ? null : state.activeWarningIncidentId,
          warningSystemStatus: shouldClearBanner ? 'standby' : state.warningSystemStatus,
          datasetVideos: state.datasetVideos.map((v) =>
            v.linkedIncidentId === evt.incident.id
              ? {
                  ...v,
                  reviewStatus: evt.incident.reviewStatus,
                  detectionVerdict: evt.incident.detectionVerdict,
                  reviewNote: evt.incident.reviewNote,
                  reviewedBy: evt.incident.reviewedBy,
                  reviewedAt: evt.incident.reviewedAt,
                }
              : v,
          ),
        };
      }
      if (evt.type === 'alert.updated') {
        const idx = state.alerts.findIndex((a) => a.id === evt.alert.id);
        const next =
          idx < 0 ? [evt.alert, ...state.alerts] : state.alerts.map((a) => (a.id === evt.alert.id ? evt.alert : a));
        return { ...state, alerts: sortAlertsDesc(next) };
      }
      if (evt.type === 'alerts.read_all') {
        const now = evt.readAt || new Date().toISOString();
        return {
          ...state,
          alerts: state.alerts.map((a) => ({
            ...a,
            read: true,
            readBy: a.readBy || evt.readBy || state.session?.admin.name || 'Administrator',
            readByAdminId: a.readByAdminId || evt.readByAdminId || state.session?.admin.adminId || 'ADM-001',
            readAt: a.readAt || now,
          })),
        };
      }
      return state;
    }
    default:
      return state;
  }
}

interface AppStoreValue extends AppState {
  unreadCount: number;
  activeVideo: DatasetVideo | null;
  demoMode: boolean;
  signIn: (email: string, pwd: string) => Promise<void>;
  signUp: (payload: { name: string; email: string; password: string }) => Promise<AdminUser>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  markAlertRead: (id: string) => Promise<void>;
  markAllAlertsRead: () => Promise<void>;
  updateIncidentReview: (
    id: string,
    patch: { reviewStatus?: ReviewStatus; detectionVerdict?: DetectionVerdict; reviewNote?: string },
  ) => Promise<Incident>;
  triggerIncidentWarningLog: (incidentId: string) => Promise<Incident>;
  addLocation: (input: {
    locationName: string;
    latitude: number;
    longitude: number;
    cameraId?: string;
    zoneName?: string;
  }) => Promise<MonitoringLocation>;
  savePrefs: (prefs: NotificationPrefs) => Promise<void>;
  registerVideoElement: (el: HTMLVideoElement | null) => void;
  uploadDatasetVideos: (
    fileList: FileList | null,
    options?: { locationId?: string; category?: DatasetCategory },
  ) => Promise<void>;
  selectDatasetVideo: (id: string) => void;
  updateDatasetVideo: (id: string, patch: Partial<DatasetVideo>) => Promise<void>;
  removeDatasetVideo: (id: string) => Promise<void>;
  startDemo: () => void;
  stopDemo: () => void;
  resetDemo: () => void;
  rearmVideoDetection: (videoId: string) => void;
  triggerDatasetDetection: (video: DatasetVideo, currentTimeSec: number, videoEl: HTMLVideoElement | null) => void;
  reviewDatasetVideo: (
    videoId: string,
    payload: {
      reviewStatus: ReviewStatus;
      detectionVerdict?: DetectionVerdict;
      reviewNote: string;
      category?: DatasetCategory;
      eventTimestamp?: number;
      locationId?: string;
      cameraId?: string;
      zoneName?: string;
      confidenceScore?: number;
      wasteEstimate?: string;
      subjectDescription?: string;
      demoNotes?: string;
      videoEl?: HTMLVideoElement | null;
      createIncidentIfMissing?: boolean;
    },
  ) => Promise<void>;
  applyRealisticDemoPreset: (videoId: string, presetId?: string) => Promise<void>;
  populateAllDemoData: () => Promise<void>;
  setPlaybackStatus: (status: PlaybackStatus) => void;
  setPlayerPrefs: (patch: Partial<Pick<AppState, 'loopPlayback' | 'playbackSpeed' | 'volume' | 'muted'>>) => void;
  dismissWarningBanner: () => void;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const [state, dispatch] = useReducer(appReducer, {
    status: 'idle',
    session: api.restoreSession(),
    incidents: [],
    alerts: [],
    locations: [...LOCATIONS],
    admins: [],
    system: null,
    prefs: loadPrefs(),
    datasetReady: false,
    datasetVideos: [],
    activeVideoId: null,
    monitoringActive: false,
    playbackStatus: 'stopped',
    warningSystemStatus: 'standby',
    alertSystemStatus: 'ready',
    triggeredVideoIds: [],
    demoSessionIncidentIds: [],
    activeWarningIncidentId: null,
    loopPlayback: false,
    playbackSpeed: 1,
    volume: 0.85,
    muted: false,
    demoResetNonce: 0,
    lastAnnouncement: '',
  });

  const sessionRef = useRef(state.session);
  sessionRef.current = state.session;
  const prefsRef = useRef(state.prefs);
  prefsRef.current = state.prefs;
  const incidentsRef = useRef(state.incidents);
  incidentsRef.current = state.incidents;
  const alertsRef = useRef(state.alerts);
  alertsRef.current = state.alerts;
  const locationsRef = useRef(state.locations);
  locationsRef.current = state.locations;
  const demoIdsRef = useRef(state.demoSessionIncidentIds);
  demoIdsRef.current = state.demoSessionIncidentIds;
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const triggeredRef = useRef(new Set<string>());
  const blobUrlsRef = useRef(new Set<string>());
  const datasetSeqRef = useRef(100);

  const refresh = useCallback(async () => {
    dispatch({ type: 'BOOTSTRAP_START' });
    try {
      const data = await api.bootstrap();
      dispatch({ type: 'BOOTSTRAP_SUCCESS', payload: data });
    } catch (err) {
      dispatch({ type: 'BOOTSTRAP_ERROR', payload: errorMsg(err) });
    }
  }, []);

  useEffect(() => {
    if (state.session) refresh();
  }, [state.session?.token, refresh]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = await idbGetAllVideos();
      const videos: DatasetVideo[] = [];
      for (const rec of stored) {
        if (!rec || !rec.blob) continue;
        const objUrl = URL.createObjectURL(rec.blob);
        blobUrlsRef.current.add(objUrl);
        const fallbackDemo = buildRealisticDemoPatch({
          name: rec.name,
          category: rec.category || 'person_direct',
          duration: rec.duration || 0,
          locationId: rec.locationId || LOCATIONS[0].locationId,
          eventTimestamp: typeof rec.eventTimestamp === 'number' ? rec.eventTimestamp : 5,
        });
        videos.push({
          id: rec.id,
          name: rec.name,
          mimeType: rec.mimeType || 'video/mp4',
          size: rec.size || rec.blob.size || 0,
          duration: rec.duration || 0,
          thumbnailUrl: rec.thumbnailUrl || '',
          category: rec.category || 'person_direct',
          eventTimestamp: typeof rec.eventTimestamp === 'number' ? rec.eventTimestamp : 5,
          locationId: rec.locationId || LOCATIONS[0].locationId,
          locationName: rec.locationName || LOCATIONS[0].locationName,
          cameraId: rec.cameraId || fallbackDemo.cameraId,
          zoneName: rec.zoneName || fallbackDemo.zoneName,
          confidenceScore: rec.confidenceScore ?? fallbackDemo.confidenceScore,
          wasteEstimate: rec.wasteEstimate || fallbackDemo.wasteEstimate,
          subjectDescription: rec.subjectDescription || fallbackDemo.subjectDescription,
          demoNotes: rec.demoNotes || fallbackDemo.demoNotes,
          reviewStatus: rec.reviewStatus || 'pending',
          detectionVerdict: inferDetectionVerdict(rec.reviewStatus || 'pending', rec.detectionVerdict),
          reviewNote: rec.reviewNote,
          reviewedBy: rec.reviewedBy,
          reviewedAt: rec.reviewedAt,
          linkedIncidentId: rec.linkedIncidentId,
          isDefaultAsset: false,
          createdAt: rec.createdAt || new Date().toISOString(),
          objectUrl: objUrl,
        });
      }

      const hasDefaultName = videos.some((v) => v.name.toLowerCase().includes('vid0473_annotated'));
      if (!hasDefaultName) {
        const probe = await probeOrBuildDefaultAsset();
        if (probe.available && !cancelled) {
          if (probe.isBlob) blobUrlsRef.current.add(probe.objectUrl);
          const savedMeta = loadDefaultMeta();
          const metaMatches = savedMeta?.assetPath === probe.objectUrl;
          const basePreset = buildRealisticDemoPatch({
            name: probe.name,
            category: probe.objectUrl.includes('vid0473_annotated') ? 'vehicle_assisted' : 'person_direct',
            duration: probe.duration || 8.64,
            locationId: LOCATIONS[0].locationId,
            eventTimestamp: probe.duration > 6.5 ? 6.0 : 3.0,
          });
          const defaultCategory: DatasetCategory =
            metaMatches && savedMeta?.category
              ? savedMeta.category
              : basePreset.category || 'vehicle_assisted';
          const defaultTs =
            metaMatches && typeof savedMeta?.eventTimestamp === 'number'
              ? savedMeta.eventTimestamp
              : basePreset.eventTimestamp ?? 6.0;
          const locId = (metaMatches ? savedMeta?.locationId : undefined) || basePreset.locationId || LOCATIONS[0].locationId;
          const locObj = LOCATIONS.find((l) => l.locationId === locId) || LOCATIONS[0];
          const initReviewStatus: ReviewStatus = (metaMatches ? savedMeta?.reviewStatus : undefined) || 'pending';
          videos.unshift({
            id: 'default-vid0473',
            name: probe.name,
            mimeType: probe.mimeType,
            size: probe.size || 0,
            duration: probe.duration || 0,
            thumbnailUrl: probe.thumbnailUrl || '',
            category: defaultCategory,
            eventTimestamp: defaultTs,
            locationId: locObj.locationId,
            locationName: (metaMatches ? savedMeta?.locationName : undefined) || locObj.locationName,
            cameraId: (metaMatches ? savedMeta?.cameraId : undefined) || basePreset.cameraId || locObj.cameraId,
            zoneName: (metaMatches ? savedMeta?.zoneName : undefined) || basePreset.zoneName || locObj.zoneName,
            confidenceScore: (metaMatches ? savedMeta?.confidenceScore : undefined) ?? basePreset.confidenceScore,
            wasteEstimate: (metaMatches ? savedMeta?.wasteEstimate : undefined) || basePreset.wasteEstimate,
            subjectDescription: (metaMatches ? savedMeta?.subjectDescription : undefined) || basePreset.subjectDescription,
            demoNotes: (metaMatches ? savedMeta?.demoNotes : undefined) || basePreset.demoNotes,
            reviewStatus: initReviewStatus,
            detectionVerdict: inferDetectionVerdict(
              initReviewStatus,
              metaMatches ? savedMeta?.detectionVerdict : undefined,
            ),
            reviewNote: metaMatches ? savedMeta?.reviewNote : undefined,
            reviewedBy: metaMatches ? savedMeta?.reviewedBy : undefined,
            reviewedAt: metaMatches ? savedMeta?.reviewedAt : undefined,
            linkedIncidentId: metaMatches ? savedMeta?.linkedIncidentId : undefined,
            isDefaultAsset: true,
            createdAt: new Date().toISOString(),
            objectUrl: probe.objectUrl,
          });
        }
      }

      if (!cancelled) {
        dispatch({
          type: 'DATASET_INIT',
          payload: { videos, activeVideoId: videos[0]?.id || null },
        });
      }
    })();

    return () => {
      cancelled = true;
      cwAudio.stop();
      for (const url of blobUrlsRef.current) {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      }
      blobUrlsRef.current.clear();
    };
  }, []);

  const registerVideoElement = useCallback((el: HTMLVideoElement | null) => {
    videoElRef.current = el;
  }, []);

  const uploadDatasetVideos = useCallback(
    async (fileList: FileList | null, options?: { locationId?: string; category?: DatasetCategory }) => {
      const files = Array.from(fileList || []);
      if (!files.length) return;
      const added: DatasetVideo[] = [];
      const rejected: string[] = [];
      const locs = locationsRef.current.length > 0 ? locationsRef.current : LOCATIONS;

      for (const file of files) {
        const lower = file.name.toLowerCase();
        const isSupportedVideo =
          file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg|ogv)$/i.test(lower);
        if (!isSupportedVideo) {
          rejected.push(file.name);
          continue;
        }
        const objUrl = URL.createObjectURL(file);
        blobUrlsRef.current.add(objUrl);
        const info = await extractVideoMetadataAndThumb(objUrl);
        const id = `ds-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        const guessCategory: DatasetCategory =
          options?.category ||
          (lower.includes('normal')
            ? 'normal_activity'
            : lower.includes('vehicle') || lower.includes('car') || lower.includes('truck')
              ? 'vehicle_assisted'
              : 'person_direct');
        const defaultTs = info.duration > 2 ? Math.min(5, Math.max(1, Math.floor(info.duration * 0.4))) : 1;
        const loc =
          (options?.locationId ? locs.find((l) => l.locationId === options.locationId) : undefined) || locs[0];
        const demoPatch = buildRealisticDemoPatch(
          {
            name: file.name,
            category: guessCategory,
            duration: info.duration,
            locationId: loc.locationId,
            eventTimestamp: defaultTs,
          },
          undefined,
          locs,
        );
        const record: StoredVideoRecord = {
          id,
          name: file.name,
          mimeType: file.type || (lower.endsWith('.webm') ? 'video/webm' : 'video/mp4'),
          size: file.size,
          duration: info.duration,
          thumbnailUrl: info.thumbnailUrl,
          category: options?.category || demoPatch.category || guessCategory,
          eventTimestamp: demoPatch.eventTimestamp ?? defaultTs,
          locationId: loc.locationId,
          locationName: loc.locationName,
          cameraId: loc.cameraId || demoPatch.cameraId,
          zoneName: loc.zoneName || demoPatch.zoneName,
          confidenceScore: demoPatch.confidenceScore,
          wasteEstimate: demoPatch.wasteEstimate,
          subjectDescription: demoPatch.subjectDescription,
          demoNotes: demoPatch.demoNotes,
          reviewStatus: 'pending',
          createdAt: new Date().toISOString(),
          blob: file,
        };
        await idbPutVideo(record);
        const { blob: _, ...meta } = record;
        added.push({ ...meta, isDefaultAsset: false, objectUrl: objUrl });
      }

      if (added.length) {
        const first = added[0];
        dispatch({ type: 'DATASET_ADD', payload: { videos: added, selectId: first.id } });
        toast.push({
          variant: 'success',
          title: `${added.length} video${added.length > 1 ? 's' : ''} uploaded & configured`,
          description: `${first.name} · ${categoryLabel(first.category)} · ${first.locationName} (${first.locationId})`,
        });
      }
      if (rejected.length) {
        toast.push({
          variant: 'warning',
          title: 'Unsupported video format skipped',
          description: `Select MP4, WebM, MOV, or OGG video files: ${rejected.join(', ')}`,
        });
      }
    },
    [toast],
  );

  const selectDatasetVideo = useCallback((id: string) => {
    cwAudio.stop();
    dispatch({ type: 'WARNING_STANDBY' });
    dispatch({ type: 'DATASET_SELECT', payload: id });
  }, []);

  const updateDatasetVideo = useCallback(async (id: string, patch: Partial<DatasetVideo>) => {
    dispatch({ type: 'DATASET_UPDATE', payload: { id, patch } });
    if (id === 'default-vid0473') {
      const cur = loadDefaultMeta() || {};
      const defaultVid = state.datasetVideos.find((v) => v.id === 'default-vid0473');
      saveDefaultMeta({
        ...cur,
        assetPath: defaultVid?.objectUrl || cur.assetPath || '/assets/aistudio/vid0473_annotated_168fac61.mp4',
        ...patch,
      });
      return;
    }
    const all = await idbGetAllVideos();
    const target = all.find((x) => x.id === id);
    if (target) {
      await idbPutVideo({ ...target, ...patch });
    }
  }, [state.datasetVideos]);

  const removeDatasetVideo = useCallback(
    async (id: string) => {
      const target = state.datasetVideos.find((v) => v.id === id);
      if (target && target.objectUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(target.objectUrl);
        } catch {}
        blobUrlsRef.current.delete(target.objectUrl);
      }
      if (id !== 'default-vid0473') {
        await idbDeleteVideo(id);
      }
      dispatch({ type: 'DATASET_REMOVE', payload: id });
      toast.push({ variant: 'info', title: 'Video removed from dataset library' });
    },
    [state.datasetVideos, toast],
  );

  const startDemo = useCallback(() => {
    cwAudio.unlock();
    if (!state.activeVideoId) {
      toast.push({
        variant: 'warning',
        title: 'No dataset video selected',
        description: 'Upload an annotated MP4 or WebM video first.',
      });
      return;
    }
    dispatch({ type: 'DEMO_START' });
    const v = videoElRef.current;
    if (v) {
      if (v.ended) v.currentTime = 0;
      v.play()
        .then(() => {
          dispatch({ type: 'PLAYBACK_STATUS', payload: 'playing' });
        })
        .catch(() => {});
    }
  }, [state.activeVideoId, toast]);

  const stopDemo = useCallback(() => {
    cwAudio.stop();
    const v = videoElRef.current;
    if (v && !v.paused) v.pause();
    dispatch({ type: 'DEMO_STOP' });
  }, []);

  const resetDemo = useCallback(() => {
    cwAudio.stop();
    triggeredRef.current.clear();
    const v = videoElRef.current;
    if (v) {
      v.pause();
      try {
        v.currentTime = 0;
      } catch {}
    }
    api.removeDatasetIncidents(demoIdsRef.current);
    dispatch({ type: 'DEMO_RESET' });
    toast.push({
      variant: 'info',
      title: 'Demo session reset',
      description: 'Playback, triggers and current demo incidents were cleared.',
    });
  }, [toast]);

  const rearmVideoDetection = useCallback(
    (videoId: string) => {
      triggeredRef.current.delete(videoId);
      dispatch({ type: 'REARM_VIDEO', payload: videoId });
      toast.push({
        variant: 'info',
        title: 'Detection alert re-armed',
        description: 'Play past the configured event timestamp to trigger a new alert.',
      });
    },
    [toast],
  );

  const createDatasetIncidentRecord = useCallback(
    (
      video: DatasetVideo,
      currentTimeSec: number,
      videoEl: HTMLVideoElement | null,
      overrides?: {
        reviewStatus?: ReviewStatus;
        detectionVerdict?: DetectionVerdict;
        reviewNote?: string;
        read?: boolean;
        warningStatus?: WarningExecutionStatus;
      },
    ) => {
      const now = new Date();
      const nowIso = now.toISOString();
      const pad2 = (n: number, len = 2) => String(n).padStart(len, '0');
      const ymd = toLocalYMD(nowIso);
      const prefix =
        ymd.length === 10
          ? `CW-${ymd.slice(2, 4)}${ymd.slice(5, 7)}${ymd.slice(8, 10)}-`
          : `CW-${pad2(now.getFullYear() % 100)}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-`;
      let maxSeq = datasetSeqRef.current;
      for (const existing of incidentsRef.current) {
        if (existing.id && existing.id.startsWith(prefix)) {
          const n = parseInt(existing.id.slice(prefix.length), 10);
          if (Number.isFinite(n) && n >= maxSeq) maxSeq = n;
        }
      }
      datasetSeqRef.current = maxSeq + 1;
      const incId = `${prefix}${pad2(datasetSeqRef.current, 3)}`;
      const evtId = `EVT-${incId.replace('CW-', '')}-${pad2(datasetSeqRef.current, 2)}`;
      const baseLoc = locationsRef.current.find((l) => l.locationId === video.locationId) || locationsRef.current[0] || LOCATIONS[0];
      const loc = {
        ...baseLoc,
        cameraId: video.cameraId || baseLoc.cameraId,
        zoneName: video.zoneName || baseLoc.zoneName,
      };
      const evTime = Number.isFinite(currentTimeSec) ? currentTimeSec : video.eventTimestamp || 0;
      const captured = captureVideoFrame(videoEl, `${video.name} @ ${formatVideoTime(evTime)}`);
      const evidenceDataUrl =
        videoEl && videoEl.readyState >= 2 ? captured : video.thumbnailUrl || captured;

      const reviewStatus = overrides?.reviewStatus || video.reviewStatus || 'pending';
      const detectionVerdict =
        reviewStatus === 'pending'
          ? undefined
          : inferDetectionVerdict(reviewStatus, overrides?.detectionVerdict ?? video.detectionVerdict);
      const reviewNote = overrides?.reviewNote !== undefined ? overrides.reviewNote : video.reviewNote;
      const reviewed = reviewStatus !== 'pending';
      const pattern = video.category === 'normal_activity' ? 'person_direct' : video.category;
      const wStatus = overrides?.warningStatus || 'played';
      const warningLogEntry: WarningLog = {
        warningId: `WL-${incId.replace('CW-', '')}`,
        incidentId: incId,
        warningType: 'audible_warning (laptop_speakers)',
        triggeredAt: nowIso,
        executionStatus: wStatus,
      };

      const incident: Incident = {
        id: incId,
        detectedAt: nowIso,
        detectionPattern: pattern,
        locationId: loc.locationId,
        location: loc,
        warningStatus: wStatus,
        warningLog: warningLogEntry,
        warningLogs: [warningLogEntry],
        reviewStatus,
        detectionVerdict,
        reviewNote,
        reviewedBy: reviewed ? sessionRef.current?.admin.name || 'Operator' : undefined,
        reviewedByAdminId: reviewed ? sessionRef.current?.admin.adminId || 'ADM-001' : undefined,
        reviewedAt: reviewed ? nowIso : undefined,
        evidenceState: 'available',
        evidence: {
          kind: 'image',
          url: evidenceDataUrl,
          simulated: false,
          datasetCaptured: true,
          availableAt: nowIso,
        },
        imagePath: `/evidence/${incId}-frame.jpg`,
        videoPath: video.isDefaultAsset ? video.objectUrl : `/dataset/${video.name}`,
        datasetVideoName: video.name,
        datasetVideoId: video.id,
        videoEventTimestamp: evTime,
        detectionMetadata: {
          objectsDetected:
            pattern === 'vehicle_assisted' ? ['vehicle', 'person', 'garbage_bag'] : ['person', 'garbage_bag'],
          temporalWindowSeconds: 3.0,
          framesAnalysed: 75,
          confidenceScore: video.confidenceScore ?? 94.2,
          wasteEstimate: video.wasteEstimate,
          subjectDescription: video.subjectDescription,
          demoNotes: video.demoNotes,
        },
        timeline: {
          detectedAt: nowIso,
          warningRequestedAt: nowIso,
          warningResultAt: nowIso,
          evidenceAvailableAt: nowIso,
          alertDeliveredAt: nowIso,
        },
        simulated: true,
        demoGenerated: true,
      };

      const alert: AlertItemRecord = {
        id: evtId,
        incidentId: incId,
        message:
          reviewStatus === 'false_positive'
            ? `Reviewed as False Detection (${video.name} @ ${formatVideoTime(evTime)}) at ${loc.locationName}.`
            : `Illegal dumping detected (${categoryLabel(pattern)}) at ${loc.locationName} (${video.name} @ ${formatVideoTime(evTime)}) — Warning System Triggered.`,
        createdAt: nowIso,
        generatedAt: nowIso,
        detectionPattern: pattern,
        warningStatus: wStatus,
        read: overrides?.read ?? false,
        readBy: overrides?.read ? sessionRef.current?.admin.name || 'Demo Operator' : undefined,
        readByAdminId: overrides?.read ? sessionRef.current?.admin.adminId || 'ADM-001' : undefined,
        readAt: overrides?.read ? nowIso : undefined,
        evidenceUrl: evidenceDataUrl,
        datasetVideoId: video.id,
        datasetVideoName: video.name,
        videoUrl: video.objectUrl,
        videoEventTimestamp: evTime,
        simulated: true,
        demoGenerated: true,
      };

      return { incident, alert, evTime };
    },
    [],
  );

  const triggerDatasetDetection = useCallback(
    (video: DatasetVideo, currentTimeSec: number, videoEl: HTMLVideoElement | null) => {
      if (!video || video.category === 'normal_activity') return;
      if (triggeredRef.current.has(video.id)) return;
      triggeredRef.current.add(video.id);

      const { incident, alert, evTime } = createDatasetIncidentRecord(video, currentTimeSec, videoEl, {
        reviewStatus: 'pending',
        reviewNote: '',
      });

      api.addDatasetIncident(incident, alert);
      void updateDatasetVideo(video.id, { linkedIncidentId: incident.id, reviewStatus: 'pending' });
      dispatch({ type: 'DATASET_INCIDENT', payload: { incident, alert, videoId: video.id } });
      dispatch({ type: 'ANNOUNCE', payload: `Illegal Dumping Detected – Warning System Triggered. ${incident.id}` });

      if (prefsRef.current.dashboardNotifications) {
        toast.push({
          variant: 'danger',
          title: 'Illegal Dumping Detected – Warning System Triggered.',
          description: `${incident.id} · ${patternLabel(incident.detectionPattern)} · ${video.name} @ ${formatVideoTime(evTime)}`,
        });
      }
      if (prefsRef.current.browserNotifications && 'Notification' in window) {
        try {
          if (Notification.permission === 'granted') {
            new Notification('Illegal Dumping Detected – Warning System Triggered.', {
              body: `${incident.id} · ${patternLabel(incident.detectionPattern)} (${video.name})`,
              tag: incident.id,
            });
          }
        } catch {}
      }

      cwAudio.playWarning(4200, () => {
        dispatch({ type: 'WARNING_STANDBY' });
      });
    },
    [createDatasetIncidentRecord, toast, updateDatasetVideo],
  );

  const reviewDatasetVideo = useCallback(
    async (
      videoId: string,
      payload: {
        reviewStatus: ReviewStatus;
        detectionVerdict?: DetectionVerdict;
        reviewNote: string;
        category?: DatasetCategory;
        eventTimestamp?: number;
        locationId?: string;
        cameraId?: string;
        zoneName?: string;
        confidenceScore?: number;
        wasteEstimate?: string;
        subjectDescription?: string;
        demoNotes?: string;
        videoEl?: HTMLVideoElement | null;
        createIncidentIfMissing?: boolean;
      },
    ) => {
      const target = state.datasetVideos.find((v) => v.id === videoId);
      if (!target) return;

      const locs = locationsRef.current.length > 0 ? locationsRef.current : LOCATIONS;
      const nextLoc = locs.find((l) => l.locationId === (payload.locationId || target.locationId)) || locs[0];
      const reviewer = sessionRef.current?.admin.name || 'Administrator';
      const nowIso = new Date().toISOString();
      const nextVerdict =
        payload.reviewStatus === 'pending'
          ? undefined
          : inferDetectionVerdict(payload.reviewStatus, payload.detectionVerdict);

      const videoPatch: Partial<DatasetVideo> = {
        category: payload.category ?? target.category,
        eventTimestamp: payload.eventTimestamp ?? target.eventTimestamp,
        locationId: nextLoc.locationId,
        locationName: nextLoc.locationName,
        cameraId: payload.cameraId ?? target.cameraId ?? nextLoc.cameraId,
        zoneName: payload.zoneName ?? target.zoneName ?? nextLoc.zoneName,
        confidenceScore: payload.confidenceScore ?? target.confidenceScore,
        wasteEstimate: payload.wasteEstimate ?? target.wasteEstimate,
        subjectDescription: payload.subjectDescription ?? target.subjectDescription,
        demoNotes: payload.demoNotes ?? target.demoNotes,
        reviewStatus: payload.reviewStatus,
        detectionVerdict: nextVerdict,
        reviewNote: payload.reviewNote.trim(),
        reviewedBy: payload.reviewStatus !== 'pending' ? reviewer : undefined,
        reviewedAt: payload.reviewStatus !== 'pending' ? nowIso : undefined,
      };

      const mergedVideo: DatasetVideo = { ...target, ...videoPatch };
      const existingIncident =
        (target.linkedIncidentId ? incidentsRef.current.find((i) => i.id === target.linkedIncidentId) : undefined) ||
        incidentsRef.current.find((i) => i.datasetVideoId === videoId && i.demoGenerated);

      const sectionMsg =
        payload.reviewStatus === 'resolved'
          ? 'Moved to Resolved Incident section.'
          : payload.reviewStatus === 'false_positive'
            ? 'Moved to False Detection section.'
            : payload.reviewStatus === 'under_review'
              ? 'Categorized as Activity Detected (Pending cleanup).'
              : 'Moved to Pending Review section.';

      if (existingIncident) {
        await updateDatasetVideo(videoId, { ...videoPatch, linkedIncidentId: existingIncident.id });
        const updated = await api.updateIncident(existingIncident.id, {
          reviewStatus: payload.reviewStatus,
          detectionVerdict: nextVerdict,
          reviewNote: payload.reviewNote.trim(),
          reviewedBy: reviewer,
        });
        if (payload.reviewStatus !== 'pending') {
          cwAudio.stop();
          const activeInc = state.activeWarningIncidentId
            ? incidentsRef.current.find((i) => i.id === state.activeWarningIncidentId)
            : undefined;
          if (activeInc && (activeInc.id === existingIncident.id || activeInc.datasetVideoId === videoId)) {
            dispatch({ type: 'DISMISS_WARNING_BANNER' });
            dispatch({ type: 'WARNING_STANDBY' });
          }
        }
        dispatch({ type: 'EVENT', payload: { type: 'incident.updated', incident: updated } });
        toast.push({
          variant: 'success',
          title: `Review saved for ${target.name}`,
          description: `${existingIncident.id} · ${sectionMsg}`,
        });
        return;
      }

      if (
        payload.createIncidentIfMissing !== false &&
        (mergedVideo.category !== 'normal_activity' || payload.reviewStatus !== 'pending')
      ) {
        triggeredRef.current.add(videoId);
        const isSilentReview = payload.reviewStatus === 'false_positive' || mergedVideo.category === 'normal_activity';
        const { incident, alert } = createDatasetIncidentRecord(
          mergedVideo,
          mergedVideo.eventTimestamp || 0,
          payload.videoEl ?? null,
          {
            reviewStatus: payload.reviewStatus,
            detectionVerdict: nextVerdict,
            reviewNote: payload.reviewNote.trim(),
            read: payload.reviewStatus !== 'pending',
            warningStatus: isSilentReview ? 'ready' : 'played',
          },
        );
        api.addDatasetIncident(incident, alert);
        await updateDatasetVideo(videoId, { ...videoPatch, linkedIncidentId: incident.id });
        if (payload.reviewStatus !== 'pending') {
          cwAudio.stop();
          const activeInc = state.activeWarningIncidentId
            ? incidentsRef.current.find((i) => i.id === state.activeWarningIncidentId)
            : undefined;
          if (activeInc && activeInc.datasetVideoId === videoId) {
            dispatch({ type: 'DISMISS_WARNING_BANNER' });
            dispatch({ type: 'WARNING_STANDBY' });
          }
        }
        dispatch({
          type: 'DATASET_INCIDENT',
          payload: {
            incident,
            alert,
            videoId,
            activateBanner: !isSilentReview && payload.reviewStatus === 'pending',
          },
        });
        toast.push({
          variant: 'success',
          title: `Video reviewed & logged (${incident.id})`,
          description: `${target.name} · ${sectionMsg}`,
        });
        return;
      }

      await updateDatasetVideo(videoId, videoPatch);
      toast.push({
        variant: 'success',
        title: `Review saved for ${target.name}`,
        description: sectionMsg,
      });
    },
    [createDatasetIncidentRecord, state.activeWarningIncidentId, state.datasetVideos, toast, updateDatasetVideo],
  );

  const applyRealisticDemoPreset = useCallback(
    async (videoId: string, presetId?: string) => {
      const target = state.datasetVideos.find((v) => v.id === videoId);
      if (!target) return;
      const patch = buildRealisticDemoPatch(target, presetId);
      await updateDatasetVideo(videoId, patch);
      toast.push({
        variant: 'success',
        title: `Realistic demo data applied to ${target.name}`,
        description: `${patch.cameraId || 'Camera'} · ${patch.locationName || target.locationName}`,
      });
    },
    [state.datasetVideos, toast, updateDatasetVideo],
  );

  const populateAllDemoData = useCallback(async () => {
    for (const v of state.datasetVideos) {
      const patch = buildRealisticDemoPatch(v);
      await updateDatasetVideo(v.id, patch);
    }
    toast.push({
      variant: 'success',
      title: `Realistic demo metadata populated for ${state.datasetVideos.length} video${state.datasetVideos.length === 1 ? '' : 's'}`,
    });
  }, [state.datasetVideos, toast, updateDatasetVideo]);

  const setPlaybackStatus = useCallback((status: PlaybackStatus) => {
    dispatch({ type: 'PLAYBACK_STATUS', payload: status });
  }, []);

  const setPlayerPrefs = useCallback(
    (patch: Partial<Pick<AppState, 'loopPlayback' | 'playbackSpeed' | 'volume' | 'muted'>>) => {
      dispatch({ type: 'PLAYER_PREFS', payload: patch });
    },
    [],
  );

  const dismissWarningBanner = useCallback(() => {
    dispatch({ type: 'DISMISS_WARNING_BANNER' });
  }, []);

  const signIn = useCallback(async (email: string, pwd: string) => {
    const s = await api.login(email, pwd);
    dispatch({ type: 'SESSION', payload: s });
  }, []);

  const signUp = useCallback(async (payload: { name: string; email: string; password: string }) => {
    const created = await api.register(payload);
    const admins = await api.listAdmins();
    dispatch({ type: 'ADMINS_UPDATED', payload: admins });
    return created;
  }, []);

  const signOut = useCallback(async () => {
    cwAudio.stop();
    await api.logout();
    dispatch({ type: 'SESSION', payload: null });
  }, []);

  const markAlertRead = useCallback(async (id: string) => {
    const reviewer = sessionRef.current?.admin.name || 'Administrator';
    const reviewerId = sessionRef.current?.admin.adminId || 'ADM-001';
    const existing = alertsRef.current.find((a) => a.id === id);
    if (existing && !existing.read) {
      dispatch({
        type: 'EVENT',
        payload: {
          type: 'alert.updated',
          alert: {
            ...existing,
            read: true,
            readBy: reviewer,
            readByAdminId: reviewerId,
            readAt: new Date().toISOString(),
          },
        },
      });
    }
    const updated = await api.updateAlert(id, { read: true });
    dispatch({ type: 'EVENT', payload: { type: 'alert.updated', alert: updated } });
  }, []);

  const markAllAlertsRead = useCallback(async () => {
    const readBy = sessionRef.current?.admin.name || 'Administrator';
    const readByAdminId = sessionRef.current?.admin.adminId || 'ADM-001';
    const readAt = new Date().toISOString();
    dispatch({ type: 'EVENT', payload: { type: 'alerts.read_all', readBy, readByAdminId, readAt } });
    await api.markAllAlertsRead();
  }, []);

  const updateIncidentReview = useCallback(
    async (
      id: string,
      patch: { reviewStatus?: ReviewStatus; detectionVerdict?: DetectionVerdict; reviewNote?: string },
    ) => {
      const updated = await api.updateIncident(id, {
        ...patch,
        reviewedBy: sessionRef.current?.admin.name,
        reviewedByAdminId: sessionRef.current?.admin.adminId,
      });
      if (updated.reviewStatus !== 'pending') {
        cwAudio.stop();
      }
      dispatch({ type: 'EVENT', payload: { type: 'incident.updated', incident: updated } });
      return updated;
    },
    [],
  );

  const triggerIncidentWarningLog = useCallback(async (incidentId: string) => {
    const updated = await api.appendWarningLog(incidentId, {
      warningType: 'audible_warning (laptop_speakers)',
      executionStatus: 'played',
    });
    dispatch({ type: 'EVENT', payload: { type: 'incident.updated', incident: updated } });
    return updated;
  }, []);

  const addLocation = useCallback(
    async (input: {
      locationName: string;
      latitude: number;
      longitude: number;
      cameraId?: string;
      zoneName?: string;
    }) => {
      const loc = await api.addLocation(input);
      dispatch({ type: 'LOCATION_ADDED', payload: loc });
      toast.push({
        variant: 'success',
        title: `Location ${loc.locationId} registered`,
        description: loc.locationName,
      });
      return loc;
    },
    [toast],
  );

  const savePrefs = useCallback(async (prefs: NotificationPrefs) => {
    const saved = await api.saveNotificationPrefs(prefs);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(saved));
    } catch {}
    dispatch({ type: 'PREFS', payload: saved });
  }, []);

  const unreadCount = useMemo(() => state.alerts.filter((a) => !a.read).length, [state.alerts]);
  const activeVideo = useMemo(
    () => state.datasetVideos.find((v) => v.id === state.activeVideoId) || null,
    [state.datasetVideos, state.activeVideoId],
  );

  const value = useMemo<AppStoreValue>(
    () => ({
      ...state,
      unreadCount,
      activeVideo,
      demoMode: true,
      signIn,
      signUp,
      signOut,
      refresh,
      markAlertRead,
      markAllAlertsRead,
      updateIncidentReview,
      triggerIncidentWarningLog,
      addLocation,
      savePrefs,
      registerVideoElement,
      uploadDatasetVideos,
      selectDatasetVideo,
      updateDatasetVideo,
      removeDatasetVideo,
      startDemo,
      stopDemo,
      resetDemo,
      rearmVideoDetection,
      triggerDatasetDetection,
      reviewDatasetVideo,
      applyRealisticDemoPreset,
      populateAllDemoData,
      setPlaybackStatus,
      setPlayerPrefs,
      dismissWarningBanner,
    }),
    [
      state,
      unreadCount,
      activeVideo,
      signIn,
      signUp,
      signOut,
      refresh,
      markAlertRead,
      markAllAlertsRead,
      updateIncidentReview,
      triggerIncidentWarningLog,
      addLocation,
      savePrefs,
      registerVideoElement,
      uploadDatasetVideos,
      selectDatasetVideo,
      updateDatasetVideo,
      removeDatasetVideo,
      startDemo,
      stopDemo,
      resetDemo,
      rearmVideoDetection,
      triggerDatasetDetection,
      reviewDatasetVideo,
      applyRealisticDemoPreset,
      populateAllDemoData,
      setPlaybackStatus,
      setPlayerPrefs,
      dismissWarningBanner,
    ],
  );

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

export function useAppStore(): AppStoreValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppStoreProvider');
  return ctx;
}
