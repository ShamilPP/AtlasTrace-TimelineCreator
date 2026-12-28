import { CompiledTimeline, LatLng, PrivacyZone, TimedLeg, VideoSettings } from "../types";
import { MODE_META, clamp, formatKm, formatMonthYear, mercatorWorldPx, smoothstep } from "./geo";
import { OfflineBorders } from "./assets";
import { MAP_STYLES } from "./presets";
import { TileManager } from "./tileManager";

export interface RenderOptions {
  showPrivacyOverlay?: boolean;
  privacyZones?: PrivacyZone[];
  highlightLegId?: string | null;
}

export interface DotState {
  legIdx: number;
  leg: TimedLeg | null;
  u: number;
  pt: LatLng;
  ptIdx: number;
  cumKm: number;
  legKm: number;
  dateIso: string;
  started: boolean;
  finished: boolean;
}

export function getCameraAt(compiled: CompiledTimeline, t: number): [number, number, number] {
  const cam = compiled.cam;
  if (cam.length === 0) return [10.5, 76.25, 8.2];
  const f = clamp(t / Math.max(0.01, compiled.tTotal), 0, 1) * (cam.length - 1);
  const i0 = Math.floor(f);
  const i1 = Math.min(cam.length - 1, i0 + 1);
  const u = f - i0;
  return [
    cam[i0][0] + (cam[i1][0] - cam[i0][0]) * u,
    cam[i0][1] + (cam[i1][1] - cam[i0][1]) * u,
    cam[i0][2] + (cam[i1][2] - cam[i0][2]) * u,
  ];
}

export function getDotStateAt(compiled: CompiledTimeline, t: number): DotState {
  const legs = compiled.legs;
  if (legs.length === 0) {
    return {
      legIdx: 0,
      leg: null,
      u: 0,
      pt: [10.5, 76.25],
      ptIdx: 0,
      cumKm: 0,
      legKm: 0,
      dateIso: "",
      started: false,
      finished: false,
    };
  }
  if (t <= legs[0].t0) {
    return {
      legIdx: 0,
      leg: legs[0],
      u: 0,
      pt: legs[0].pts[0],
      ptIdx: 0,
      cumKm: 0,
      legKm: 0,
      dateIso: legs[0].isoStart,
      started: false,
      finished: false,
    };
  }
  const last = legs[legs.length - 1];
  if (t >= last.t1) {
    return {
      legIdx: legs.length - 1,
      leg: last,
      u: 1,
      pt: last.pts[last.pts.length - 1],
      ptIdx: last.pts.length - 1,
      cumKm: compiled.totalKm,
      legKm: Math.round(last.distanceKm),
      dateIso: last.isoEnd,
      started: true,
      finished: true,
    };
  }
  let lo = 0;
  let hi = legs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const lg = legs[mid];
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
      return {
        legIdx: mid,
        leg: lg,
        u,
        pt: [p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f],
        ptIdx: j - 1,
        cumKm: lg.k0 + (lg.k1 - lg.k0) * u,
        legKm: lg.distanceKm * u,
        dateIso: u < 0.5 ? lg.isoStart : lg.isoEnd,
        started: true,
        finished: false,
      };
    }
  }
  return {
    legIdx: legs.length - 1,
    leg: last,
    u: 1,
    pt: last.pts[last.pts.length - 1],
    ptIdx: last.pts.length - 1,
    cumKm: compiled.totalKm,
    legKm: Math.round(last.distanceKm),
    dateIso: last.isoEnd,
    started: true,
    finished: true,
  };
}

function rectsOverlap(
  a: { x1: number; y1: number; x2: number; y2: number },
  b: { x1: number; y1: number; x2: number; y2: number },
  pad: number
): boolean {
  return !(a.x2 + pad < b.x1 || a.x1 - pad > b.x2 || a.y2 + pad < b.y1 || a.y1 - pad > b.y2);
}

function tracePolyline(
  ctx: CanvasRenderingContext2D,
  pts: LatLng[],
  project: (la: number, lo: number) => [number, number],
  limitCount: number,
  tailPt: [number, number] | null,
  smooth: boolean
) {
  const n = Math.min(pts.length, limitCount);
  if (n === 0) return;
  const p0 = project(pts[0][0], pts[0][1]);
  ctx.moveTo(p0[0], p0[1]);
  if (n === 1 && !tailPt) return;

  if (!smooth || n === 1) {
    for (let i = 1; i < n; i++) {
      const p = project(pts[i][0], pts[i][1]);
      ctx.lineTo(p[0], p[1]);
    }
    if (tailPt) ctx.lineTo(tailPt[0], tailPt[1]);
    return;
  }

  for (let i = 1; i < n; i++) {
    const p = project(pts[i][0], pts[i][1]);
    if (i < n - 1) {
      const pNext = project(pts[i + 1][0], pts[i + 1][1]);
      ctx.quadraticCurveTo(p[0], p[1], (p[0] + pNext[0]) * 0.5, (p[1] + pNext[1]) * 0.5);
    } else if (tailPt) {
      ctx.quadraticCurveTo(p[0], p[1], (p[0] + tailPt[0]) * 0.5, (p[1] + tailPt[1]) * 0.5);
      ctx.lineTo(tailPt[0], tailPt[1]);
    } else {
      ctx.lineTo(p[0], p[1]);
    }
  }
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Reference logical width so 720p preview, 1080p export, and any resolution show IDENTICAL geographic framing! */
export function getRefWidth(width: number, height: number): number {
  return width > height ? 1920 : 1080;
}

export function getEffectiveZoom(camZ: number, width: number, height: number): number {
  return camZ + Math.log2(width / getRefWidth(width, height));
}

/** Main deterministic WYSIWYG Canvas2D renderer — used identically for Live Preview AND WebCodecs MP4 Export! */
export function renderTimelineFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  compiled: CompiledTimeline,
  settings: VideoSettings,
  tiles: TileManager,
  borders: OfflineBorders | null,
  options?: RenderOptions
) {
  const s = Math.min(width, height) / 1080; // uniform UI scale factor (1.0 at 1080×1920 or 1920×1080)
  const spec = MAP_STYLES[settings.mapStyle];
  const isLight = !spec.isDarkBase;
  const [camLat, camLng, rawCamZ] = getCameraAt(compiled, t);
  // Critical: adjust Mercator zoom by canvas resolution ratio so 720p preview NEVER crops tighter than 1080p MP4!
  const camZ = getEffectiveZoom(rawCamZ, width, height);
  const [camWx, camWy] = mercatorWorldPx(camLat, camLng, camZ);
  const dot = getDotStateAt(compiled, t);
  const revealBloom = settings.finalRevealEnabled ? smoothstep(compiled.tJourneyEnd, compiled.tZoomEnd, t) : 0;

  const project = (lat: number, lng: number): [number, number] => {
    const [wx, wy] = mercatorWorldPx(lat, lng, camZ);
    return [width / 2 + (wx - camWx), height / 2 + (wy - camWy)];
  };

  // 1. Base background + real satellite / map tiles (with rich cinema relief grading matching master MP4!)
  ctx.save();
  ctx.fillStyle = isLight ? "#dbe4ee" : "#061522";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (settings.mapStyle === "satellite-3d" || settings.mapStyle === "satellite") {
    ctx.filter = `saturate(${settings.landSaturation.toFixed(2)}) brightness(${settings.landBrightness.toFixed(2)}) contrast(1.13)`;
  }
  tiles.drawLayer(ctx, spec.tileUrl, camLat, camLng, camZ, width, height, settings.tileZoomBoost, 13);
  ctx.filter = "none";

  // 3D hillshade multiply relief (softened slightly so golden plateaus & turquoise shallows stay vivid!)
  if (spec.hillshadeUrl && settings.hillshadeStrength > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = clamp(settings.hillshadeStrength * 0.85, 0, 0.9);
    tiles.drawLayer(ctx, spec.hillshadeUrl, camLat, camLng, camZ, width, height, Math.max(0, settings.tileZoomBoost), 12);
    ctx.restore();
  }

  // Subtle deep atmospheric ocean/contrast tint (gentle so hills never go muddy!)
  if (!isLight && settings.oceanDarken > 0.02) {
    ctx.fillStyle = `rgba(3, 14, 28, ${(settings.oceanDarken * 0.22).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();

  // 2. Cartographic borders (world countries + India states + zoom-aware districts!)
  if (settings.showBorders && borders) {
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const strokeBase = isLight ? "15,23,42" : "255,248,228";
    // Districts only at regional/state zoom (logical rawCamZ >= 6.7 so 720p & 1080p match 100%!)
    if (borders.districts.length > 0 && rawCamZ >= 6.7) {
      ctx.strokeStyle = `rgba(${strokeBase},${(settings.borderOpacity * 0.72 * smoothstep(6.7, 7.6, rawCamZ)).toFixed(3)})`;
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      for (const ring of borders.districts) {
        for (let i = 0; i < ring.length; i++) {
          const p = project(ring[i][0], ring[i][1]);
          if (i === 0) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        }
      }
      ctx.stroke();
    }
    if (borders.states.length > 0) {
      ctx.strokeStyle = `rgba(${strokeBase},${(settings.borderOpacity * (rawCamZ < 7.0 ? 1.15 : 1.35)).toFixed(3)})`;
      ctx.lineWidth = (rawCamZ < 7.0 ? 1.25 : 1.85) * s;
      ctx.beginPath();
      for (const ring of borders.states) {
        for (let i = 0; i < ring.length; i++) {
          const p = project(ring[i][0], ring[i][1]);
          if (i === 0) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        }
      }
      ctx.stroke();
    }
    if (borders.countries.length > 0) {
      ctx.strokeStyle = `rgba(${strokeBase},${(settings.borderOpacity * 1.3).toFixed(3)})`;
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      for (const ring of borders.countries) {
        for (let i = 0; i < ring.length; i++) {
          const p = project(ring[i][0], ring[i][1]);
          if (i === 0) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Optional subtle privacy preview zones (ONLY in editor Privacy tab, NEVER in final MP4!)
  if (options?.showPrivacyOverlay && options.privacyZones) {
    ctx.save();
    for (const pz of options.privacyZones) {
      if (!pz.enabled) continue;
      const p = project(pz.lat, pz.lng);
      const rEdge = project(pz.lat + (settings.privacyRadiusKm || pz.radiusKm) / 111.32, pz.lng);
      const radPx = Math.max(18 * s, Math.hypot(rEdge[0] - p[0], rEdge[1] - p[1]));
      ctx.fillStyle = "rgba(16, 185, 129, 0.16)";
      ctx.strokeStyle = "rgba(52, 211, 153, 0.78)";
      ctx.lineWidth = 2 * s;
      ctx.setLineDash([7 * s, 5 * s]);
      ctx.beginPath();
      ctx.arc(p[0], p[1], radPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `700 ${Math.round(16 * s)}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#d1fae5";
      ctx.fillText(`HIDDEN · ${pz.label}`, p[0], p[1]);
    }
    ctx.restore();
  }

  // 3. Atmospheric edge, top & bottom vignettes (guarantees crystal-sharp HUD legibility!)
  if (settings.vignetteEdges > 0.01) {
    const rad = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.34, width / 2, height / 2, Math.max(width, height) * 0.68);
    rad.addColorStop(0, "rgba(0,0,0,0)");
    rad.addColorStop(1, isLight ? `rgba(15,23,42,${(settings.vignetteEdges * 0.35).toFixed(2)})` : `rgba(3,9,16,${settings.vignetteEdges.toFixed(2)})`);
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, width, height);
  }
  if (settings.vignetteTop > 0.01) {
    const topH = height * (width > height ? 0.28 : 0.25);
    const gt = ctx.createLinearGradient(0, 0, 0, topH);
    const col = isLight ? "248,250,252" : "4,10,18";
    gt.addColorStop(0, `rgba(${col},${settings.vignetteTop.toFixed(2)})`);
    gt.addColorStop(0.55, `rgba(${col},${(settings.vignetteTop * 0.56).toFixed(2)})`);
    gt.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = gt;
    ctx.fillRect(0, 0, width, topH);
  }
  if (settings.vignetteBottom > 0.01) {
    const botH = height * (width > height ? 0.22 : 0.17);
    const gb = ctx.createLinearGradient(0, height - botH, 0, height);
    const col = isLight ? "248,250,252" : "4,10,18";
    gb.addColorStop(0, `rgba(${col},0)`);
    gb.addColorStop(0.5, `rgba(${col},${(settings.vignetteBottom * 0.45).toFixed(2)})`);
    gb.addColorStop(1, `rgba(${col},${settings.vignetteBottom.toFixed(2)})`);
    ctx.fillStyle = gb;
    ctx.fillRect(0, height - botH, width, botH);
  }

  // 4. Multi-pass glowing route ribbons (completed + active!)
  const smooth = settings.curveStyle === "smooth";
  const glow = settings.glowIntensity;
  const endIdx = dot.finished ? compiled.legs.length : dot.legIdx;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 0; i < endIdx; i++) {
    const lg = compiled.legs[i];
    const isHl = options?.highlightLegId && lg.id === options.highlightLegId;
    ctx.beginPath();
    tracePolyline(ctx, lg.pts, project, lg.pts.length, null, smooth);
    if (glow > 0.02) {
      ctx.strokeStyle = lg.resolvedColor;
      ctx.globalAlpha = clamp((0.15 + settings.finaleBloom * 0.5 * revealBloom) * glow * (isHl ? 1.8 : 1), 0, 0.75);
      ctx.lineWidth = (settings.completedLineWidth * 3.1 + revealBloom * 2.5) * s * (isHl ? 1.5 : 1);
      ctx.stroke();
    }
    ctx.strokeStyle = lg.resolvedColor;
    ctx.globalAlpha = clamp(settings.completedOpacity + settings.finaleBloom * revealBloom * 0.9, 0, 1);
    ctx.lineWidth = (settings.completedLineWidth + revealBloom * 0.8) * s * (isHl ? 1.6 : 1);
    ctx.stroke();
  }

  // Active leg drawn smoothly to exact dot position
  const dotPx = project(dot.pt[0], dot.pt[1]);
  if (dot.leg && dot.started && !dot.finished) {
    const lg = dot.leg;
    ctx.beginPath();
    tracePolyline(ctx, lg.pts, project, dot.ptIdx + 1, dotPx, smooth);
    if (glow > 0.02) {
      ctx.strokeStyle = lg.resolvedColor;
      ctx.globalAlpha = clamp(0.24 * glow, 0, 0.7);
      ctx.lineWidth = settings.activeLineWidth * 4.6 * s;
      ctx.stroke();

      ctx.globalAlpha = clamp(0.52 * glow, 0, 0.9);
      ctx.lineWidth = settings.activeLineWidth * 2.15 * s;
      ctx.stroke();
    }
    ctx.strokeStyle = lg.resolvedColor;
    ctx.globalAlpha = 0.98;
    ctx.lineWidth = settings.activeLineWidth * s;
    ctx.stroke();

    ctx.strokeStyle = isLight ? "#0f172a" : "#ffffff";
    ctx.globalAlpha = isLight ? 0.25 : 0.62;
    ctx.lineWidth = Math.max(1, settings.activeLineWidth * 0.34) * s;
    ctx.stroke();
  }
  ctx.restore();

  // 5. Smart 4-way collision-free two-tier labels (visited towns + region labels!)
  const safeTop = (width > height ? height * 0.24 : height * 0.19);
  const safeBot = settings.showModePill && t >= compiled.tZoomEnd - 0.8 ? height - 185 * s : height - 86 * s;
  const placed: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

  const badgeAlpha =
    settings.showLegDelta && dot.started && dot.leg
      ? 1 - smoothstep(compiled.tJourneyEnd - 0.05, compiled.tJourneyEnd + 0.7, t)
      : 0;
  const showMilestonePill = Boolean(settings.showMilestones && dot.leg && dot.leg.isMilestone && dot.leg.tag);
  // Only reserve dot box when "discover on arrival" mode is used; when alwaysShowLocations is ON,
  // place labels stay rock-steady and never vanish or pop out as the moving dot passes by!
  if (!settings.alwaysShowLocations) {
    placed.push({
      x1: dotPx[0] - 85 * s,
      y1: dotPx[1] - 32 * s,
      x2: dotPx[0] + 85 * s,
      y2: dotPx[1] + (badgeAlpha > 0.08 ? (showMilestonePill ? 120 * s : 84 * s) : 32 * s),
    });
  }

  if (settings.showLocations && compiled.towns.length > 0) {
    // At All-India/continental zoom (rawCamZ < 6.4), prioritize major hubs & active destination cleanly!
    const densityMaxTier =
      rawCamZ < 6.2
        ? settings.labelDensity === "detailed"
          ? 2
          : 1
        : settings.labelDensity === "minimal"
          ? 1
          : settings.labelDensity === "balanced"
            ? 2
            : 3;
    const visTowns = compiled.towns
      .filter((tw) => tw.tier <= 3)
      .map((tw) => ({
        tw,
        a: settings.alwaysShowLocations
          ? 1
          : smoothstep(tw.resolvedTime - 0.05, tw.resolvedTime + 0.35, t),
        p: project(tw.lat, tw.lng),
        isActiveDest: Boolean(!dot.finished && dot.leg?.tag && dot.leg.tag.toLowerCase().startsWith(tw.name.toLowerCase())),
      }))
      .filter(
        (x) =>
          x.a > 0.02 &&
          x.p[0] > 30 * s &&
          x.p[0] < width - 30 * s &&
          x.p[1] > safeTop &&
          x.p[1] < safeBot &&
          (x.tw.tier <= densityMaxTier || x.isActiveDest || (rawCamZ >= 7.2 && settings.labelDensity === "balanced" && (settings.alwaysShowLocations || revealBloom < 0.35) && x.tw.tier === 3))
      );

    // Draw pin dots beneath text
    ctx.save();
    for (const { tw, p, a } of visTowns) {
      ctx.globalAlpha = a * 0.92;
      ctx.fillStyle = isLight ? "rgba(255,255,255,0.8)" : "rgba(0,0,0,0.62)";
      ctx.beginPath();
      ctx.arc(p[0], p[1], (tw.tier === 1 ? 5.1 : 3.6) * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
      ctx.beginPath();
      ctx.arc(p[0], p[1], (tw.tier === 1 ? 3.4 : 2.2) * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    visTowns.sort((a, b) => {
      if (!settings.alwaysShowLocations && a.isActiveDest !== b.isActiveDest) return a.isActiveDest ? -1 : 1;
      if (a.tw.tier !== b.tw.tier) return a.tw.tier - b.tw.tier;
      return settings.alwaysShowLocations
        ? a.tw.name.localeCompare(b.tw.name)
        : a.tw.resolvedTime - b.tw.resolvedTime;
    });

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const { tw, p, a, isActiveDest } of visTowns) {
      if (!settings.alwaysShowLocations && revealBloom > 0.45 && settings.labelDensity !== "detailed" && tw.tier === 3) continue;
      const fs = Math.round((tw.tier === 1 ? 27 : tw.tier === 2 ? 21 : 18) * s);
      ctx.font = `${tw.tier === 1 ? 800 : 700} ${fs}px Inter, sans-serif`;
      const twW = ctx.measureText(tw.name).width;
      const th = fs * 1.15;
      const offsets = [
        { dx: 11 * s, dy: 0, align: "left" as CanvasTextAlign, x1: p[0] + 11 * s, x2: p[0] + 11 * s + twW },
        { dx: -11 * s, dy: 0, align: "right" as CanvasTextAlign, x1: p[0] - 11 * s - twW, x2: p[0] - 11 * s },
        { dx: 0, dy: -(th * 0.72 + 5 * s), align: "center" as CanvasTextAlign, x1: p[0] - twW / 2, x2: p[0] + twW / 2 },
        { dx: 0, dy: th * 0.72 + 5 * s, align: "center" as CanvasTextAlign, x1: p[0] - twW / 2, x2: p[0] + twW / 2 },
      ];
      let chosen: { o: (typeof offsets)[0]; box: { x1: number; y1: number; x2: number; y2: number } } | null = null;
      for (const o of offsets) {
        const box = { x1: o.x1, x2: o.x2, y1: p[1] + o.dy - th / 2, y2: p[1] + o.dy + th / 2 };
        if (box.x1 < 30 * s || box.x2 > width - 30 * s || box.y1 < safeTop || box.y2 > safeBot) continue;
        if (!settings.collisionAvoidance || !placed.some((b) => rectsOverlap(box, b, 7 * s))) {
          chosen = { o, box };
          break;
        }
      }
      if (!chosen) continue;
      placed.push(chosen.box);
      ctx.globalAlpha = a * (tw.tier === 1 || isActiveDest ? 1 : 0.88);
      ctx.textAlign = chosen.o.align;
      ctx.strokeStyle = isLight ? "rgba(255,255,255,0.9)" : "rgba(4,10,16,0.88)";
      ctx.lineWidth = (tw.tier === 1 ? 6 : 4.5) * s;
      ctx.strokeText(tw.name, p[0] + chosen.o.dx, p[1] + chosen.o.dy);
      ctx.fillStyle = isLight ? "#0f172a" : isActiveDest ? "#ffffff" : "#fffdf5";
      ctx.fillText(tw.name, p[0] + chosen.o.dx, p[1] + chosen.o.dy);
    }
    ctx.restore();
  }

  // Subtle uppercase region labels:
  // - Tier 5 (States/Regions): shown cleanly when zoomed out (z <= 7.6, All-India context!)
  // - Tier 4 (Districts): shown cleanly when zoomed in (z >= 6.8, Kerala/state context!)
  if (settings.showRegionLabels && compiled.towns.length > 0) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    const wantStates = rawCamZ <= 7.6;
    const regionsSorted = compiled.towns
      .filter((r) => (wantStates && r.tier === 5) || (!wantStates && r.tier === 4) || (rawCamZ >= 6.8 && rawCamZ <= 7.6 && (r.tier === 4 || r.tier === 5)))
      .sort((a, b) => b.tier - a.tier); // states take precedence over districts in overlap band

    for (const r of regionsSorted) {
      const p = project(r.lat, r.lng);
      if (p[0] < 60 * s || p[0] > width - 60 * s || p[1] < safeTop + 12 * s || p[1] > safeBot - 12 * s) continue;
      const rFs = Math.round((r.tier === 5 ? 19 : 15.5) * s);
      ctx.font = `700 ${rFs}px Inter, sans-serif`;
      const alphaScale =
        r.tier === 5 ? 1 - smoothstep(6.8, 7.6, rawCamZ) : smoothstep(6.8, 7.5, rawCamZ);
      if (alphaScale <= 0.04) continue;
      const dw = ctx.measureText(r.name).width;
      const box = { x1: p[0] - dw / 2, x2: p[0] + dw / 2, y1: p[1] - rFs * 0.65, y2: p[1] + rFs * 0.65 };
      if (settings.collisionAvoidance && placed.some((b) => rectsOverlap(box, b, 10 * s))) continue;
      placed.push(box);
      ctx.globalAlpha = settings.regionLabelOpacity * alphaScale;
      ctx.strokeStyle = isLight ? "rgba(255,255,255,0.85)" : "rgba(4,10,16,0.82)";
      ctx.lineWidth = (r.tier === 5 ? 4.5 : 3.8) * s;
      ctx.strokeText(r.name.toUpperCase(), p[0], p[1]);
      ctx.fillStyle = isLight ? "rgba(30,41,59,0.88)" : r.tier === 5 ? "rgba(255,248,228,0.95)" : "rgba(255,244,214,0.92)";
      ctx.fillText(r.name.toUpperCase(), p[0], p[1]);
    }
    ctx.restore();
  }

  // 6. THE SINGLE CONTINUOUS GLOWING DOT (never cuts, never disappears, never restarts!)
  if (compiled.legs.length > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(t * settings.dotPulseSpeed);
    const dotTint =
      settings.dotColorMode === "white"
        ? "#e2e8f0"
        : settings.dotColorMode === "custom"
          ? settings.dotCustomColor
          : dot.finished
            ? "#34D399"
            : dot.leg?.resolvedColor || "#34D399";

    ctx.save();
    const rOuter = (settings.dotHaloSize + pulse * 13 + revealBloom * 4) * s;
    const grad = ctx.createRadialGradient(dotPx[0], dotPx[1], 1, dotPx[0], dotPx[1], rOuter);
    grad.addColorStop(0, isLight ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.92)");
    grad.addColorStop(0.28, dotTint);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.globalAlpha = 0.65 + pulse * 0.22;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(dotPx[0], dotPx[1], rOuter, 0, Math.PI * 2);
    ctx.fill();

    if (settings.showRippleRing) {
      const cyc = (t * 1.15) % 1;
      const ringR = (settings.dotSize * 1.5 + cyc * 28) * s;
      ctx.globalAlpha = (1 - cyc) * 0.48;
      ctx.strokeStyle = isLight ? dotTint : "#ffffff";
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.arc(dotPx[0], dotPx[1], ringR, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(dotPx[0], dotPx[1], settings.dotSize * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dotTint;
    ctx.lineWidth = 2.2 * s;
    ctx.stroke();
    ctx.restore();
  }

  // 7. Floating "+XXX km" delta badge + milestone tag pill directly beneath the dot
  if (badgeAlpha > 0.02 && dot.leg) {
    ctx.save();
    ctx.globalAlpha = badgeAlpha;
    const bx = clamp(dotPx[0], 130 * s, width - 130 * s);
    const by = clamp(dotPx[1] + 44 * s, safeTop + 26 * s, safeBot - 68 * s);
    const dText = `+${Math.round(dot.legKm).toLocaleString("en-US")} km`;
    ctx.font = `800 ${Math.round(27 * s)}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.strokeStyle = isLight ? "rgba(255,255,255,0.92)" : "rgba(4,10,18,0.9)";
    ctx.lineWidth = 7 * s;
    ctx.strokeText(dText, bx, by);
    ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
    ctx.fillText(dText, bx, by);

    if (showMilestonePill && dot.leg.tag) {
      const mText = dot.leg.tag;
      const mFs = Math.round(17 * s);
      ctx.font = `700 ${mFs}px Inter, sans-serif`;
      const pillW = ctx.measureText(mText).width + 38 * s;
      const pillH = 30 * s;
      const px = bx - pillW / 2;
      const py = by + 22 * s;
      drawRoundedRect(ctx, px, py, pillW, pillH, 15 * s);
      ctx.fillStyle = isLight ? "rgba(255,255,255,0.9)" : "rgba(6,14,24,0.82)";
      ctx.fill();
      ctx.strokeStyle = dot.leg.resolvedColor;
      ctx.lineWidth = 1.6 * s;
      ctx.stroke();
      ctx.fillStyle = dot.leg.resolvedColor;
      ctx.beginPath();
      ctx.arc(px + 14 * s, py + pillH / 2, 4.4 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
      ctx.textAlign = "left";
      ctx.fillText(mText, px + 26 * s, py + pillH / 2 + 0.5 * s);
    }
    ctx.restore();
  }

  // 8. Top progress hairline + editorial header HUD
  const headerTop = width > height ? 54 * s : 108 * s;
  if (settings.showProgressBar) {
    const barMargin = width > height ? width * 0.28 : 210 * s;
    const barW = width - barMargin * 2;
    const barY = headerTop - 24 * s;
    const prog = clamp((t - compiled.tStart) / Math.max(0.01, compiled.tJourneyEnd - compiled.tStart), 0, 1);
    ctx.save();
    drawRoundedRect(ctx, barMargin, barY, barW, 3.5 * s, 2 * s);
    ctx.fillStyle = isLight ? "rgba(15,23,42,0.18)" : "rgba(255,255,255,0.18)";
    ctx.fill();
    if (prog > 0.002) {
      const gr = ctx.createLinearGradient(barMargin, 0, barMargin + barW, 0);
      gr.addColorStop(0, "#ff6b6b");
      gr.addColorStop(0.28, "#fbbf24");
      gr.addColorStop(0.54, "#34d399");
      gr.addColorStop(0.78, "#38bdf8");
      gr.addColorStop(1, "#a78bfa");
      drawRoundedRect(ctx, barMargin, barY, barW * prog, 3.5 * s, 2 * s);
      ctx.fillStyle = gr;
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  let curY = headerTop;
  const textShadowColor = isLight ? "rgba(255,255,255,0.65)" : "rgba(0,0,0,0.78)";

  if (settings.showKmCounter) {
    const kFs = Math.round((width > height ? settings.counterSize * 0.72 : settings.counterSize) * s);
    ctx.font = `900 ${kFs}px "${settings.counterFont}", Inter, sans-serif`;
    ctx.shadowColor = textShadowColor;
    ctx.shadowBlur = 24 * s;
    ctx.shadowOffsetY = 3 * s;
    ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
    ctx.fillText(formatKm(dot.cumKm), width / 2, curY);
    curY += kFs * 1.08;
  }

  if (settings.showDateHeader) {
    const dFs = Math.round((width > height ? 24 : 31) * s);
    ctx.font = `600 ${dFs}px Inter, sans-serif`;
    ctx.shadowBlur = 14 * s;
    ctx.shadowOffsetY = 2 * s;
    ctx.fillStyle = isLight ? "rgba(15,23,42,0.88)" : "rgba(255,255,255,0.94)";
    let sub = "";
    if (settings.subtitleMode === "custom" && settings.customSubtitle.trim()) {
      sub = settings.customSubtitle.trim();
    } else if (settings.subtitleMode === "trips-and-range" || t >= compiled.tJourneyEnd + 0.35) {
      sub = `${compiled.totalTrips.toLocaleString("en-US")} trips · ${compiled.dateSpanLabel}`;
    } else {
      sub = formatMonthYear(dot.dateIso) || compiled.dateSpanLabel;
    }
    ctx.fillText(sub, width / 2, curY);
    curY += dFs * 1.38;
  }

  if (settings.showTitle && settings.title.trim()) {
    const tFs = Math.round((width > height ? settings.titleSize * 0.78 : settings.titleSize) * s);
    ctx.font = `600 ${tFs}px "${settings.titleFont}", "Playfair Display", Georgia, serif`;
    ctx.shadowBlur = 18 * s;
    ctx.shadowOffsetY = 2 * s;
    ctx.fillStyle = isLight ? "#0f172a" : "#fffdf7";
    ctx.fillText(settings.title.trim(), width / 2, curY);
  }
  ctx.restore();

  // 9. Finale Mode Summary Capsule (top 4 modes for clean airy capsule matching reference master!)
  const visibleModes = compiled.modeStats.filter((m) => m.visible && m.km > 0).slice(0, 4);
  if (settings.showModePill && visibleModes.length > 0) {
    const pillA = settings.finalRevealEnabled ? smoothstep(compiled.tJourneyEnd + 0.7, compiled.tZoomEnd + 0.1, t) : 1;
    if (pillA > 0.02) {
      const mFs = Math.round(20 * s);
      ctx.save();
      ctx.globalAlpha = pillA;
      ctx.font = `600 ${mFs}px Inter, sans-serif`;
      const parts = visibleModes.map((m) => `${m.label || MODE_META[m.mode].short} ${m.km.toLocaleString("en-US")} km`);
      const text = parts.join("   ·   ");
      const tw = ctx.measureText(text).width;
      const pW = Math.min(width - 64 * s, tw + 56 * s);
      const pH = 48 * s;
      const px = (width - pW) / 2;
      const py = height - (width > height ? 78 * s : 126 * s);
      drawRoundedRect(ctx, px, py, pW, pH, pH / 2);
      ctx.fillStyle = isLight ? "rgba(255,255,255,0.82)" : "rgba(6,14,24,0.72)";
      ctx.fill();
      ctx.strokeStyle = isLight ? "rgba(15,23,42,0.14)" : "rgba(255,255,255,0.18)";
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();
      ctx.fillStyle = isLight ? "#0f172a" : "rgba(255,255,255,0.95)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, width / 2, py + pH / 2 + 0.5 * s, pW - 28 * s);
      ctx.restore();
    }
  }

  // 10. Clean subtle satellite imagery attribution pill
  if (settings.showAttribution) {
    ctx.save();
    const aFs = Math.round(13.5 * s);
    ctx.font = `500 ${aFs}px Inter, sans-serif`;
    const attrText = spec.attribution;
    const tw = ctx.measureText(attrText).width;
    const pW = tw + 26 * s;
    const pH = 26 * s;
    const px = (width - pW) / 2;
    const py = height - 46 * s;
    drawRoundedRect(ctx, px, py, pW, pH, 13 * s);
    ctx.fillStyle = isLight ? "rgba(255,255,255,0.72)" : "rgba(4,10,18,0.56)";
    ctx.fill();
    ctx.fillStyle = isLight ? "rgba(15,23,42,0.72)" : "rgba(255,255,255,0.72)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(attrText, width / 2, py + pH / 2 + 0.5 * s);
    ctx.restore();
  }
}
