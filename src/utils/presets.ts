import {
  AspectId,
  ColorModeId,
  MapStyleId,
  QualityId,
  ResolutionId,
  SavedProject,
  VideoSettings,
} from "../types";

export const DEFAULT_RAINBOW_PALETTE = [
  "#FF6B6B",
  "#38BDF8",
  "#A78BFA",
  "#FBBF24",
  "#34D399",
  "#F472B6",
  "#22D3EE",
  "#FB923C",
  "#C084FC",
  "#2DD4BF",
  "#FB7185",
  "#FACC15",
  "#60A5FA",
  "#4ADE80",
];

export const COLOR_PALETTES: Record<Exclude<ColorModeId, "mode">, { label: string; colors: string[] }> = {
  rainbow: { label: "Rainbow Trips", colors: DEFAULT_RAINBOW_PALETTE },
  sunset: {
    label: "Sunset Warm",
    colors: ["#FF5F6D", "#FF8E53", "#FBBF24", "#FB7185", "#F97316", "#FDE047", "#E879F9"],
  },
  ocean: {
    label: "Ocean Cyan",
    colors: ["#22D3EE", "#38BDF8", "#2DD4BF", "#60A5FA", "#34D399", "#818CF8", "#06B6D4"],
  },
  cyber: {
    label: "Neon Cyber",
    colors: ["#F43F5E", "#A855F7", "#06B6D4", "#22C55E", "#EAB308", "#EC4899", "#3B82F6"],
  },
  gold: {
    label: "Editorial Gold",
    colors: ["#FDE68A", "#FBBF24", "#F59E0B", "#E2E8F0", "#FCA5A5", "#FCD34D"],
  },
};

export interface MapStyleSpec {
  id: MapStyleId;
  label: string;
  desc: string;
  swatch: string;
  tileUrl: string;
  hillshadeUrl?: string;
  attribution: string;
  isDarkBase: boolean;
  defaultLabelColor: string;
}

export const MAP_STYLES: Record<MapStyleId, MapStyleSpec> = {
  "satellite-3d": {
    id: "satellite-3d",
    label: "Satellite 3D",
    desc: "Esri imagery + hillshade",
    swatch: "linear-gradient(135deg, #062138 0%, #1d4d2c 55%, #8b6a3b 100%)",
    tileUrl: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    hillshadeUrl: "https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}",
    attribution: "Imagery: Esri, Maxar, Earthstar Geographics · Boundaries: OSM / GeoJSON",
    isDarkBase: true,
    defaultLabelColor: "#ffffff",
  },
  satellite: {
    id: "satellite",
    label: "Pure Satellite",
    desc: "Natural Esri mosaic",
    swatch: "linear-gradient(135deg, #0d3b66 0%, #2f6f3e 55%, #b38e5d 100%)",
    tileUrl: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Imagery: Esri, Maxar, Earthstar Geographics",
    isDarkBase: true,
    defaultLabelColor: "#ffffff",
  },
  dark: {
    id: "dark",
    label: "Dark Noir",
    desc: "Carto minimal obsidian",
    swatch: "linear-gradient(135deg, #090d14 0%, #1e293b 65%, #334155 100%)",
    tileUrl: "https://basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png",
    attribution: "Map: © CARTO, © OpenStreetMap contributors",
    isDarkBase: true,
    defaultLabelColor: "#f8fafc",
  },
  voyager: {
    id: "voyager",
    label: "Editorial Light",
    desc: "Carto warm atlas",
    swatch: "linear-gradient(135deg, #cbd5e1 0%, #e7e5d8 60%, #93c5fd 100%)",
    tileUrl: "https://basemaps.cartocdn.com/rastertiles/voyager_nolabels/{z}/{x}/{y}.png",
    attribution: "Map: © CARTO, © OpenStreetMap contributors",
    isDarkBase: false,
    defaultLabelColor: "#0f172a",
  },
};

export const ASPECT_SPECS: Record<
  AspectId,
  { label: string; sub: string; ratio: number; res: Record<ResolutionId, [number, number]> }
> = {
  "9:16": {
    label: "9:16",
    sub: "Reels / Shorts",
    ratio: 9 / 16,
    res: { "720p": [720, 1280], "1080p": [1080, 1920] },
  },
  "16:9": {
    label: "16:9",
    sub: "YouTube / Wide",
    ratio: 16 / 9,
    res: { "720p": [1280, 720], "1080p": [1920, 1080] },
  },
  "4:5": {
    label: "4:5",
    sub: "IG Feed",
    ratio: 4 / 5,
    res: { "720p": [720, 900], "1080p": [1080, 1350] },
  },
  "1:1": {
    label: "1:1",
    sub: "Square",
    ratio: 1,
    res: { "720p": [720, 720], "1080p": [1080, 1080] },
  },
};

export const QUALITY_BITRATES: Record<QualityId, { label: string; bps1080: number; bps720: number }> = {
  draft: { label: "Draft (Fast)", bps1080: 6_000_000, bps720: 3_500_000 },
  balanced: { label: "Balanced", bps1080: 12_000_000, bps720: 6_500_000 },
  high: { label: "High Quality", bps1080: 20_000_000, bps720: 11_000_000 },
  master: { label: "Master Archive", bps1080: 32_000_000, bps720: 16_000_000 },
};

export const DEFAULT_SETTINGS: VideoSettings = {
  title: "My Travel Timeline 2026",
  subtitleMode: "auto-date",
  customSubtitle: "",
  durationSec: 28,
  aspect: "9:16",
  mapStyle: "satellite-3d",
  colorMode: "rainbow",
  dateFrom: "",
  dateTo: "",
  privacyEnabled: true,
  privacyRadiusKm: 3.0,

  showKmCounter: true,
  showDateHeader: true,
  showTitle: true,
  showLegDelta: true,
  showLocations: true,
  showModePill: true,
  showProgressBar: true,
  showMilestones: true,

  followZoomLocal: 10.0,
  followZoomLong: 9.25,
  finalRevealEnabled: true,
  zoomOutDuration: 2.4,
  holdDuration: 2.8,
  finaleDrift: true,
  finalZoomOffset: 0,
  cameraSmoothing: 0.52,
  pacingStyle: "balanced",
  openingHold: 0.35,

  activeLineWidth: 4.6,
  completedLineWidth: 2.3,
  glowIntensity: 1.0,
  completedOpacity: 0.54,
  finaleBloom: 0.34,
  curveStyle: "smooth",
  corridorFan: true,
  corridorFanSpread: 0.018,
  dotSize: 7.8,
  dotHaloSize: 32,
  dotPulseSpeed: 5.2,
  showRippleRing: true,
  dotColorMode: "active",
  dotCustomColor: "#34D399",
  legMergeKm: 90,
  filterGlitches: true,
  maxGlitchSpeedKmh: 150,

  hillshadeStrength: 0.72,
  oceanDarken: 0.28,
  landSaturation: 1.24,
  landBrightness: 0.96,
  vignetteTop: 0.72,
  vignetteBottom: 0.76,
  vignetteEdges: 0.28,
  showBorders: true,
  borderOpacity: 0.26,
  showAttribution: true,
  tileZoomBoost: 0,

  counterFont: "Inter",
  counterSize: 102,
  titleFont: "Playfair Display",
  titleSize: 45,
  labelDensity: "detailed",
  showRegionLabels: true,
  regionLabelOpacity: 0.65,
  alwaysShowLocations: true,
  collisionAvoidance: true,
  customPalette: [...DEFAULT_RAINBOW_PALETTE],

  exportFormat: "auto",
  resolution: "1080p",
  fps: 30,
  quality: "high",
};

/** Loads the bundled, pre-masked privacy-safe demo project (./assets/demo_timeline.json). */
export async function loadDemoProject(): Promise<SavedProject> {
  const res = await fetch("./assets/demo_timeline.json");
  if (!res.ok) {
    throw new Error("Could not load bundled demo timeline (./assets/demo_timeline.json).");
  }
  return (await res.json()) as SavedProject;
}
