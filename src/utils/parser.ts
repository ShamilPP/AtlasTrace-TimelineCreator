import {
  ActivityRecord,
  CompiledTimeline,
  LatLng,
  ModeStat,
  PlaceLabel,
  PrivacyZone,
  RawDataset,
  RouteLeg,
  SavedProject,
  TimedLeg,
  TravelMode,
  VideoSettings,
} from "../types";
import {
  MODE_META,
  clamp,
  cumLengthKm,
  easeInOutCubic,
  formatDateRange,
  gaussianSmooth,
  greatCircleArc,
  haversineKm,
  mercatorWorldPx,
  normalizeMode,
  offsetCoordKm,
  parseLatLngString,
  polylineLengthKm,
  rdpSimplify,
  uid,
} from "./geo";
import { COLOR_PALETTES, DEFAULT_RAINBOW_PALETTE } from "./presets";

export type ParseResult =
  | { kind: "project"; project: SavedProject }
  | { kind: "dataset"; dataset: RawDataset; suggestedLabels: PlaceLabel[] };

function safeParseTime(raw: unknown): { ts: number; iso: string } | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const ms = raw > 1e12 ? raw : raw * 1000;
    return { ts: ms, iso: new Date(ms).toISOString() };
  }
  if (typeof raw === "string" && raw.trim()) {
    // Handle numeric timestampMs string
    if (/^\d{10,14}$/.test(raw.trim())) {
      const num = parseInt(raw.trim(), 10);
      const ms = num > 1e12 ? num : num * 1000;
      return { ts: ms, iso: new Date(ms).toISOString() };
    }
    const ts = Date.parse(raw);
    if (Number.isFinite(ts)) {
      return { ts, iso: raw };
    }
  }
  return null;
}

/** Universal parser for ALL Google Maps Timeline JSON exports + AtlasTrace saved project JSON */
export function parseTimelineJSON(rawText: string, fileName: string): ParseResult {
  const json = JSON.parse(rawText);
  if (!json || typeof json !== "object") {
    throw new Error("Invalid JSON file — expected an object from Google Maps Timeline export.");
  }

  // 1. Saved AtlasTrace Project JSON
  if (json.version === 1 && Array.isArray(json.legs) && json.settings) {
    return { kind: "project", project: json as SavedProject };
  }

  const points: RawDataset["points"] = [];
  const activities: ActivityRecord[] = [];
  const rawVisits: RawDataset["rawVisits"] = [];
  const rawFrequentPlaces: RawDataset["rawFrequentPlaces"] = [];
  let format: RawDataset["meta"]["format"] = "semanticSegments";

  // 2. Modern On-Device Google Maps Export (semanticSegments + rawSignals + userLocationProfile)
  if (Array.isArray(json.semanticSegments)) {
    format = "semanticSegments";
    const ulp = json.userLocationProfile;
    if (ulp && Array.isArray(ulp.frequentPlaces)) {
      for (const fp of ulp.frequentPlaces) {
        const lbl = String(fp?.label || "").toUpperCase();
        if (lbl === "HOME" || lbl === "WORK") {
          const ll = parseLatLngString(fp.placeLocation);
          if (ll) rawFrequentPlaces.push({ lat: ll[0], lng: ll[1], label: lbl });
        }
      }
    }

    for (const seg of json.semanticSegments) {
      if (!seg || typeof seg !== "object") continue;

      if (Array.isArray(seg.timelinePath)) {
        for (const p of seg.timelinePath) {
          const ll = parseLatLngString(p?.point);
          const tm = safeParseTime(p?.time ?? seg.startTime);
          if (ll && tm) points.push({ ts: tm.ts, iso: tm.iso, lat: ll[0], lng: ll[1] });
        }
      }

      if (seg.activity && typeof seg.activity === "object") {
        const a = seg.activity;
        const sTm = safeParseTime(seg.startTime);
        const eTm = safeParseTime(seg.endTime);
        const sLL = parseLatLngString(a.start);
        const eLL = parseLatLngString(a.end);
        const km = Math.max(0, Number(a.distanceMeters || 0) / 1000);
        const mode = normalizeMode(a.topCandidate?.type);
        if (sTm && eTm) {
          activities.push({
            tsStart: sTm.ts,
            tsEnd: eTm.ts,
            isoStart: sTm.iso,
            isoEnd: eTm.iso,
            km,
            mode,
            start: sLL ?? undefined,
            end: eLL ?? undefined,
          });
        }
        if (sLL && sTm) points.push({ ts: sTm.ts, iso: sTm.iso, lat: sLL[0], lng: sLL[1], mode });
        if (eLL && eTm) points.push({ ts: eTm.ts, iso: eTm.iso, lat: eLL[0], lng: eLL[1], mode });
      }

      if (seg.visit && typeof seg.visit === "object") {
        const tc = seg.visit.topCandidate;
        const ll = parseLatLngString(tc?.placeLocation);
        const sTm = safeParseTime(seg.startTime);
        if (ll && sTm) {
          const sem = String(tc?.semanticType || "UNKNOWN").toUpperCase();
          rawVisits.push({ lat: ll[0], lng: ll[1], semanticType: sem, ts: sTm.ts });
        }
      }
    }

    // Fallback to rawSignals if semanticSegments had few/no points
    if (points.length < 20 && Array.isArray(json.rawSignals)) {
      for (const rs of json.rawSignals) {
        const pos = rs?.position;
        if (!pos) continue;
        const ll = parseLatLngString(pos.LatLng ?? pos.latLng);
        const tm = safeParseTime(pos.timestamp);
        if (ll && tm) points.push({ ts: tm.ts, iso: tm.iso, lat: ll[0], lng: ll[1] });
      }
    }
  }
  // 3. Legacy Google Takeout Semantic Location History (timelineObjects)
  else if (Array.isArray(json.timelineObjects)) {
    format = "semanticLocationHistory";
    for (const obj of json.timelineObjects) {
      if (obj?.activitySegment) {
        const a = obj.activitySegment;
        const sLL = parseLatLngString(a.startLocation);
        const eLL = parseLatLngString(a.endLocation);
        const sTm = safeParseTime(a.duration?.startTimestamp ?? a.duration?.startTimestampMs);
        const eTm = safeParseTime(a.duration?.endTimestamp ?? a.duration?.endTimestampMs);
        const mode = normalizeMode(a.activityType);
        const km = Math.max(
          0,
          Number(a.distance || 0) / 1000 || (sLL && eLL ? haversineKm(sLL, eLL) : 0)
        );
        if (sTm && eTm) {
          activities.push({
            tsStart: sTm.ts,
            tsEnd: eTm.ts,
            isoStart: sTm.iso,
            isoEnd: eTm.iso,
            km,
            mode,
            start: sLL ?? undefined,
            end: eLL ?? undefined,
          });
        }
        if (sLL && sTm) points.push({ ts: sTm.ts, iso: sTm.iso, lat: sLL[0], lng: sLL[1], mode });
        if (Array.isArray(a.waypointPath?.waypoints) && sTm && eTm) {
          const wps = a.waypointPath.waypoints;
          wps.forEach((wp: Record<string, unknown>, idx: number) => {
            const ll = parseLatLngString({ latE7: wp.latE7, lngE7: wp.lngE7 });
            if (ll) {
              const frac = (idx + 1) / (wps.length + 1);
              const ts = sTm.ts + (eTm.ts - sTm.ts) * frac;
              points.push({ ts, iso: new Date(ts).toISOString(), lat: ll[0], lng: ll[1], mode });
            }
          });
        }
        if (eLL && eTm) points.push({ ts: eTm.ts, iso: eTm.iso, lat: eLL[0], lng: eLL[1], mode });
      }
      if (obj?.placeVisit) {
        const loc = obj.placeVisit.location;
        const ll = parseLatLngString(loc);
        const sTm = safeParseTime(obj.placeVisit.duration?.startTimestamp ?? obj.placeVisit.duration?.startTimestampMs);
        if (ll && sTm) {
          rawVisits.push({
            lat: ll[0],
            lng: ll[1],
            name: typeof loc?.name === "string" ? loc.name : undefined,
            semanticType: typeof loc?.semanticType === "string" ? loc.semanticType.toUpperCase() : "UNKNOWN",
            ts: sTm.ts,
          });
        }
      }
    }
  }
  // 4. Legacy Google Takeout Records.json ({ locations: [...] })
  else if (Array.isArray(json.locations)) {
    format = "records";
    for (const loc of json.locations) {
      const ll = parseLatLngString(loc);
      const tm = safeParseTime(loc?.timestamp ?? loc?.timestampMs);
      if (ll && tm) points.push({ ts: tm.ts, iso: tm.iso, lat: ll[0], lng: ll[1] });
    }
    points.sort((a, b) => a.ts - b.ts);
    // Derive synthetic activity distance from consecutive non-glitch moves
    for (let i = 1; i < points.length; i++) {
      const d = haversineKm([points[i - 1].lat, points[i - 1].lng], [points[i].lat, points[i].lng]);
      const dtH = (points[i].ts - points[i - 1].ts) / 3600000;
      if (d > 0.25 && dtH > 0 && d / dtH < 950) {
        activities.push({
          tsStart: points[i - 1].ts,
          tsEnd: points[i].ts,
          isoStart: points[i - 1].iso,
          isoEnd: points[i].iso,
          km: d,
          mode: d / dtH > 220 ? "FLYING" : d / dtH > 45 ? "IN_PASSENGER_VEHICLE" : "UNKNOWN",
          start: [points[i - 1].lat, points[i - 1].lng],
          end: [points[i].lat, points[i].lng],
        });
      }
    }
  } else if (Array.isArray(json)) {
    // Generic array of coordinate/date objects fallback
    format = "records";
    for (const item of json) {
      const ll = parseLatLngString(item);
      const tm = safeParseTime(item?.time ?? item?.timestamp ?? item?.date ?? Date.now());
      if (ll && tm) points.push({ ts: tm.ts, iso: tm.iso, lat: ll[0], lng: ll[1] });
    }
  } else {
    throw new Error(
      "Unrecognized Timeline JSON format. Supported: Google Maps Timeline.json (semanticSegments), Semantic Location History (timelineObjects), Records.json (locations), or an AtlasTrace project JSON."
    );
  }

  points.sort((a, b) => a.ts - b.ts);
  activities.sort((a, b) => a.tsStart - b.tsStart);

  if (points.length < 2) {
    throw new Error("This file doesn't contain enough GPS points to animate (found fewer than 2 coordinates).");
  }

  const minDate = points[0].iso.slice(0, 10);
  const maxDate = points[points.length - 1].iso.slice(0, 10);
  const totalKm = Math.round(activities.reduce((acc, a) => acc + a.km, 0));

  // Extract any named non-home/non-work places (from Semantic Location History) as initial labels
  const suggestedLabels: PlaceLabel[] = [];
  const seenNames = new Map<string, number>();
  for (const v of rawVisits) {
    if (!v.name) continue;
    const st = (v.semanticType || "").toUpperCase();
    if (st.includes("HOME") || st.includes("WORK")) continue;
    const key = v.name.trim().toLowerCase();
    seenNames.set(key, (seenNames.get(key) || 0) + 1);
  }
  const addedNames = new Set<string>();
  const candidates = rawVisits
    .filter((v) => v.name && !(v.semanticType || "").includes("HOME") && !(v.semanticType || "").includes("WORK"))
    .sort((a, b) => (seenNames.get(b.name!.trim().toLowerCase()) || 0) - (seenNames.get(a.name!.trim().toLowerCase()) || 0));
  for (const v of candidates) {
    const nm = v.name!.trim();
    if (addedNames.has(nm.toLowerCase()) || nm.length > 28) continue;
    if (suggestedLabels.some((l) => haversineKm([l.lat, l.lng], [v.lat, v.lng]) < 12)) continue;
    addedNames.add(nm.toLowerCase());
    suggestedLabels.push({
      id: uid("lbl"),
      name: nm,
      lat: v.lat,
      lng: v.lng,
      tier: suggestedLabels.length < 6 ? 1 : 2,
      appearTime: null,
      hidden: false,
    });
    if (suggestedLabels.length >= 24) break;
  }

  const homeClusters = rawFrequentPlaces.filter((p) => p.label === "HOME").length;
  const workClusters = rawFrequentPlaces.filter((p) => p.label === "WORK").length;

  return {
    kind: "dataset",
    dataset: {
      meta: {
        fileName,
        format,
        rawPointsCount: points.length,
        rawActivitiesCount: activities.length,
        minDate,
        maxDate,
        totalKm,
        glitchesRemoved: 0,
        homeClusters,
        workClusters,
      },
      points,
      activities,
      rawVisits,
      rawFrequentPlaces,
    },
    suggestedLabels,
  };
}

/** Auto-detect Home & Work privacy zones from raw dataset */
export function detectPrivacyZones(dataset: RawDataset, defaultRadiusKm = 3.0): PrivacyZone[] {
  const tagged: Array<{ lat: number; lng: number; kind: "HOME" | "WORK" }> = [];
  for (const fp of dataset.rawFrequentPlaces) {
    if (fp.label === "HOME" || fp.label === "WORK") {
      tagged.push({ lat: fp.lat, lng: fp.lng, kind: fp.label });
    }
  }
  for (const v of dataset.rawVisits) {
    const s = (v.semanticType || "").toUpperCase();
    if (s.includes("HOME")) tagged.push({ lat: v.lat, lng: v.lng, kind: "HOME" });
    else if (s.includes("WORK")) tagged.push({ lat: v.lat, lng: v.lng, kind: "WORK" });
  }

  const clusters: Array<{ kind: "HOME" | "WORK"; pts: LatLng[]; center: LatLng }> = [];
  for (const item of tagged) {
    const pt: LatLng = [item.lat, item.lng];
    const match = clusters.find((c) => c.kind === item.kind && haversineKm(pt, c.center) < 2.2);
    if (match) {
      match.pts.push(pt);
      const n = match.pts.length;
      match.center = [
        match.pts.reduce((s, p) => s + p[0], 0) / n,
        match.pts.reduce((s, p) => s + p[1], 0) / n,
      ];
    } else {
      clusters.push({ kind: item.kind, pts: [pt], center: pt });
    }
  }

  // Sort by frequency & cap to meaningful clusters
  clusters.sort((a, b) => b.pts.length - a.pts.length);
  let hIdx = 0;
  let wIdx = 0;
  return clusters.slice(0, 12).map((c, i) => {
    const idx = c.kind === "HOME" ? ++hIdx : ++wIdx;
    // Offset public anchor cleanly outside the privacy radius in a consistent bearing
    const anchor = offsetCoordKm(c.center, Math.max(defaultRadiusKm + 2.2, 5.2), 215 + i * 37);
    return {
      id: uid("pz"),
      label: `${c.kind === "HOME" ? "Home" : "Work"} #${idx}`,
      kind: c.kind,
      lat: c.center[0],
      lng: c.center[1],
      radiusKm: defaultRadiusKm,
      anchorLat: anchor[0],
      anchorLng: anchor[1],
      enabled: true,
      visitCount: c.pts.length,
    };
  });
}

export interface BuiltDatasetResult {
  legs: RouteLeg[];
  modeStats: ModeStat[];
  glitchesRemoved: number;
  totalKm: number;
  totalTrips: number;
  privacyCollapsed: boolean;
}

/** Auto-select ideal follow zooms from a dataset's geographic span (works city -> Kerala -> All-India -> Global!) */
export function recommendedZoomsForLegs(legs: RouteLeg[]): { followZoomLocal: number; followZoomLong: number } {
  if (legs.length === 0) return { followZoomLocal: 10.0, followZoomLong: 9.25 };
  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
  for (const lg of legs) {
    for (const p of lg.rawPts) {
      if (p[0] < minLat) minLat = p[0];
      if (p[0] > maxLat) maxLat = p[0];
      if (p[1] < minLng) minLng = p[1];
      if (p[1] > maxLng) maxLng = p[1];
    }
  }
  const span = Math.max(maxLat - minLat, maxLng - minLng);
  if (span < 0.45) return { followZoomLocal: 11.4, followZoomLong: 10.6 };
  if (span < 3.6) return { followZoomLocal: 10.0, followZoomLong: 9.25 };
  if (span < 10) return { followZoomLocal: 9.1, followZoomLong: 6.8 };
  if (span < 26) return { followZoomLocal: 8.6, followZoomLong: 5.5 }; // All-India scale (e.g. Kerala -> Delhi!)
  return { followZoomLocal: 7.2, followZoomLong: 2.9 }; // Multi-country / global flights!
}

/** Route long sparse coastal jumps in Kerala along the real rail/highway land corridor */
function fixKeralaCoastalSeaChords(pts: LatLng[], activeZones: PrivacyZone[]): LatLng[] {
  if (pts.length < 2) return pts;
  const RAIL_LAND: LatLng[] = [
    [9.98, 76.28],
    [10.11, 76.35],
    [10.31, 76.33],
    [10.52, 76.21],
    [10.76, 76.27],
    [10.84, 76.03],
    [10.92, 75.92],
    [11.18, 75.84],
    [11.25, 75.78],
    [11.44, 75.69],
    [11.60, 75.59],
  ];
  const approxCoastLng = (la: number) => {
    if (la >= 11.2) return 75.78 - (la - 11.2) * 0.48;
    if (la >= 10.6) return 76.02 - (la - 10.6) * 0.40;
    if (la >= 9.95) return 76.26 - (la - 9.95) * 0.37;
    return 76.50 - (la - 9.10) * 0.28;
  };
  const crossesSea = (a: LatLng, b: LatLng) => {
    if (Math.min(a[0], b[0]) < 8.7 || Math.max(a[0], b[0]) > 12.2) return false;
    if (Math.min(a[1], b[1]) < 75.1 || Math.max(a[1], b[1]) > 76.8) return false;
    for (const frac of [0.25, 0.5, 0.75]) {
      const la = a[0] + (b[0] - a[0]) * frac;
      const lo = a[1] + (b[1] - a[1]) * frac;
      if (lo < approxCoastLng(la) - 0.015) return true;
    }
    return false;
  };

  const out: LatLng[] = [pts[0]];
  for (let j = 1; j < pts.length; j++) {
    const a = out[out.length - 1];
    const b = pts[j];
    const d = haversineKm(a, b);
    if (d > 50 && d < 420 && crossesSea(a, b) && Math.abs(b[0] - a[0]) > 0.35) {
      const loLat = Math.min(a[0], b[0]);
      const hiLat = Math.max(a[0], b[0]);
      const mids = RAIL_LAND.filter((w) => w[0] > loLat + 0.08 && w[0] < hiLat - 0.08);
      if (b[0] < a[0]) mids.reverse();
      for (const w of mids) {
        if (activeZones.every((z) => haversineKm(w, [z.lat, z.lng]) >= Math.max(2.2, z.radiusKm * 0.8))) {
          out.push([w[0], w[1]]);
        }
      }
    }
    out.push(b);
  }
  return out;
}

/** Build editable RouteLegs from raw dataset applying date filter, glitch filter, privacy masking, and chapter merging */
export function buildLegsFromDataset(
  dataset: RawDataset,
  privacyZones: PrivacyZone[],
  settings: VideoSettings
): BuiltDatasetResult {
  const fromTs = settings.dateFrom ? Date.parse(`${settings.dateFrom}T00:00:00`) : -Infinity;
  const toTs = settings.dateTo ? Date.parse(`${settings.dateTo}T23:59:59.999`) : Infinity;

  const filteredPts = dataset.points.filter((p) => p.ts >= fromTs && p.ts <= toTs);
  const filteredActs = dataset.activities.filter((a) => a.tsStart >= fromTs && a.tsStart <= toTs);

  // Use entire dataset if date filter yielded nothing
  const ptsSrc = filteredPts.length >= 2 ? filteredPts : dataset.points;
  const actsSrc = filteredActs.length >= 1 ? filteredActs : dataset.activities;

  // Glitch filter (remove impossible cell-tower ping-pongs)
  let glitchesRemoved = 0;
  const cleanPts: RawDataset["points"] = [];
  for (const p of ptsSrc) {
    if (settings.filterGlitches && cleanPts.length > 0) {
      const prev = cleanPts[cleanPts.length - 1];
      const dtH = (p.ts - prev.ts) / 3600000;
      const d = haversineKm([prev.lat, prev.lng], [p.lat, p.lng]);
      if (d > 15 && dtH > 0 && dtH < 0.85 && d / dtH > settings.maxGlitchSpeedKmh) {
        glitchesRemoved++;
        continue;
      }
    }
    cleanPts.push(p);
  }

  // Build cumulative activity distance prefix for exact km counter sync
  const sortedActs = actsSrc.slice().sort((a, b) => a.tsStart - b.tsStart);
  const actPrefix = [0];
  const actStarts: number[] = [];
  const modeTotals = new Map<TravelMode, { km: number; trips: number }>();
  for (const a of sortedActs) {
    actStarts.push(a.tsStart);
    actPrefix.push(actPrefix[actPrefix.length - 1] + a.km);
    const prev = modeTotals.get(a.mode) || { km: 0, trips: 0 };
    modeTotals.set(a.mode, { km: prev.km + a.km, trips: prev.trips + 1 });
  }
  const totalActKm = actPrefix[actPrefix.length - 1] || 0;

  const cumKmAt = (ts: number): number => {
    let lo = 0;
    let hi = actStarts.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (actStarts[mid] <= ts) lo = mid + 1;
      else hi = mid;
    }
    if (lo === 0) return 0;
    if (lo > sortedActs.length) return totalActKm;
    const act = sortedActs[lo - 1];
    if (act.tsEnd > act.tsStart && ts < act.tsEnd) {
      return actPrefix[lo - 1] + act.km * ((ts - act.tsStart) / (act.tsEnd - act.tsStart));
    }
    return actPrefix[lo];
  };

  const dominantModeIn = (t0: number, t1: number): TravelMode => {
    const counts = new Map<TravelMode, number>();
    for (const a of sortedActs) {
      if (a.tsEnd < t0) continue;
      if (a.tsStart > t1) break;
      counts.set(a.mode, (counts.get(a.mode) || 0) + a.km);
    }
    let best: TravelMode = "UNKNOWN";
    let bestKm = -1;
    for (const [m, km] of counts.entries()) {
      if (km > bestKm) {
        bestKm = km;
        best = m;
      }
    }
    return best;
  };

  // Mask points inside enabled privacy zones -> broad area public anchor (never cuts!)
  const activeZones = settings.privacyEnabled
    ? privacyZones.filter((z) => z.enabled && (z.radiusKm > 0 || settings.privacyRadiusKm > 0))
    : [];

  const maskPt = (lat: number, lng: number): { pt: LatLng; hubId: string | null } => {
    for (const z of activeZones) {
      const rad = Math.max(0.1, settings.privacyRadiusKm || z.radiusKm);
      if (haversineKm([lat, lng], [z.lat, z.lng]) < rad) {
        return { pt: [z.anchorLat, z.anchorLng], hubId: z.id };
      }
    }
    return { pt: [lat, lng], hubId: null };
  };

  // Collapse identical consecutive points
  const stream: Array<{ ts: number; iso: string; lat: number; lng: number; hubId: string | null }> = [];
  let maskedCount = 0;
  for (const p of cleanPts) {
    const m = maskPt(p.lat, p.lng);
    if (m.hubId !== null) maskedCount++;
    if (stream.length > 0) {
      const prev = stream[stream.length - 1];
      if (haversineKm([prev.lat, prev.lng], m.pt) < 0.25) {
        if (m.hubId !== null && prev.hubId === m.hubId && stream.length >= 2 && stream[stream.length - 2].hubId === m.hubId) {
          stream[stream.length - 1] = { ts: p.ts, iso: p.iso, lat: m.pt[0], lng: m.pt[1], hubId: m.hubId };
          continue;
        }
        if (m.hubId === null && prev.hubId === null) continue;
      }
    }
    stream.push({ ts: p.ts, iso: p.iso, lat: m.pt[0], lng: m.pt[1], hubId: m.hubId });
  }

  // Split stream into distinct visual chapters
  const rawLegs: Array<typeof stream> = [];
  let cur: typeof stream = [];
  const mergeKm = Math.max(20, settings.legMergeKm);

  for (const item of stream) {
    if (cur.length === 0) {
      cur.push(item);
      continue;
    }
    const prev = cur[cur.length - 1];
    const start = cur[0];
    const curDk = cumKmAt(prev.ts) - cumKmAt(start.ts);
    const maxDev = cur.reduce((mx, pt) => Math.max(mx, haversineKm([start.lat, start.lng], [pt.lat, pt.lng])), 0);
    const returnedToHub = item.hubId !== null && prev.hubId !== item.hubId && maxDev >= 10;
    const monthRoll = cur.length >= 4 && item.iso.slice(0, 7) !== start.iso.slice(0, 7) && item.hubId !== null;
    const hitChunk = cur.length >= 3 && maxDev >= 24 && item.hubId !== null && curDk >= mergeKm * 0.7;

    if (returnedToHub || monthRoll || hitChunk) {
      cur.push(item);
      rawLegs.push(cur);
      cur = [item];
      continue;
    }
    cur.push(item);
    // Split giant pure-open-road datasets (e.g., Records.json with no HW hub) by distance chunks
    if (curDk >= mergeKm * 2.2 && cur.length >= 8) {
      rawLegs.push(cur);
      cur = [item];
    }
  }
  if (cur.length >= 2) rawLegs.push(cur);

  // Merge small consecutive local legs in the same month so +km counter stays silky & legible
  const merged: Array<typeof stream> = [];
  for (const lg of rawLegs) {
    const start = lg[0];
    const pathKm = polylineLengthKm(lg.map((p) => [p.lat, p.lng]));
    const span = lg.reduce((mx, pt) => Math.max(mx, haversineKm([start.lat, start.lng], [pt.lat, pt.lng])), 0);
    const dk = Math.max(0, cumKmAt(lg[lg.length - 1].ts) - cumKmAt(start.ts));
    if (pathKm < 1.2 && dk < 4 && rawLegs.length > 5) continue;

    const isBig = span >= 34 || pathKm >= 85 || dk >= mergeKm * 1.15;
    if (merged.length > 0 && !isBig) {
      const prev = merged[merged.length - 1];
      const pStart = prev[0];
      const prevSpan = prev.reduce((mx, pt) => Math.max(mx, haversineKm([pStart.lat, pStart.lng], [pt.lat, pt.lng])), 0);
      const prevDk = cumKmAt(prev[prev.length - 1].ts) - cumKmAt(pStart.ts);
      if (prevSpan < 34 && prevDk < mergeKm * 1.4 && lg[0].iso.slice(0, 7) === pStart.iso.slice(0, 7)) {
        prev.push(...lg.slice(1));
        continue;
      }
    }
    merged.push(lg);
  }

  // Fallback if everything was ultra-short
  const finalRaw = merged.length > 0 ? merged : rawLegs.slice(0, 1);

  const legs: RouteLeg[] = [];
  const palette = settings.customPalette.length ? settings.customPalette : DEFAULT_RAINBOW_PALETTE;
  const fallbackScale = totalActKm > 0 ? totalActKm : finalRaw.reduce((s, lg) => s + polylineLengthKm(lg.map((p) => [p.lat, p.lng])), 0);
  void fallbackScale;

  // Determine overall bbox to scale RDP tolerance gracefully (works from city-scale to global flights!)
  const allLats = stream.map((p) => p.lat);
  const allLngs = stream.map((p) => p.lng);
  const degSpan = Math.max(
    (Math.max(...allLats) - Math.min(...allLats)) || 0.5,
    (Math.max(...allLngs) - Math.min(...allLngs)) || 0.5
  );
  const rdpEps = clamp(degSpan * 0.004, 0.003, 0.12);

  // Track previous distance to ensure continuity across legs
  let prevK1 = 0;
  for (let i = 0; i < finalRaw.length; i++) {
    const grp = finalRaw[i];
    const t0 = grp[0].ts;
    const t1 = grp[grp.length - 1].ts;
    const ptsFull: LatLng[] = grp.map((p) => [p.lat, p.lng]);
    let simp = rdpSimplify(ptsFull, rdpEps);
    if (simp.length < 2) simp = [ptsFull[0], ptsFull[ptsFull.length - 1]];
    if (legs.length > 0) {
      const prevEnd = legs[legs.length - 1].rawPts[legs[legs.length - 1].rawPts.length - 1];
      if (haversineKm(prevEnd, simp[0]) > 0.3) {
        simp.unshift([prevEnd[0], prevEnd[1]]);
      }
    }
    simp = fixKeralaCoastalSeaChords(simp, activeZones);
    const mode = dominantModeIn(t0, t1);
    const k1Target = i === finalRaw.length - 1 ? totalActKm : Math.max(prevK1, cumKmAt(t1));
    const distKm = Math.max(0, k1Target - prevK1);
    prevK1 = k1Target;

    const cg = cumLengthKm(simp);
    const gkm = cg[cg.length - 1] || 0;
    const span = simp.reduce((mx, p) => Math.max(mx, haversineKm(simp[0], p)), 0);

    // Flag repeated corridor hops (e.g., commute between top 2 clusters) for braided fanning
    const isCorridor = simp.length >= 2 && span > 45 && haversineKm(simp[0], simp[simp.length - 1]) > 40;
    const isMilestone = i > 0 && (span >= degSpan * 55 || (dataset.meta.format === "demo" && (i === 8 || i === 15 || i === 20 || i === 25)));

    legs.push({
      id: uid("leg"),
      isoStart: grp[0].iso.slice(0, 10),
      isoEnd: grp[grp.length - 1].iso.slice(0, 10),
      rawPts: simp,
      pts: simp,
      cumGeom: cg,
      geomKm: gkm,
      distanceKm: Math.round(distKm * 10) / 10,
      mode,
      color: palette[i % palette.length],
      tag: "",
      isMilestone,
      pacingWeight: isMilestone ? 1.9 : gkm > 120 ? 1.25 : 1.0,
      hidden: false,
      isCorridor,
    });
  }

  // Flag top 3 farthest excursion legs from centroid as automatic milestone highlights
  if (legs.length >= 6) {
    const cLat = allLats.reduce((a, b) => a + b, 0) / allLats.length;
    const cLng = allLngs.reduce((a, b) => a + b, 0) / allLngs.length;
    const ranked = legs
      .map((l, idx) => ({
        idx,
        far: l.rawPts.reduce((mx, p) => Math.max(mx, haversineKm([cLat, cLng], p)), 0),
      }))
      .sort((a, b) => b.far - a.far);
    for (let r = 0; r < Math.min(3, ranked.length); r++) {
      if (ranked[r].far > 35) {
        legs[ranked[r].idx].isMilestone = true;
        legs[ranked[r].idx].pacingWeight = Math.max(legs[ranked[r].idx].pacingWeight, 2.0);
      }
    }
  }

  const modeStats: ModeStat[] = Array.from(modeTotals.entries())
    .map(([mode, info]) => ({
      mode,
      label: MODE_META[mode].short,
      km: Math.round(info.km),
      trips: info.trips,
      visible: info.km >= 20 && mode !== "UNKNOWN",
    }))
    .sort((a, b) => b.km - a.km);

  // Ensure demo / sparse datasets always get readable total km even if no activity records existed
  const finalTotalKm = Math.round(legs.reduce((s, l) => s + l.distanceKm, 0)) || Math.round(totalActKm);
  const maxGeom = legs.reduce((m, l) => Math.max(m, l.geomKm), 0);
  const privacyCollapsed =
    activeZones.length > 0 && cleanPts.length >= 10 && maskedCount / cleanPts.length > 0.9 && maxGeom < 1.5;

  return {
    legs,
    modeStats,
    glitchesRemoved,
    totalKm: finalTotalKm,
    totalTrips: sortedActs.length || legs.length,
    privacyCollapsed,
  };
}

/** Resolve palette color for a leg based on current settings */
export function resolveLegColor(leg: RouteLeg, index: number, settings: VideoSettings): string {
  if (leg.customColor) return leg.customColor;
  if (settings.colorMode === "mode") return MODE_META[leg.mode]?.color || "#38BDF8";
  const list =
    settings.colorMode === "rainbow"
      ? settings.customPalette.length
        ? settings.customPalette
        : DEFAULT_RAINBOW_PALETTE
      : COLOR_PALETTES[settings.colorMode].colors;
  return list[index % list.length];
}

/** Compile editable legs + labels + settings into a continuous deterministic playback timeline */
export function compileTimeline(
  legs: RouteLeg[],
  labels: PlaceLabel[],
  privacyZones: PrivacyZone[],
  modeOverrides: ModeStat[],
  totalTripsRaw: number,
  settings: VideoSettings
): CompiledTimeline {
  const visibleLegs = legs.filter((l) => !l.hidden && l.rawPts.length >= 2);
  const tTotal = clamp(settings.durationSec, 8, 120);
  const tStart = Math.min(settings.openingHold, tTotal * 0.12);
  const zoomDur = settings.finalRevealEnabled ? clamp(settings.zoomOutDuration, 0.8, tTotal * 0.35) : 0;
  const holdDur = settings.finalRevealEnabled ? clamp(settings.holdDuration, 0.4, tTotal * 0.4) : 0;
  const tJourneyEnd = Math.max(tStart + 3, tTotal - zoomDur - holdDur);
  const tZoomEnd = settings.finalRevealEnabled ? tJourneyEnd + zoomDur : tTotal;

  // If no legs exist (blank project before user adds trips), return empty centered canvas on Kerala/World
  if (visibleLegs.length === 0) {
    return {
      legs: [],
      totalKm: 0,
      totalTrips: 0,
      dateSpanLabel: "Empty Timeline",
      tStart,
      tJourneyEnd,
      tZoomEnd,
      tTotal,
      bbox: [9.5, 11.5, 75.5, 77.0],
      cam: [[10.5, 76.25, 8.2]],
      camFps: 30,
      towns: labels.map((l) => ({ ...l, resolvedTime: 0 })),
      modeStats: modeOverrides,
      privacyMinDistKm: null,
    };
  }

  // Apply curve style + braided lateral fanning for repeated corridor trips
  const corridorSlots = [0, 0.4, -0.4, 0.72, -0.72, 0.22, -0.22, 0.95, -0.95, 0.56, -0.56, 1.1, -1.1];
  let corridorCounter = 0;

  const timed: TimedLeg[] = [];
  let runningKm = 0;

  for (let i = 0; i < visibleLegs.length; i++) {
    const src = visibleLegs[i];
    let pts: LatLng[] = src.rawPts.map((p) => [p[0], p[1]]);

    // Ensure seamless continuity: no cuts, no jumps!
    if (timed.length > 0) {
      const prevEnd = timed[timed.length - 1].pts[timed[timed.length - 1].pts.length - 1];
      if (haversineKm(prevEnd, pts[0]) > 0.4) {
        pts.unshift([prevEnd[0], prevEnd[1]]);
      }
    }

    // Apply curve mode — also auto-arc ultra-long domestic/international flights (>450 km 2-point chords)
    if (settings.curveStyle === "straight" && pts.length > 2) {
      pts = [pts[0], pts[pts.length - 1]];
    } else if (settings.curveStyle === "arc") {
      pts = greatCircleArc(pts[0], pts[pts.length - 1], 24);
    } else if (pts.length === 2 && haversineKm(pts[0], pts[1]) > 450) {
      pts = greatCircleArc(pts[0], pts[1], 26);
    }

    // Braided corridor fanning so repeated commutes fan into a jewel rainbow ribbon!
    if (settings.corridorFan && (src.isCorridor || src.geomKm > 60) && pts.length >= 3) {
      const slot = corridorSlots[corridorCounter % corridorSlots.length];
      corridorCounter++;
      const amp = slot * settings.corridorFanSpread;
      if (Math.abs(amp) > 1e-4) {
        const cgTmp = cumLengthKm(pts);
        const tot = cgTmp[cgTmp.length - 1] || 1;
        const dx = pts[pts.length - 1][1] - pts[0][1];
        const dy = pts[pts.length - 1][0] - pts[0][0];
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        for (let j = 1; j < pts.length - 1; j++) {
          const u = cgTmp[j] / tot;
          const off = Math.sin(Math.PI * u) * amp;
          pts[j] = [pts[j][0] + ny * off, pts[j][1] + nx * off];
        }
      }
    }

    const cg = cumLengthKm(pts);
    const gkm = cg[cg.length - 1] || 0;
    const dk = Math.max(0, src.distanceKm);
    const k0 = runningKm;
    runningKm += dk;
    const k1 = runningKm;

    timed.push({
      ...src,
      pts,
      cumGeom: cg,
      geomKm: gkm,
      t0: 0,
      t1: 0,
      k0,
      k1,
      resolvedColor: resolveLegColor(src, i, settings),
    });
  }

  // Distribute leg times smoothly across [tStart .. tJourneyEnd]
  const weights = timed.map((lg) => {
    const geom = Math.max(12, lg.geomKm);
    if (settings.pacingStyle === "uniform") return Math.max(1, lg.distanceKm || geom);
    if (settings.pacingStyle === "highlights") {
      return Math.pow(geom, 0.65) * (lg.isMilestone ? 2.6 : 0.85) * clamp(lg.pacingWeight, 0.3, 4);
    }
    // balanced
    return Math.pow(geom, 0.72) * (lg.isMilestone ? 1.8 : 1.0) * clamp(lg.pacingWeight, 0.3, 4);
  });
  const wSum = weights.reduce((a, b) => a + b, 0) || 1;
  let curT = tStart;
  for (let i = 0; i < timed.length; i++) {
    const dt = (tJourneyEnd - tStart) * (weights[i] / wSum);
    timed[i].t0 = curT;
    timed[i].t1 = curT + dt;
    curT += dt;
  }

  // Resolve town/label first-visit appearance times
  const towns = labels
    .filter((l) => !l.hidden)
    .map((l) => {
      if (l.appearTime !== null) return { ...l, resolvedTime: l.appearTime };
      if (l.tier === 4) return { ...l, resolvedTime: 0 };
      let firstT = 0;
      let found = false;
      for (const lg of timed) {
        for (let j = 0; j < lg.pts.length; j++) {
          if (haversineKm(lg.pts[j], [l.lat, l.lng]) < 22) {
            const frac = lg.geomKm > 0 ? lg.cumGeom[j] / lg.geomKm : 0;
            firstT = lg.t0 + frac * (lg.t1 - lg.t0);
            found = true;
            break;
          }
        }
        if (found) break;
      }
      return { ...l, resolvedTime: found ? firstT : tJourneyEnd + 0.1 };
    });

  // Compute bounding box
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  for (const lg of timed) {
    for (const p of lg.pts) {
      if (p[0] < minLat) minLat = p[0];
      if (p[0] > maxLat) maxLat = p[0];
      if (p[1] < minLng) minLng = p[1];
      if (p[1] > maxLng) maxLng = p[1];
    }
  }
  const bbox: [number, number, number, number] = [minLat, maxLat, minLng, maxLng];

  // Privacy distance audit (only checks enabled zones)
  let privacyMinDistKm: number | null = null;
  const enZones = settings.privacyEnabled ? privacyZones.filter((z) => z.enabled) : [];
  if (enZones.length > 0) {
    let mn = Infinity;
    for (const lg of timed) {
      for (const p of lg.rawPts) {
        for (const z of enZones) {
          const d = haversineKm(p, [z.lat, z.lng]);
          if (d < mn) mn = d;
        }
      }
    }
    if (Number.isFinite(mn)) privacyMinDistKm = Math.round(mn * 10) / 10;
  }

  // Compute final reveal framing fitting bbox cleanly inside target aspect ratio!
  const aspectRatio =
    settings.aspect === "9:16" ? 9 / 16 : settings.aspect === "16:9" ? 16 / 9 : settings.aspect === "4:5" ? 4 / 5 : 1;
  const refW = aspectRatio >= 1 ? 1920 : 1080;
  const refH = Math.round(refW / aspectRatio);
  const availW = refW * 0.80;
  const availH = refH * (settings.aspect === "16:9" ? 0.60 : 0.62);

  const [wx0, wy1] = mercatorWorldPx(minLat, minLng, 0);
  const [wx1, wy0] = mercatorWorldPx(maxLat, maxLng, 0);
  const dx = Math.max(1e-4, wx1 - wx0);
  const dy = Math.max(1e-4, wy1 - wy0);
  const zFitW = Math.log2(availW / dx);
  const zFitH = Math.log2(availH / dy);
  const finalZ = clamp(Math.min(zFitW, zFitH) - 0.22 + settings.finalZoomOffset, 1.5, 13.0);

  // Offset final center slightly north so map sits centered comfortably BELOW header counter (identical to master MP4!)
  const spanLatDeg = Math.max(0.2, maxLat - minLat);
  const finalLat = (minLat + maxLat) / 2 + spanLatDeg * (settings.aspect === "16:9" ? 0.12 : 0.088);
  const finalLng = (minLng + maxLng) / 2;

  // Dot helper
  const dotAt = (t: number): { pt: LatLng; leg: TimedLeg } => {
    if (t <= timed[0].t0) return { pt: timed[0].pts[0], leg: timed[0] };
    const last = timed[timed.length - 1];
    if (t >= last.t1) return { pt: last.pts[last.pts.length - 1], leg: last };
    let lo = 0;
    let hi = timed.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const lg = timed[mid];
      if (t < lg.t0) hi = mid - 1;
      else if (t > lg.t1) lo = mid + 1;
      else {
        const u = clamp((t - lg.t0) / Math.max(1e-6, lg.t1 - lg.t0), 0, 1);
        const target = u * lg.geomKm;
        let j = 1;
        while (j < lg.cumGeom.length && lg.cumGeom[j] < target) j++;
        if (j >= lg.cumGeom.length) j = lg.cumGeom.length - 1;
        const d0 = lg.cumGeom[j - 1];
        const d1 = lg.cumGeom[j];
        const f = d1 > d0 ? (target - d0) / (d1 - d0) : 0;
        const p0 = lg.pts[j - 1];
        const p1 = lg.pts[j];
        return { pt: [p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f], leg: lg };
      }
    }
    return { pt: last.pts[last.pts.length - 1], leg: last };
  };

  // Smooth Gaussian-filtered follow camera at 30 Hz (always closer than finalZ if finalRevealEnabled!)
  const camFps = 30;
  const N = Math.ceil(tTotal * camFps) + 1;
  const rawLat: number[] = [];
  const rawLng: number[] = [];
  const rawZ: number[] = [];
  const maxFollowBase = Math.max(finalZ + 0.35, settings.followZoomLocal);
  // Allow long cross-country hops (e.g. Kerala -> Delhi) to pull back even wider than normal followZoomLong!
  const longFollowBase = Math.max(finalZ + 0.08, Math.min(settings.followZoomLong, settings.followZoomLocal));

  for (let i = 0; i < N; i++) {
    const t = i / camFps;
    const { pt, leg } = dotAt(t);
    let zTarget = maxFollowBase;
    if (leg.geomKm > 1200) {
      zTarget = clamp(Math.max(finalZ + 0.35, longFollowBase), 2.5, Math.max(finalZ + 0.45, 5.8));
    } else if (leg.geomKm > 450) {
      zTarget = clamp(Math.max(finalZ + 0.45, longFollowBase), 3.2, Math.max(finalZ + 0.65, 6.4));
    } else if (leg.isMilestone || leg.geomKm > 110) {
      zTarget = Math.max(finalZ + 0.25, longFollowBase);
    } else if (leg.geomKm > 55) {
      zTarget = Math.max(finalZ + 0.35, (maxFollowBase + longFollowBase) / 2);
    }
    // Slight north offset keeps dot comfortably below header HUD
    const latOff = (180 / Math.pow(2, zTarget)) * (settings.aspect === "16:9" ? 0.14 : 0.22);
    rawLat.push(pt[0] + latOff);
    rawLng.push(pt[1]);
    rawZ.push(clamp(zTarget, 1.8, 14.0));
  }

  const sigma = clamp(settings.cameraSmoothing * 26, 2, 42);
  const smLat = gaussianSmooth(rawLat, sigma);
  const smLng = gaussianSmooth(rawLng, sigma);
  const smZ = gaussianSmooth(rawZ, sigma * 1.4);

  const cam: Array<[number, number, number]> = [];
  for (let i = 0; i < N; i++) {
    const t = i / camFps;
    if (!settings.finalRevealEnabled || t <= tJourneyEnd) {
      cam.push([smLat[i], smLng[i], smZ[i]]);
    } else if (t <= tZoomEnd) {
      const e = easeInOutCubic((t - tJourneyEnd) / Math.max(0.01, tZoomEnd - tJourneyEnd));
      cam.push([
        smLat[i] + (finalLat - smLat[i]) * e,
        smLng[i] + (finalLng - smLng[i]) * e,
        smZ[i] + (finalZ - smZ[i]) * e,
      ]);
    } else {
      const u = (t - tZoomEnd) / Math.max(0.01, tTotal - tZoomEnd);
      const drift = settings.finaleDrift ? 0.05 * easeInOutCubic(u) : 0;
      cam.push([finalLat, finalLng, finalZ - drift]);
    }
  }

  const dateSpanLabel = formatDateRange(timed[0].isoStart, timed[timed.length - 1].isoEnd);

  return {
    legs: timed,
    totalKm: Math.round(runningKm),
    totalTrips: totalTripsRaw,
    dateSpanLabel,
    tStart,
    tJourneyEnd,
    tZoomEnd,
    tTotal,
    bbox,
    cam,
    camFps,
    towns,
    modeStats: modeOverrides,
    privacyMinDistKm,
  };
}
