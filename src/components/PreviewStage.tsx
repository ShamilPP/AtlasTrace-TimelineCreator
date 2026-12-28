import React, { useEffect, useRef } from "react";
import { Play, Pause, RotateCcw, Crosshair, X, VolumeX } from "lucide-react";
import { CompiledTimeline, LatLng, PrivacyZone, VideoSettings } from "../types";
import { ASPECT_SPECS } from "../utils/presets";
import { OfflineBorders } from "../utils/assets";
import { mercatorWorldPx, unprojectWorldPx } from "../utils/geo";
import { getCameraAt, getEffectiveZoom, renderTimelineFrame } from "../utils/renderer";
import { TileManager } from "../utils/tileManager";

export type MapPickMode = null | "label" | "privacy" | "stop";

interface PreviewStageProps {
  compiled: CompiledTimeline;
  settings: VideoSettings;
  tiles: TileManager;
  borders: OfflineBorders | null;
  currentTime: number;
  isPlaying: boolean;
  speed: number;
  tileVersion: number;
  showPrivacyOverlay: boolean;
  privacyZones: PrivacyZone[];
  highlightLegId: string | null;
  pickMode: MapPickMode;
  onCancelPick: () => void;
  onMapPick: (coord: LatLng) => void;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onRestart: () => void;
  onSpeedChange: (s: number) => void;
}

export const PreviewStage: React.FC<PreviewStageProps> = ({
  compiled,
  settings,
  tiles,
  borders,
  currentTime,
  isPlaying,
  speed,
  tileVersion,
  showPrivacyOverlay,
  privacyZones,
  highlightLegId,
  pickMode,
  onCancelPick,
  onMapPick,
  onTogglePlay,
  onSeek,
  onRestart,
  onSpeedChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const spec = ASPECT_SPECS[settings.aspect];
  // Preview renders at crisp 720p base (instant 60fps!) matching exact aspect ratio & layout scale!
  const [pw, ph] = spec.res["720p"];

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
    }
    const ctx = cv.getContext("2d", { alpha: false });
    if (!ctx) return;
    renderTimelineFrame(ctx, pw, ph, currentTime, compiled, settings, tiles, borders, {
      showPrivacyOverlay,
      privacyZones,
      highlightLegId,
    });
  }, [
    pw,
    ph,
    currentTime,
    compiled,
    settings,
    tiles,
    borders,
    tileVersion,
    showPrivacyOverlay,
    privacyZones,
    highlightLegId,
  ]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!pickMode || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const rx = ((e.clientX - rect.left) / rect.width) * pw;
    const ry = ((e.clientY - rect.top) / rect.height) * ph;
    const [camLat, camLng, rawCamZ] = getCameraAt(compiled, currentTime);
    const camZ = getEffectiveZoom(rawCamZ, pw, ph);
    const [camWx, camWy] = mercatorWorldPx(camLat, camLng, camZ);
    const wx = camWx + (rx - pw / 2);
    const wy = camWy + (ry - ph / 2);
    const ll = unprojectWorldPx(wx, wy, camZ);
    onMapPick(ll);
  };

  const progress = compiled.tTotal > 0 ? (currentTime / compiled.tTotal) * 100 : 0;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col items-center justify-between overflow-hidden bg-[#04070d] px-4 py-4">
      {/* Pick Mode Floating Banner */}
      {pickMode && (
        <div className="absolute top-4 z-20 flex items-center gap-2.5 rounded-full border border-emerald-400/50 bg-slate-950/90 px-4 py-2 text-xs font-semibold text-emerald-200 shadow-xl backdrop-blur">
          <Crosshair className="h-4 w-4 animate-pulse text-emerald-400" />
          Click anywhere on the map to place{" "}
          {pickMode === "label" ? "a new Location Label" : pickMode === "privacy" ? "a Privacy Mask Zone" : "a new Trip Stop"}
          <button
            onClick={onCancelPick}
            className="ml-1 rounded-full bg-white/10 p-1 text-slate-300 hover:bg-white/20 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Ambient Canvas Stage */}
      <div className="flex min-h-0 w-full flex-1 items-center justify-center py-1">
        <div
          className="relative flex max-h-full max-w-full items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#061522] shadow-[0_24px_80px_rgba(0,0,0,0.85)]"
          style={{
            aspectRatio: `${pw} / ${ph}`,
            height: ph >= pw ? "100%" : "auto",
            width: pw > ph ? "100%" : "auto",
            maxHeight: "100%",
            maxWidth: "100%",
          }}
        >
          <canvas
            ref={canvasRef}
            width={pw}
            height={ph}
            onClick={handleCanvasClick}
            className={`h-full w-full block ${pickMode ? "cursor-crosshair" : "cursor-default"}`}
          />
          {compiled.legs.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/45 p-6 text-center backdrop-blur-[2px]">
              <div className="rounded-2xl border border-white/15 bg-slate-950/85 px-6 py-4">
                <div className="text-sm font-bold text-white">Blank Timeline Ready</div>
                <p className="mt-1 text-xs text-slate-400">
                  Open the <strong>Timeline</strong> tab on the right and click <strong>+ Add Trip</strong> to begin.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Transport & Visual Color-Coded Scrubber */}
      <div className="mt-3 w-full max-w-3xl shrink-0 rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 backdrop-blur-xl">
        {/* Colored leg timeline track */}
        <div
          className="relative mb-2.5 h-3 w-full cursor-pointer overflow-hidden rounded-full bg-white/10"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            onSeek(frac * compiled.tTotal);
          }}
        >
          {compiled.legs.map((lg) => {
            const left = (lg.t0 / compiled.tTotal) * 100;
            const width = Math.max(0.4, ((lg.t1 - lg.t0) / compiled.tTotal) * 100);
            return (
              <div
                key={lg.id}
                title={`${lg.isoStart} · ${lg.tag || lg.mode} (+${Math.round(lg.distanceKm)} km)`}
                className="absolute top-0 h-full opacity-75 transition-opacity hover:opacity-100"
                style={{ left: `${left}%`, width: `${width}%`, background: lg.resolvedColor }}
              />
            );
          })}
          {/* Final reveal marker */}
          {settings.finalRevealEnabled && (
            <div
              className="pointer-events-none absolute top-0 h-full bg-white/18"
              style={{
                left: `${(compiled.tJourneyEnd / compiled.tTotal) * 100}%`,
                right: 0,
              }}
              title="Zoom-out reveal"
            />
          )}
          {/* Milestone diamonds */}
          {compiled.legs
            .filter((l) => l.isMilestone)
            .map((l) => (
              <div
                key={`ms_${l.id}`}
                className="pointer-events-none absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-slate-950 bg-white shadow"
                style={{ left: `${(((l.t0 + l.t1) / 2) / compiled.tTotal) * 100}%` }}
              />
            ))}
          {/* Playhead */}
          <div
            className="pointer-events-none absolute top-0 h-full w-[3px] -translate-x-1/2 rounded-full bg-white shadow-[0_0_8px_#fff]"
            style={{ left: `${progress}%` }}
          />
        </div>

        {/* Buttons Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={onTogglePlay}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25 transition hover:bg-emerald-400 active:scale-95"
              title="Play / Pause (Space)"
            >
              {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
            </button>
            <button
              onClick={onRestart}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white"
              title="Restart"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <span
              className="ml-1 text-xs font-semibold text-slate-200 tabular-nums"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {currentTime.toFixed(1)}s <span className="text-slate-500">/ {compiled.tTotal.toFixed(1)}s</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1 rounded-lg bg-white/5 p-0.5 text-[11px] font-semibold sm:flex">
              {[0.5, 1, 2].map((sp) => (
                <button
                  key={sp}
                  onClick={() => onSpeedChange(sp)}
                  className={`rounded-md px-2 py-1 transition ${
                    speed === sp ? "bg-white/15 text-white" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {sp}×
                </button>
              ))}
            </div>
            <div className="hidden items-center gap-1 rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-400 md:flex">
              <VolumeX className="h-3 w-3" />
              Silent · {spec.label}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
