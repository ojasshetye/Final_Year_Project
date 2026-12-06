import type { DatasetCategory, DatasetVideo, MonitoringLocation, ReviewStatus } from '../types';
import { LOCATIONS } from './formatters';

export interface RealisticDemoPreset {
  id: string;
  label: string;
  category: DatasetCategory;
  locationId: string;
  confidenceScore: number;
  wasteEstimate: string;
  subjectDescription: string;
  demoNotes: string;
  suggestedReviewStatus: ReviewStatus;
  suggestedReviewNote: string;
}

export const DEMO_SCENARIO_PRESETS: ReadonlyArray<RealisticDemoPreset> = [
  {
    id: 'vehicle_boot_offload',
    label: 'Vehicle Trunk Dumping (Bisceglie Gate)',
    category: 'vehicle_assisted',
    locationId: 'LOC-01',
    confidenceScore: 94.2,
    wasteEstimate: 'Blue household refuse sack (~15 kg) placed by boundary gate',
    subjectDescription: 'Silver 5-door hatchback; lone individual unloading bag from rear boot',
    demoNotes:
      'Vehicle stopped alongside municipal perimeter gate. Rear hatch opened at 00:03 and uncontained refuse bag deposited on sidewalk at 00:06.',
    suggestedReviewStatus: 'pending',
    suggestedReviewNote:
      'Verified vehicle-assisted roadside dumping at Via Imbriani Gate 04. Evidence frame archived for municipal enforcement follow-up.',
  },
  {
    id: 'market_alley_bag_drop',
    label: 'Pedestrian Sidewalk Bag Drop',
    category: 'person_direct',
    locationId: 'LOC-02',
    confidenceScore: 91.8,
    wasteEstimate: 'Two dark commercial plastic refuse sacks (~24 kg)',
    subjectDescription: 'Single pedestrian approaching kerbside non-dumping zone on foot',
    demoNotes:
      'Subject lingered near No Dumping signage before placing two unsecured refuse bags on the pedestrian walkway.',
    suggestedReviewStatus: 'under_review',
    suggestedReviewNote:
      'Audible warning triggered; ward sanitation supervisor notified to verify bag clearance.',
  },
  {
    id: 'industrial_bulk_offload',
    label: 'Commercial Bulk Waste Offload',
    category: 'vehicle_assisted',
    locationId: 'LOC-05',
    confidenceScore: 95.6,
    wasteEstimate: 'Mixed packaging cartons & contractor rubble sacks (~45 kg)',
    subjectDescription: 'Light utility van backing toward freight perimeter fence',
    demoNotes:
      'Utility vehicle reversed toward gate perimeter outside permitted hours and offloaded commercial packaging waste.',
    suggestedReviewStatus: 'pending',
    suggestedReviewNote:
      'High-confidence vehicle-assisted dumping event. Recommended dispatch of mobile enforcement unit.',
  },
  {
    id: 'routine_passerby',
    label: 'Routine Activity (No Violation)',
    category: 'normal_activity',
    locationId: 'LOC-03',
    confidenceScore: 88.4,
    wasteEstimate: 'No illegal waste deposit detected',
    subjectDescription: 'Routine pedestrian/vehicle transit without bag separation',
    demoNotes:
      'Objects tracked through frame without stationary refuse drop event. Alert suppression active.',
    suggestedReviewStatus: 'false_positive',
    suggestedReviewNote: 'Confirmed routine activity — no illegal dumping occurred.',
  },
];

export function buildRealisticDemoPatch(
  video: Pick<DatasetVideo, 'name' | 'category' | 'duration' | 'locationId' | 'eventTimestamp'>,
  presetId?: string,
  availableLocations: ReadonlyArray<MonitoringLocation> = LOCATIONS,
): Partial<DatasetVideo> {
  const lower = video.name.toLowerCase();
  const locs = availableLocations.length > 0 ? availableLocations : LOCATIONS;
  let preset: RealisticDemoPreset | undefined = presetId
    ? DEMO_SCENARIO_PRESETS.find((p) => p.id === presetId)
    : undefined;

  if (!preset) {
    if (lower.includes('vid0473')) {
      preset = DEMO_SCENARIO_PRESETS[0];
    } else if (video.category === 'normal_activity' || lower.includes('normal')) {
      preset = DEMO_SCENARIO_PRESETS[3];
    } else if (video.category === 'vehicle_assisted' || lower.includes('vehicle') || lower.includes('car')) {
      preset = DEMO_SCENARIO_PRESETS[2];
    } else {
      preset = DEMO_SCENARIO_PRESETS[1];
    }
  }

  const loc =
    locs.find((l) => l.locationId === (presetId ? preset.locationId : video.locationId)) ||
    locs.find((l) => l.locationId === preset.locationId) ||
    locs[0];

  const dur = video.duration > 0 ? video.duration : 8.6;
  const computedTs =
    preset.id === 'vehicle_boot_offload' && dur > 6.5
      ? 6.0
      : video.eventTimestamp > 0 && video.eventTimestamp < dur
        ? video.eventTimestamp
        : Number(Math.max(1, Math.min(dur - 0.5, dur * 0.6)).toFixed(1));

  return {
    category: preset.category,
    eventTimestamp: computedTs,
    locationId: loc.locationId,
    locationName: loc.locationName,
    cameraId: loc.cameraId || 'CAM-CW-01',
    zoneName: loc.zoneName || 'Municipal Monitoring Zone',
    confidenceScore: preset.confidenceScore,
    wasteEstimate: preset.wasteEstimate,
    subjectDescription: preset.subjectDescription,
    demoNotes: preset.demoNotes,
    reviewStatus: 'pending',
  };
}

export const QUICK_REVIEW_TEMPLATES: ReadonlyArray<{
  label: string;
  status: ReviewStatus;
  note: string;
}> = [
  {
    label: 'Activity Detected · Pending',
    status: 'under_review',
    note: 'Activity detected and confirmed from annotated playback. Dispatched municipal sanitation crew; awaiting site clearance.',
  },
  {
    label: 'Activity Detected · Resolved',
    status: 'resolved',
    note: 'Activity detected and warning system deterred dumping; site inspection confirmed waste cleared and incident resolved.',
  },
  {
    label: 'False Detection',
    status: 'false_positive',
    note: 'False detection — reviewed footage shows authorised waste collection or routine traffic without illegal dumping.',
  },
];
