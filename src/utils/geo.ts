import { LatLng, TravelMode } from "../types";

export const EARTH_RADIUS_KM = 6371.0;

export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * toRad;
  const dLng = (b[1] - a[1]) * toRad;
  const la1 = a[0] * toRad;
  const la2 = b[0] * toRad;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function polylineLengthKm(pts: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += haversineKm(pts[i - 1], pts[i]);
  }
  return total;
}

export function cumLengthKm(pts: LatLng[]): number[] {
  const out = [0];
  for (let i = 1; i < pts.length; i++) {
    out.push(out[i - 1] + haversineKm(pts[i - 1], pts[i]));
  }
  return out;
}

export function mercatorWorldPx(lat: number, lng: number, z: number): [number, number] {
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const scale = 256 * Math.pow(2, z);
  const x = ((lng + 180) / 360) * scale;
  const lr = (clampedLat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2) * scale;
  return [x, y];
}

export function unprojectWorldPx(wx: number, wy: number, z: number): LatLng {
  const scale = 256 * Math.pow(2, z);
  const lng = (wx / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * wy) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return [lat, lng];
}

export function rdpSimplify(pts: LatLng[], epsDeg = 0.008): LatLng[] {
  if (pts.length <= 2) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, pts.length - 1]];

  while (stack.length > 0) {
    const [i0, i1] = stack.pop()!;
    if (i1 - i0 <= 1) continue;
    const x0 = pts[i0][1];
    const y0 = pts[i0][0];
    const x1 = pts[i1][1];
    const y1 = pts[i1][0];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const denom = Math.hypot(dx, dy);
    let bestD = -1;
    let bestI = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const px = pts[i][1];
      const py = pts[i][0];
      const d =
        denom < 1e-12
          ? Math.hypot(px - x0, py - y0)
          : Math.abs(dy * px - dx * py + x1 * y0 - y1 * x0) / denom;
      if (d > bestD) {
        bestD = d;
        bestI = i;
      }
    }
    if (bestD > epsDeg && bestI !== -1) {
      keep[bestI] = 1;
      stack.push([i0, bestI], [bestI, i1]);
    }
  }
  const out: LatLng[] = [];
  for (let i = 0; i < pts.length; i++) {
    if (keep[i]) out.push(pts[i]);
  }
  return out;
}

export function gaussianSmooth(arr: number[], sigma: number): number[] {
  if (sigma <= 0.3 || arr.length <= 2) return arr.slice();
  const rad = Math.max(1, Math.min(arr.length, Math.round(sigma * 3)));
  const kern: number[] = [];
  let sum = 0;
  for (let k = -rad; k <= rad; k++) {
    const w = Math.exp(-0.5 * (k / sigma) * (k / sigma));
    kern.push(w);
    sum += w;
  }
  for (let i = 0; i < kern.length; i++) kern[i] /= sum;
  const out = new Array<number>(arr.length);
  for (let i = 0; i < arr.length; i++) {
    let acc = 0;
    for (let k = -rad; k <= rad; k++) {
      const j = Math.max(0, Math.min(arr.length - 1, i + k));
      acc += arr[j] * kern[k + rad];
    }
    out[i] = acc;
  }
  return out;
}

export function greatCircleArc(a: LatLng, b: LatLng, segments = 24): LatLng[] {
  const dist = haversineKm(a, b);
  if (dist < 15) return [a, b];
  const arcLift = Math.min(0.18, dist / 2800) * (Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) ? 1 : 0.7);
  const out: LatLng[] = [];
  const dLat = b[0] - a[0];
  const dLng = b[1] - a[1];
  const len = Math.hypot(dLat, dLng) || 1;
  // Perpendicular offset for visually pleasing subtle great-circle / route arc
  const perpLat = -dLng / len;
  const perpLng = dLat / len;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const bump = Math.sin(Math.PI * u) * len * arcLift;
    out.push([a[0] + dLat * u + perpLat * bump, a[1] + dLng * u + perpLng * bump]);
  }
  return out;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smoothstep(a: number, b: number, x: number): number {
  if (b <= a) return x >= b ? 1 : 0;
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
}

export function easeInOutCubic(x: number): number {
  const u = clamp(x, 0, 1);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

export function parseLatLngString(raw: unknown): LatLng | null {
  if (!raw) return null;
  if (typeof raw === "string") {
    const cleaned = raw.replace(/^geo:/i, "").replace(/°/g, "").trim();
    const parts = cleaned.split(",");
    if (parts.length >= 2) {
      const lat = parseFloat(parts[0].trim());
      const lng = parseFloat(parts[1].trim());
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        return [lat, lng];
      }
    }
    return null;
  }
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.latLng === "string") return parseLatLngString(obj.latLng);
    if (typeof obj.latitudeE7 === "number" && typeof obj.longitudeE7 === "number") {
      return [obj.latitudeE7 / 1e7, obj.longitudeE7 / 1e7];
    }
    if (typeof obj.lat === "number" && typeof obj.lng === "number") {
      return [obj.lat, obj.lng];
    }
    if (typeof obj.latitude === "number" && typeof obj.longitude === "number") {
      return [obj.latitude, obj.longitude];
    }
  }
  return null;
}

export function normalizeMode(raw: unknown): TravelMode {
  const s = String(raw || "").toUpperCase();
  if (s.includes("MOTORCYCL")) return "MOTORCYCLING";
  if (s.includes("PASSENGER") || s.includes("VEHICLE") || s.includes("DRIVE") || s.includes("CAR"))
    return "IN_PASSENGER_VEHICLE";
  if (s.includes("TRAIN") || s.includes("RAIL") || s.includes("COMMUTER_TRAIN")) return "IN_TRAIN";
  if (s.includes("BUS") || s.includes("COACH")) return "IN_BUS";
  if (s.includes("SUBWAY") || s.includes("METRO") || s.includes("TRAM")) return "IN_SUBWAY";
  if (s.includes("WALK") || s.includes("RUN") || s.includes("FOOT")) return "WALKING";
  if (s.includes("CYCL") || s.includes("BICYCL")) return "CYCLING";
  if (s.includes("FLY") || s.includes("FLIGHT") || s.includes("PLANE")) return "FLYING";
  return "UNKNOWN";
}

export const MODE_META: Record<TravelMode, { label: string; color: string; short: string }> = {
  MOTORCYCLING: { label: "Bike", color: "#FF6B6B", short: "Bike" },
  IN_PASSENGER_VEHICLE: { label: "Car", color: "#38BDF8", short: "Car" },
  IN_TRAIN: { label: "Train", color: "#34D399", short: "Train" },
  IN_BUS: { label: "Bus", color: "#FBBF24", short: "Bus" },
  WALKING: { label: "Walk", color: "#A78BFA", short: "Walk" },
  IN_SUBWAY: { label: "Metro", color: "#22D3EE", short: "Metro" },
  CYCLING: { label: "Cycle", color: "#A3E635", short: "Cycle" },
  FLYING: { label: "Flight", color: "#F472B6", short: "Flight" },
  UNKNOWN: { label: "Other", color: "#CBD5E1", short: "Other" },
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatMonthYear(iso: string): string {
  if (!iso || iso.length < 7) return iso || "";
  const m = clamp(parseInt(iso.slice(5, 7), 10) - 1, 0, 11);
  return `${MONTHS[m]} ${iso.slice(0, 4)}`;
}

export function formatDateRange(minIso: string, maxIso: string): string {
  if (!minIso && !maxIso) return "";
  const y0 = minIso.slice(0, 4);
  const y1 = maxIso.slice(0, 4);
  const m0 = MONTHS[clamp(parseInt(minIso.slice(5, 7), 10) - 1, 0, 11)] || "";
  const m1 = MONTHS[clamp(parseInt(maxIso.slice(5, 7), 10) - 1, 0, 11)] || "";
  if (y0 === y1) {
    return m0 === m1 ? `${m0} ${y0}` : `${m0}–${m1} ${y0}`;
  }
  return `${m0} ${y0} – ${m1} ${y1}`;
}

export function formatKm(n: number): string {
  return `${Math.round(Math.max(0, n)).toLocaleString("en-US")} km`;
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

/** Deterministic pseudo-offset direction (always pushes anchor away from real HW coord) */
export function offsetCoordKm(origin: LatLng, distKm: number, bearingDeg: number): LatLng {
  const b = (bearingDeg * Math.PI) / 180;
  const dLat = (distKm * Math.cos(b)) / 111.32;
  const cosLat = Math.max(0.2, Math.cos((origin[0] * Math.PI) / 180));
  const dLng = (distKm * Math.sin(b)) / (111.32 * cosLat);
  return [origin[0] + dLat, origin[1] + dLng];
}
