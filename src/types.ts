export type LatLng = [number, number]; // [lat, lng]

export type TravelMode =
  | "MOTORCYCLING"
  | "IN_PASSENGER_VEHICLE"
  | "IN_TRAIN"
  | "IN_BUS"
  | "WALKING"
  | "IN_SUBWAY"
  | "CYCLING"
  | "FLYING"
  | "UNKNOWN";

export interface RawEventPoint {
  ts: number; // epoch ms
  iso: string;
  lat: number;
  lng: number;
  mode?: TravelMode;
}

export interface ActivityRecord {
  tsStart: number;
  tsEnd: number;
  isoStart: string;
  isoEnd: string;
  km: number;
  mode: TravelMode;
  start?: LatLng;
  end?: LatLng;
}

export interface PrivacyZone {
  id: string;
  label: string;
  kind: "HOME" | "WORK" | "CUSTOM";
  lat: number; // real centroid (kept strictly in browser memory!)
  lng: number;
  radiusKm: number;
  anchorLat: number; // broad public city/area offset >= radiusKm away
  anchorLng: number;
  enabled: boolean;
  visitCount: number;
}

export interface RouteLeg {
  id: string;
  isoStart: string;
  isoEnd: string;
  rawPts: LatLng[]; // privacy-masked coordinates (or user-edited coords)
  pts: LatLng[]; // display pts (after optional curve/fanning)
  cumGeom: number[]; // cumulative polyline km
  geomKm: number;
  distanceKm: number; // accurate activity km delta displayed in counter
  mode: TravelMode;
  color: string;
  customColor?: string;
  tag: string; // e.g., "Ooty · Nilgiris" or "Kozhikode"
  isMilestone: boolean;
  pacingWeight: number; // 0.3..4.0
  hidden: boolean;
  isManual?: boolean;
  isCorridor?: boolean;
}

export interface PlaceLabel {
  id: string;
  name: string;
  lat: number;
  lng: number;
  tier: 1 | 2 | 3 | 4 | 5; // 1=Hero Hub, 2=Town, 3=Minor, 4=District uppercase, 5=State/Country uppercase
  appearTime: number | null; // null = auto when dot approaches
  hidden: boolean;
  isManual?: boolean;
}

export interface ModeStat {
  mode: TravelMode;
  label: string;
  km: number;
  trips: number;
  visible: boolean;
}

export type MapStyleId = "satellite-3d" | "satellite" | "dark" | "voyager";
export type ColorModeId = "rainbow" | "mode" | "sunset" | "ocean" | "cyber" | "gold";
export type AspectId = "9:16" | "16:9" | "1:1" | "4:5";
export type CurveStyleId = "smooth" | "straight" | "arc";
export type PacingStyleId = "balanced" | "uniform" | "highlights";
export type LabelDensityId = "minimal" | "balanced" | "detailed";
export type CounterFontId = "Inter" | "Outfit" | "JetBrains Mono";
export type TitleFontId = "Playfair Display" | "EB Garamond" | "Inter" | "Oswald";
export type ResolutionId = "720p" | "1080p";
export type ExportFormatId = "auto" | "mp4" | "webm";
export type QualityId = "draft" | "balanced" | "high" | "master";

export interface VideoSettings {
  // Simple
  title: string;
  subtitleMode: "auto-date" | "trips-and-range" | "custom";
  customSubtitle: string;
  durationSec: number; // 8..120
  aspect: AspectId;
  mapStyle: MapStyleId;
  colorMode: ColorModeId;
  dateFrom: string; // YYYY-MM-DD or ""
  dateTo: string; // YYYY-MM-DD or ""
  privacyEnabled: boolean;
  privacyRadiusKm: number; // 0..15

  // Quick toggles
  showKmCounter: boolean;
  showDateHeader: boolean;
  showTitle: boolean;
  showLegDelta: boolean;
  showLocations: boolean;
  showModePill: boolean;
  showProgressBar: boolean;
  showMilestones: boolean;

  // Advanced — Camera & Motion
  followZoomLocal: number; // 8..12
  followZoomLong: number; // 5..11
  finalRevealEnabled: boolean;
  zoomOutDuration: number; // 1.0..6.0
  holdDuration: number; // 0.5..8.0
  finaleDrift: boolean;
  finalZoomOffset: number; // -1.2..1.0
  cameraSmoothing: number; // 0.1..1.5
  pacingStyle: PacingStyleId;
  openingHold: number; // 0..1.5

  // Advanced — Routes & Dot
  activeLineWidth: number;
  completedLineWidth: number;
  glowIntensity: number; // 0..2
  completedOpacity: number; // 0.15..1
  finaleBloom: number; // 0..1
  curveStyle: CurveStyleId;
  corridorFan: boolean;
  corridorFanSpread: number; // 0.005..0.06
  dotSize: number; // 4..14
  dotHaloSize: number; // 14..54
  dotPulseSpeed: number; // 0..10
  showRippleRing: boolean;
  dotColorMode: "active" | "white" | "custom";
  dotCustomColor: string;
  legMergeKm: number; // 10..200
  filterGlitches: boolean;
  maxGlitchSpeedKmh: number;

  // Advanced — Map & Atmosphere
  hillshadeStrength: number; // 0..1.2
  oceanDarken: number; // 0..1
  landSaturation: number; // 0.5..1.8
  landBrightness: number; // 0.5..1.2
  vignetteTop: number; // 0..1
  vignetteBottom: number; // 0..1
  vignetteEdges: number; // 0..0.7
  showBorders: boolean;
  borderOpacity: number; // 0..0.8
  showAttribution: boolean;
  tileZoomBoost: 0 | 1;

  // Advanced — Typography & Labels
  counterFont: CounterFontId;
  counterSize: number; // 56..140
  titleFont: TitleFontId;
  titleSize: number; // 28..72
  labelDensity: LabelDensityId;
  showRegionLabels: boolean;
  regionLabelOpacity: number; // 0.1..1
  alwaysShowLocations: boolean;
  collisionAvoidance: boolean;
  customPalette: string[];

  // Advanced — Export
  exportFormat: ExportFormatId;
  resolution: ResolutionId;
  fps: 24 | 30 | 60;
  quality: QualityId;
}

export interface TimelineSourceMeta {
  fileName: string;
  format: "semanticSegments" | "semanticLocationHistory" | "records" | "project" | "demo" | "manual";
  rawPointsCount: number;
  rawActivitiesCount: number;
  minDate: string;
  maxDate: string;
  totalKm: number;
  glitchesRemoved: number;
  homeClusters: number;
  workClusters: number;
}

export interface RawDataset {
  meta: TimelineSourceMeta;
  points: RawEventPoint[];
  activities: ActivityRecord[];
  rawVisits: Array<{ lat: number; lng: number; name?: string; semanticType?: string; ts: number }>;
  rawFrequentPlaces: Array<{ lat: number; lng: number; label: string }>;
}

export interface CompiledTimeline {
  legs: TimedLeg[];
  totalKm: number;
  totalTrips: number;
  dateSpanLabel: string;
  tStart: number;
  tJourneyEnd: number;
  tZoomEnd: number;
  tTotal: number;
  bbox: [number, number, number, number]; // [minLat, maxLat, minLng, maxLng]
  cam: Array<[number, number, number]>; // [lat, lng, z] sampled at 30 Hz
  camFps: number;
  towns: Array<PlaceLabel & { resolvedTime: number }>;
  modeStats: ModeStat[];
  privacyMinDistKm: number | null;
}

export interface TimedLeg extends RouteLeg {
  t0: number;
  t1: number;
  k0: number;
  k1: number;
  resolvedColor: string;
}

export interface SavedProject {
  version: 1;
  savedAt: string;
  settings: VideoSettings;
  legs: RouteLeg[];
  labels: PlaceLabel[];
  privacyZones: PrivacyZone[];
  modeOverrides: ModeStat[];
  meta: TimelineSourceMeta;
}
