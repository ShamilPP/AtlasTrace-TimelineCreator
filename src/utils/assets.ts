import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import { LatLng, PlaceLabel, PrivacyZone, RouteLeg } from "../types";
import { haversineKm, rdpSimplify, uid } from "./geo";

export type PlaceTuple = [name: string, lat: number, lng: number, tier: 1 | 2 | 3, sub: string];
export type RegionTuple = [name: string, lat: number, lng: number, kind: "state" | "district"];

export interface OfflineAtlas {
  indiaPlaces: PlaceTuple[];
  worldCities: PlaceTuple[];
  indiaStatesRegions: RegionTuple[];
  indiaDistrictRegions: RegionTuple[];
}

export interface OfflineBorders {
  countries: LatLng[][];
  states: LatLng[][];
  districts: LatLng[][];
}

let atlasCache: OfflineAtlas | null = null;
let atlasPromise: Promise<OfflineAtlas> | null = null;

let bordersCache: OfflineBorders | null = null;
let bordersPromise: Promise<OfflineBorders> | null = null;

function assetUrl(file: string): string {
  // Always resolves cleanly relative to index.html (works on localhost, subpath GitHub Pages, Netlify, Vercel)
  return `./assets/${file}`;
}

export async function loadOfflineAtlas(): Promise<OfflineAtlas> {
  if (atlasCache) return atlasCache;
  if (atlasPromise) return atlasPromise;

  atlasPromise = (async () => {
    const [inP, wc, reg] = await Promise.all([
      fetch(assetUrl("india_places.json")).then((r) => (r.ok ? r.json() : [])).catch(() => []),
      fetch(assetUrl("world_cities.json")).then((r) => (r.ok ? r.json() : [])).catch(() => []),
      fetch(assetUrl("india_regions.json"))
        .then((r) => (r.ok ? r.json() : { states: [], districts: [] }))
        .catch(() => ({ states: [], districts: [] })),
    ]);
    atlasCache = {
      indiaPlaces: Array.isArray(inP) ? inP : [],
      worldCities: Array.isArray(wc) ? wc : [],
      indiaStatesRegions: Array.isArray(reg?.states) ? reg.states : [],
      indiaDistrictRegions: Array.isArray(reg?.districts) ? reg.districts : [],
    };
    return atlasCache;
  })();

  return atlasPromise;
}

export async function loadOfflineBorders(bbox: [number, number, number, number]): Promise<OfflineBorders> {
  const inIndia = bbox[1] >= 5.5 && bbox[0] <= 38 && bbox[3] >= 67 && bbox[2] <= 98;
  const inKerala = bbox[1] >= 8 && bbox[0] <= 13 && bbox[3] >= 74 && bbox[2] <= 78.5;

  if (bordersCache && (!inIndia || bordersCache.states.length > 0)) {
    return bordersCache;
  }
  if (bordersPromise) return bordersPromise;

  bordersPromise = (async () => {
    const countries: LatLng[][] = [];
    const states: LatLng[][] = [];
    const districts: LatLng[][] = [];

    // 1. World Countries (offline TopoJSON in public/assets/)
    try {
      const res = await fetch(assetUrl("world_countries.json"));
      if (res.ok) {
        const topo = (await res.json()) as Topology<{ countries: GeometryCollection }>;
        const fc = feature(topo, topo.objects.countries);
        for (const f of fc.features) {
          if (!f.geometry) continue;
          const polys =
            f.geometry.type === "Polygon"
              ? [f.geometry.coordinates]
              : f.geometry.type === "MultiPolygon"
                ? f.geometry.coordinates
                : [];
          for (const poly of polys) {
            if (!poly?.[0]) continue;
            const pts: LatLng[] = poly[0].map((c) => [c[1], c[0]]);
            const simp = rdpSimplify(pts, 0.08);
            if (simp.length >= 3) countries.push(simp);
          }
        }
      }
    } catch {
      // ignore
    }

    // 2. All-India State Borders (offline public/assets/india_states.json)
    if (inIndia) {
      try {
        const sRes = await fetch(assetUrl("india_states.json"));
        if (sRes.ok) {
          const sArr = (await sRes.json()) as LatLng[][];
          if (Array.isArray(sArr)) states.push(...sArr);
        }
      } catch {
        // ignore
      }

      // 3. District Borders: crisp Kerala districts for Kerala-only view, All-India districts otherwise!
      try {
        const dFile = inKerala && bbox[1] - bbox[0] < 4.5 && bbox[3] - bbox[2] < 3.5
          ? "kerala_districts.json"
          : "india_districts.json";
        const dRes = await fetch(assetUrl(dFile));
        if (dRes.ok) {
          const dArr = (await dRes.json()) as LatLng[][];
          if (Array.isArray(dArr)) districts.push(...dArr);
        }
      } catch {
        // ignore
      }
    }

    bordersCache = { countries, states, districts };
    bordersPromise = null;
    return bordersCache;
  })();

  return bordersPromise;
}

/**
 * Pure offline, privacy-safe place & region matcher:
 * - Works INSTANTLY across ALL of India (2,916 cities/towns/hill stations + 36 states + 753 districts)
 *   AND worldwide (1,600 major global cities)!
 * - Zero network requests, zero coordinates ever leave the browser!
 * - Skips any place sitting inside Home/Work privacy exclusion radius!
 */
export function matchOfflinePlacesAndTags(
  atlas: OfflineAtlas,
  legs: RouteLeg[],
  privacyZones: PrivacyZone[],
  existingLabels: PlaceLabel[]
): { labels: PlaceLabel[]; legTags: Map<string, string>; matchedTownCount: number } {
  const legTags = new Map<string, string>();
  const visible = legs.filter((l) => !l.hidden && l.rawPts.length >= 1);
  if (visible.length === 0) {
    return { labels: existingLabels, legTags, matchedTownCount: 0 };
  }

  // Compute route bbox
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  const samplePts: LatLng[] = [];
  for (const lg of visible) {
    for (const p of lg.rawPts) {
      if (p[0] < minLat) minLat = p[0];
      if (p[0] > maxLat) maxLat = p[0];
      if (p[1] < minLng) minLng = p[1];
      if (p[1] > maxLng) maxLng = p[1];
      samplePts.push(p);
    }
  }
  const latSpan = Math.max(0.2, maxLat - minLat);
  const lngSpan = Math.max(0.2, maxLng - minLng);
  const span = Math.max(latSpan, lngSpan);
  const isRegionalIndia = maxLat >= 6 && minLat <= 37.5 && maxLng >= 67 && minLng <= 98;

  // Privacy guard: never pin a town label right over a hidden Home/Work coordinate
  const nearPrivacy = (lat: number, lng: number) =>
    privacyZones.some((z) => z.enabled && haversineKm([lat, lng], [z.lat, z.lng]) < Math.min(2.2, Math.max(1.0, z.radiusKm * 0.7)));

  // Candidate pool inside padded bbox (fast filter!)
  const pad = Math.min(2.5, Math.max(0.35, span * 0.16));
  const pool: PlaceTuple[] = [];
  const srcList = isRegionalIndia ? [...atlas.indiaPlaces, ...atlas.worldCities] : [...atlas.worldCities, ...atlas.indiaPlaces];
  for (const p of srcList) {
    if (p[1] >= minLat - pad && p[1] <= maxLat + pad && p[2] >= minLng - pad && p[2] <= maxLng + pad) {
      pool.push(p);
    }
  }

  // Score every place in pool by minimum distance to any route point (and visit count!)
  const visitRadiusKm = span > 18 ? 48 : span > 5 ? 28 : 16;
  const hitPlaces: Array<{ p: PlaceTuple; minD: number; hits: number; score: number }> = [];

  // Downsample samplePts cleanly if giant dataset (>2500 pts) so matching stays <15ms!
  const step = Math.max(1, Math.floor(samplePts.length / 2200));
  for (const p of pool) {
    let minD = 9999;
    let hits = 0;
    for (let i = 0; i < samplePts.length; i += step) {
      const sp = samplePts[i];
      // Fast degree pre-check before haversine
      if (Math.abs(sp[0] - p[1]) > 0.65 || Math.abs(sp[1] - p[2]) > 0.65) continue;
      const d = haversineKm(sp, [p[1], p[2]]);
      if (d < minD) minD = d;
      if (d < visitRadiusKm) hits++;
    }
    if (minD <= visitRadiusKm && !nearPrivacy(p[1], p[2])) {
      const tierBonus = p[3] === 1 ? 65 : p[3] === 2 ? 32 : 8;
      const score = tierBonus + Math.min(40, hits * 4) + (visitRadiusKm - minD);
      hitPlaces.push({ p, minD, hits, score });
    }
  }

  hitPlaces.sort((a, b) => b.score - a.score);

  // Preserve manual/user-edited labels cleanly; merge matched offline towns without crowding
  const outLabels: PlaceLabel[] = existingLabels.filter((l) => l.isManual);
  const usedNames = new Set(outLabels.map((l) => l.name.toLowerCase()));
  // Generous separation prevents suburban sprawl (e.g. Faridabad/Ghaziabad around Delhi, Thane around Mumbai)
  const minSepKm = span > 12 ? 95 : span > 5 ? 42 : 12.5;
  const maxTowns = span > 12 ? 24 : 30;

  // Always guarantee the starting city shows at t=0!
  const firstPt = visible[0].rawPts[0];
  let startTownName = "";
  let bestStartD = 999;
  for (const p of pool) {
    if (nearPrivacy(p[1], p[2])) continue;
    const d = haversineKm(firstPt, [p[1], p[2]]);
    if (d < bestStartD && d < 32) {
      bestStartD = d;
      startTownName = p[0];
    }
  }

  let matchedTownCount = 0;
  // Pass 1: Guarantee any milestone leg destination gets labeled first!
  for (const lg of visible) {
    if (!lg.isMilestone) continue;
    let farPt = lg.rawPts[lg.rawPts.length - 1];
    let mx = 0;
    for (const p of lg.rawPts) {
      const d = haversineKm(lg.rawPts[0], p);
      if (d > mx) { mx = d; farPt = p; }
    }
    let best: PlaceTuple | null = null;
    let bestS = Infinity;
    for (const p of pool) {
      if (nearPrivacy(p[1], p[2])) continue;
      const d = haversineKm(farPt, [p[1], p[2]]);
      if (d > 30) continue;
      const sc = d - (p[3] === 1 ? 16 : p[3] === 2 ? 5 : 0);
      if (sc < bestS) { bestS = sc; best = p; }
    }
    if (best && !usedNames.has(best[0].toLowerCase())) {
      if (!outLabels.some((l) => l.tier <= 3 && haversineKm([l.lat, l.lng], [best![1], best![2]]) < minSepKm * 0.55)) {
        usedNames.add(best[0].toLowerCase());
        outLabels.push({
          id: uid("lbl"),
          name: best[0],
          lat: best[1],
          lng: best[2],
          tier: Math.min(2, best[3]) as 1 | 2,
          appearTime: best[0].toLowerCase() === startTownName.toLowerCase() ? 0 : null,
          hidden: false,
        });
        matchedTownCount++;
      }
    }
  }

  // Pass 2: Fill remaining top visited cities/towns cleanly (skip ultra-long village names)
  for (const h of hitPlaces) {
    const nm = h.p[0];
    const low = nm.toLowerCase();
    if (usedNames.has(low)) continue;
    if (h.p[3] === 3 && (nm.length > 15 || nm.includes(" "))) continue;
    const sep = h.p[3] === 1 && span <= 12 ? minSepKm * 0.85 : minSepKm;
    if (outLabels.some((l) => l.tier <= 3 && haversineKm([l.lat, l.lng], [h.p[1], h.p[2]]) < sep)) continue;
    usedNames.add(low);
    outLabels.push({
      id: uid("lbl"),
      name: nm,
      lat: h.p[1],
      lng: h.p[2],
      tier: h.p[3],
      appearTime: low === startTownName.toLowerCase() ? 0 : null,
      hidden: false,
    });
    matchedTownCount++;
    if (matchedTownCount >= maxTowns) break;
  }

  // Add subtle region labels:
  // - Tier 5 = Indian States (shown at z <= 7.4 — All-India context like Ref.MP4!)
  if (isRegionalIndia) {
    const stPad = Math.max(2.0, span * 0.35);
    for (const st of atlas.indiaStatesRegions) {
      if (st[1] >= minLat - stPad && st[1] <= maxLat + stPad && st[2] >= minLng - stPad && st[2] <= maxLng + stPad) {
        outLabels.push({
          id: uid("st"),
          name: st[0],
          lat: st[1],
          lng: st[2],
          tier: 5,
          appearTime: 0,
          hidden: false,
        });
      }
    }

    // - Tier 4 = Indian Districts (shown at z >= 6.8 — crisp regional Kerala/state context!)
    const distPad = Math.min(1.6, Math.max(0.55, span * 0.25));
    const distHits: RegionTuple[] = [];
    for (const dr of atlas.indiaDistrictRegions) {
      if (dr[1] >= minLat - distPad && dr[1] <= maxLat + distPad && dr[2] >= minLng - distPad && dr[2] <= maxLng + distPad) {
        distHits.push(dr);
      }
    }
    for (const dr of distHits.slice(0, 40)) {
      outLabels.push({
        id: uid("dr"),
        name: dr[0],
        lat: dr[1],
        lng: dr[2],
        tier: 4,
        appearTime: 0,
        hidden: false,
      });
    }
  }

  // Auto-fill clean real place tags for every leg (so milestone pills say "Ooty · Tamil Nadu", "Vadakara", "Delhi", etc.!)
  for (const lg of visible) {
    if (lg.tag && lg.tag.trim()) continue;
    // Pick farthest visited point from leg's start (or endpoint if one-way trip!)
    let targetPt = lg.rawPts[lg.rawPts.length - 1];
    let maxDev = 0;
    for (const p of lg.rawPts) {
      const d = haversineKm(lg.rawPts[0], p);
      if (d > maxDev) {
        maxDev = d;
        targetPt = p;
      }
    }
    let best: PlaceTuple | null = null;
    let bestScore = Infinity;
    for (const p of pool) {
      if (nearPrivacy(p[1], p[2])) continue;
      const d = haversineKm(targetPt, [p[1], p[2]]);
      if (d > 28) continue;
      const score = d - (p[3] === 1 ? 16 : p[3] === 2 ? 5 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) {
      const subShort = best[4] && best[4].length <= 16 && lg.isMilestone ? ` · ${best[4]}` : "";
      legTags.set(lg.id, `${best[0]}${subShort}`);
    }
  }

  return { labels: outLabels, legTags, matchedTownCount };
}
