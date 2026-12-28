import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import { LatLng, PlaceLabel, PrivacyZone, RouteLeg } from "../types";
import { haversineKm, rdpSimplify, uid } from "./geo";

export interface BorderData {
  countries: LatLng[][];
  districts: LatLng[][];
  loadedKey: string;
}

const WORLD_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
const KERALA_URL = "https://raw.githubusercontent.com/geohacker/kerala/master/geojsons/district.geojson";
const INDIA_STATES_URL = "https://raw.githubusercontent.com/udit-001/india-maps-data/main/geojson/india.geojson";

let cachedBorders: BorderData | null = null;
let cachedKerala = false;
let cachedIndia = false;
let loadingPromise: Promise<BorderData> | null = null;

function extractGeoJSONRings(geom: GeoJSON.Geometry, epsDeg: number, bbox?: [number, number, number, number]): LatLng[][] {
  const rings: LatLng[][] = [];
  const polys =
    geom.type === "Polygon"
      ? [geom.coordinates]
      : geom.type === "MultiPolygon"
        ? geom.coordinates
        : [];
  for (const poly of polys) {
    if (!poly || !poly[0]) continue;
    const pts: LatLng[] = poly[0].map((c) => [c[1], c[0]]);
    if (bbox) {
      const outside = pts.every((p) => p[0] < bbox[0] || p[0] > bbox[1] || p[1] < bbox[2] || p[1] > bbox[3]);
      if (outside) continue;
    }
    const simp = rdpSimplify(pts, epsDeg);
    if (simp.length >= 3) rings.push(simp);
  }
  return rings;
}

/** Load lightweight CORS-clean world country borders + Kerala/India regional borders when relevant */
export async function loadBordersForBbox(bbox: [number, number, number, number]): Promise<BorderData> {
  const inIndia = bbox[1] >= 6 && bbox[0] <= 37 && bbox[3] >= 67 && bbox[2] <= 98;
  const inKerala = bbox[1] >= 8 && bbox[0] <= 13 && bbox[3] >= 74 && bbox[2] <= 78.5;

  if (cachedBorders && (!inKerala || cachedKerala) && (!inIndia || cachedIndia)) {
    return cachedBorders;
  }
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const out: BorderData = cachedBorders || { countries: [], districts: [], loadedKey: "" };

    // World countries TopoJSON (~100 KB, fast CDN, CORS *)
    if (out.countries.length === 0) {
      try {
        const res = await fetch(WORLD_URL);
        if (res.ok) {
          const topo = (await res.json()) as Topology<{ countries: GeometryCollection }>;
          const fc = feature(topo, topo.objects.countries);
          for (const f of fc.features) {
            if (f.geometry) {
              out.countries.push(...extractGeoJSONRings(f.geometry, 0.08));
            }
          }
        }
      } catch {
        // graceful offline fallback
      }
    }

    // Kerala districts GeoJSON when inside South India
    if (inKerala && !cachedKerala) {
      cachedKerala = true;
      try {
        const res = await fetch(KERALA_URL);
        if (res.ok) {
          const gj = (await res.json()) as GeoJSON.FeatureCollection;
          for (const f of gj.features) {
            if (f.geometry) {
              out.districts.push(...extractGeoJSONRings(f.geometry, 0.006));
            }
          }
        }
      } catch {
        // ignore
      }
    }

    // India state outlines when inside India (adds crisp Tamil Nadu / Karnataka / Maharashtra borders!)
    if (inIndia && !cachedIndia) {
      cachedIndia = true;
      try {
        const res = await fetch(INDIA_STATES_URL);
        if (res.ok) {
          const gj = (await res.json()) as GeoJSON.FeatureCollection;
          for (const f of gj.features) {
            if (f.geometry) {
              out.countries.push(...extractGeoJSONRings(f.geometry, 0.015, [6, 37, 67, 98]));
            }
          }
        }
      } catch {
        // ignore
      }
    }

    out.loadedKey = `${out.countries.length}_${out.districts.length}`;
    cachedBorders = out;
    loadingPromise = null;
    return out;
  })();

  return loadingPromise;
}

/**
 * Privacy-safe reverse geocoding:
 * - ONLY sends coarse 0.1° (~11 km) rounded coordinates!
 * - Skips any cell within privacy radius of Home/Work zones!
 * - Respects Nominatim rate limit with sequential polite pacing + abort support.
 */
export async function lookupCoarsePlaceNames(
  legs: RouteLeg[],
  privacyZones: PrivacyZone[],
  existingLabels: PlaceLabel[],
  onProgress?: (done: number, total: number, latest?: string) => void,
  signal?: AbortSignal
): Promise<PlaceLabel[]> {
  const cellCounts = new Map<string, { lat: number; lng: number; count: number }>();

  const nearPrivacy = (pt: LatLng) =>
    privacyZones.some((z) => z.enabled && haversineKm(pt, [z.lat, z.lng]) < Math.max(2.5, z.radiusKm));

  for (const lg of legs) {
    if (lg.hidden) continue;
    for (const p of lg.rawPts) {
      if (nearPrivacy(p)) continue;
      // Coarse ~11 km grid cell — never sends exact street coordinates!
      const rLat = Math.round(p[0] * 10) / 10;
      const rLng = Math.round(p[1] * 10) / 10;
      const key = `${rLat.toFixed(1)},${rLng.toFixed(1)}`;
      const prev = cellCounts.get(key);
      if (prev) prev.count++;
      else cellCounts.set(key, { lat: rLat, lng: rLng, count: 1 });
    }
  }

  // Pick up to 20 most-visited / spread-out coarse cells not already labeled
  const sorted = Array.from(cellCounts.values()).sort((a, b) => b.count - a.count);
  const picks: Array<{ lat: number; lng: number; count: number }> = [];
  for (const c of sorted) {
    if (existingLabels.some((l) => haversineKm([l.lat, l.lng], [c.lat, c.lng]) < 16)) continue;
    if (picks.some((p) => haversineKm([p.lat, p.lng], [c.lat, c.lng]) < 18)) continue;
    picks.push(c);
    if (picks.length >= 18) break;
  }

  const found: PlaceLabel[] = [];
  const seenNames = new Set(existingLabels.map((l) => l.name.toLowerCase()));

  for (let i = 0; i < picks.length; i++) {
    if (signal?.aborted) break;
    const cell = picks[i];
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?lat=${cell.lat}&lon=${cell.lng}&zoom=10&format=json&accept-language=en`;
      const res = await fetch(url, { signal });
      if (res.ok) {
        const j = (await res.json()) as {
          address?: Record<string, string>;
          name?: string;
        };
        const a = j.address || {};
        const name =
          a.city || a.town || a.municipality || a.county || a.state_district || a.village || j.name || "";
        const clean = name.replace(/\s+(district|taluk|subdistrict|division)$/i, "").trim();
        if (clean && clean.length <= 26 && !seenNames.has(clean.toLowerCase())) {
          seenNames.add(clean.toLowerCase());
          found.push({
            id: uid("lbl"),
            name: clean,
            lat: cell.lat,
            lng: cell.lng,
            tier: i < 5 ? 1 : 2,
            appearTime: null,
            hidden: false,
          });
          onProgress?.(i + 1, picks.length, clean);
        } else {
          onProgress?.(i + 1, picks.length);
        }
      }
    } catch {
      onProgress?.(i + 1, picks.length);
    }
    if (i < picks.length - 1 && !signal?.aborted) {
      await new Promise((r) => setTimeout(r, 380));
    }
  }
  return found;
}
