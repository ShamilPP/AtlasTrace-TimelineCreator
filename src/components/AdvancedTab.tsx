import React, { useState } from "react";
import { ChevronDown, Camera, Sparkles, Map as MapIcon, Type, Film, RotateCcw, Plus, X } from "lucide-react";
import { CounterFontId, CurveStyleId, LabelDensityId, PacingStyleId, QualityId, TitleFontId, VideoSettings } from "../types";
import { DEFAULT_RAINBOW_PALETTE, QUALITY_BITRATES } from "../utils/presets";

interface AdvancedTabProps {
  settings: VideoSettings;
  onChange: (patch: Partial<VideoSettings>) => void;
  onResetSettings: () => void;
  onRebuildLegs: () => void;
}

const Section: React.FC<{
  title: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ title, icon, open, onToggle, children }) => (
  <div className="overflow-hidden rounded-2xl border border-white/8 bg-white/[0.025]">
    <button
      onClick={onToggle}
      className="flex w-full items-center justify-between px-3.5 py-3 text-left transition hover:bg-white/[0.04]"
    >
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-slate-200">
        {icon}
        {title}
      </div>
      <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
    {open && <div className="space-y-4 border-t border-white/8 px-3.5 py-4">{children}</div>}
  </div>
);

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, unit = "", onChange }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-slate-300">{label}</span>
      <span className="font-mono font-semibold text-emerald-300">
        {step < 1 ? value.toFixed(step < 0.05 ? 3 : step < 0.2 ? 2 : 1) : value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="studio-slider"
    />
  </div>
);

const ToggleRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }> = ({
  label,
  checked,
  onChange,
  hint,
}) => (
  <div className="flex items-center justify-between gap-2">
    <div>
      <div className="text-xs font-medium text-slate-200">{label}</div>
      {hint && <div className="text-[10px] text-slate-500">{hint}</div>}
    </div>
    <button
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition ${checked ? "bg-emerald-500" : "bg-slate-700"}`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
          checked ? "left-[18px]" : "left-0.5"
        }`}
      />
    </button>
  </div>
);

export const AdvancedTab: React.FC<AdvancedTabProps> = ({ settings, onChange, onResetSettings, onRebuildLegs }) => {
  const [open, setOpen] = useState<Record<string, boolean>>({
    camera: true,
    routes: true,
    map: false,
    type: false,
    export: true,
  });
  const toggle = (k: string) => setOpen((p) => ({ ...p, [k]: !p[k] }));

  return (
    <div className="space-y-3 pb-8">
      {/* Camera & Motion */}
      <Section
        title="Camera & Motion"
        icon={<Camera className="h-3.5 w-3.5 text-cyan-400" />}
        open={open.camera}
        onToggle={() => toggle("camera")}
      >
        <SliderRow label="Local Follow Zoom" value={settings.followZoomLocal} min={6} max={12.5} step={0.1} onChange={(v) => onChange({ followZoomLocal: v })} />
        <SliderRow label="Long-Trip Zoom" value={settings.followZoomLong} min={4} max={11.5} step={0.1} onChange={(v) => onChange({ followZoomLong: v })} />
        <SliderRow label="Camera Smoothing" value={settings.cameraSmoothing} min={0.1} max={1.4} step={0.05} onChange={(v) => onChange({ cameraSmoothing: v })} />
        <SliderRow label="Opening Hold" value={settings.openingHold} min={0} max={1.5} step={0.05} unit="s" onChange={(v) => onChange({ openingHold: v })} />
        <ToggleRow label="Final Zoom-Out Reveal" checked={settings.finalRevealEnabled} onChange={(v) => onChange({ finalRevealEnabled: v })} />
        {settings.finalRevealEnabled && (
          <>
            <SliderRow label="Zoom-Out Duration" value={settings.zoomOutDuration} min={1} max={6} step={0.1} unit="s" onChange={(v) => onChange({ zoomOutDuration: v })} />
            <SliderRow label="Final Hold Duration" value={settings.holdDuration} min={0.5} max={8} step={0.1} unit="s" onChange={(v) => onChange({ holdDuration: v })} />
            <SliderRow label="Final Zoom Adjust" value={settings.finalZoomOffset} min={-1.2} max={1.0} step={0.05} onChange={(v) => onChange({ finalZoomOffset: v })} />
            <ToggleRow label="Subtle Finale Drift" checked={settings.finaleDrift} onChange={(v) => onChange({ finaleDrift: v })} />
          </>
        )}
        <div className="space-y-1.5">
          <div className="text-[11px] text-slate-300">Pacing Curve</div>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/[0.04] p-1 text-[11px] font-semibold">
            {(
              [
                ["uniform", "Uniform"],
                ["balanced", "Balanced"],
                ["highlights", "Highlights"],
              ] as Array<[PacingStyleId, string]>
            ).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => onChange({ pacingStyle: id })}
                className={`rounded-md py-1.5 transition ${
                  settings.pacingStyle === id ? "bg-white/15 text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </Section>

      {/* Routes & Glowing Dot */}
      <Section
        title="Routes & Glowing Dot"
        icon={<Sparkles className="h-3.5 w-3.5 text-emerald-400" />}
        open={open.routes}
        onToggle={() => toggle("routes")}
      >
        <div className="space-y-1.5">
          <div className="text-[11px] text-slate-300">Line Curve Style</div>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/[0.04] p-1 text-[11px] font-semibold">
            {(
              [
                ["smooth", "Smooth GPS"],
                ["straight", "Straight"],
                ["arc", "Flight Arc"],
              ] as Array<[CurveStyleId, string]>
            ).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => onChange({ curveStyle: id })}
                className={`rounded-md py-1.5 transition ${
                  settings.curveStyle === id ? "bg-white/15 text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        <SliderRow label="Active Line Width" value={settings.activeLineWidth} min={2} max={10} step={0.2} unit="px" onChange={(v) => onChange({ activeLineWidth: v })} />
        <SliderRow label="Completed Line Width" value={settings.completedLineWidth} min={1} max={6} step={0.2} unit="px" onChange={(v) => onChange({ completedLineWidth: v })} />
        <SliderRow label="Glow Intensity" value={settings.glowIntensity} min={0} max={2} step={0.05} onChange={(v) => onChange({ glowIntensity: v })} />
        <SliderRow label="Completed Opacity" value={settings.completedOpacity} min={0.15} max={1} step={0.05} onChange={(v) => onChange({ completedOpacity: v })} />
        <SliderRow label="Finale Bloom Boost" value={settings.finaleBloom} min={0} max={0.8} step={0.05} onChange={(v) => onChange({ finaleBloom: v })} />
        <ToggleRow label="Braided Corridor Fanning" hint="Separates repeated commute routes" checked={settings.corridorFan} onChange={(v) => onChange({ corridorFan: v })} />
        {settings.corridorFan && (
          <SliderRow label="Fan Spread" value={settings.corridorFanSpread} min={0.005} max={0.06} step={0.002} unit="°" onChange={(v) => onChange({ corridorFanSpread: v })} />
        )}
        <div className="border-t border-white/8 pt-3 space-y-3">
          <SliderRow label="Glowing Dot Size" value={settings.dotSize} min={4} max={14} step={0.2} unit="px" onChange={(v) => onChange({ dotSize: v })} />
          <SliderRow label="Halo Aura Size" value={settings.dotHaloSize} min={14} max={56} step={1} unit="px" onChange={(v) => onChange({ dotHaloSize: v })} />
          <SliderRow label="Pulse Speed" value={settings.dotPulseSpeed} min={0} max={10} step={0.2} onChange={(v) => onChange({ dotPulseSpeed: v })} />
          <ToggleRow label="Expanding Ripple Ring" checked={settings.showRippleRing} onChange={(v) => onChange({ showRippleRing: v })} />
          <div className="space-y-1.5">
            <div className="text-[11px] text-slate-300">Dot Halo Color</div>
            <div className="flex items-center gap-1.5">
              {(["active", "white", "custom"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => onChange({ dotColorMode: m })}
                  className={`flex-1 rounded-lg border py-1.5 text-[11px] font-semibold capitalize transition ${
                    settings.dotColorMode === m
                      ? "border-emerald-400/60 bg-emerald-500/12 text-white"
                      : "border-white/8 bg-white/[0.03] text-slate-400"
                  }`}
                >
                  {m}
                </button>
              ))}
              {settings.dotColorMode === "custom" && (
                <input
                  type="color"
                  value={settings.dotCustomColor}
                  onChange={(e) => onChange({ dotCustomColor: e.target.value })}
                  className="swatch-input h-8 w-8 shrink-0"
                />
              )}
            </div>
          </div>
        </div>
        <div className="border-t border-white/8 pt-3 space-y-3">
          <SliderRow label="Trip Chapter Merge (km)" value={settings.legMergeKm} min={15} max={220} step={5} unit=" km" onChange={(v) => onChange({ legMergeKm: v })} />
          <ToggleRow label="Filter GPS Teleport Glitches" checked={settings.filterGlitches} onChange={(v) => onChange({ filterGlitches: v })} />
          {settings.filterGlitches && (
            <SliderRow label="Max Speed Threshold" value={settings.maxGlitchSpeedKmh} min={80} max={1100} step={10} unit=" km/h" onChange={(v) => onChange({ maxGlitchSpeedKmh: v })} />
          )}
          <button
            onClick={onRebuildLegs}
            className="w-full rounded-xl border border-cyan-500/30 bg-cyan-500/10 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
          >
            Re-cluster Routes from Source JSON
          </button>
        </div>
      </Section>

      {/* Map & Atmosphere */}
      <Section
        title="Map & Atmosphere"
        icon={<MapIcon className="h-3.5 w-3.5 text-amber-400" />}
        open={open.map}
        onToggle={() => toggle("map")}
      >
        <SliderRow label="3D Hillshade Relief" value={settings.hillshadeStrength} min={0} max={1.0} step={0.05} onChange={(v) => onChange({ hillshadeStrength: v })} />
        <SliderRow label="Ocean / Shadow Deepening" value={settings.oceanDarken} min={0} max={1} step={0.05} onChange={(v) => onChange({ oceanDarken: v })} />
        <SliderRow label="Land Saturation" value={settings.landSaturation} min={0.6} max={1.7} step={0.05} onChange={(v) => onChange({ landSaturation: v })} />
        <SliderRow label="Land Brightness" value={settings.landBrightness} min={0.55} max={1.25} step={0.05} onChange={(v) => onChange({ landBrightness: v })} />
        <SliderRow label="Top Header Vignette" value={settings.vignetteTop} min={0} max={0.95} step={0.05} onChange={(v) => onChange({ vignetteTop: v })} />
        <SliderRow label="Bottom Footer Vignette" value={settings.vignetteBottom} min={0} max={0.95} step={0.05} onChange={(v) => onChange({ vignetteBottom: v })} />
        <SliderRow label="Edge Vignette" value={settings.vignetteEdges} min={0} max={0.7} step={0.05} onChange={(v) => onChange({ vignetteEdges: v })} />
        <ToggleRow label="Country / District Borders" checked={settings.showBorders} onChange={(v) => onChange({ showBorders: v })} />
        {settings.showBorders && (
          <SliderRow label="Border Opacity" value={settings.borderOpacity} min={0.08} max={0.75} step={0.02} onChange={(v) => onChange({ borderOpacity: v })} />
        )}
        <ToggleRow label="Ultra HD Tile Zoom (+1)" hint="Sharper tiles, slightly larger download" checked={settings.tileZoomBoost === 1} onChange={(v) => onChange({ tileZoomBoost: v ? 1 : 0 })} />
        <ToggleRow label="Map Attribution Credit" hint="Recommended for Esri / OSM license" checked={settings.showAttribution} onChange={(v) => onChange({ showAttribution: v })} />
      </Section>

      {/* Typography & Labels */}
      <Section
        title="Typography & Palette"
        icon={<Type className="h-3.5 w-3.5 text-violet-400" />}
        open={open.type}
        onToggle={() => toggle("type")}
      >
        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className="mb-1 block text-[10px] text-slate-400">Counter Font</span>
            <select
              value={settings.counterFont}
              onChange={(e) => onChange({ counterFont: e.target.value as CounterFontId })}
              className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white outline-none"
            >
              <option value="Inter">Inter</option>
              <option value="Outfit">Outfit</option>
              <option value="JetBrains Mono">JetBrains Mono</option>
            </select>
          </div>
          <div>
            <span className="mb-1 block text-[10px] text-slate-400">Title Font</span>
            <select
              value={settings.titleFont}
              onChange={(e) => onChange({ titleFont: e.target.value as TitleFontId })}
              className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white outline-none"
            >
              <option value="Playfair Display">Playfair Display</option>
              <option value="EB Garamond">EB Garamond</option>
              <option value="Inter">Inter</option>
              <option value="Oswald">Oswald</option>
            </select>
          </div>
        </div>
        <SliderRow label="Counter Size" value={settings.counterSize} min={60} max={136} step={2} unit="px" onChange={(v) => onChange({ counterSize: v })} />
        <SliderRow label="Title Size" value={settings.titleSize} min={28} max={70} step={1} unit="px" onChange={(v) => onChange({ titleSize: v })} />
        <div className="space-y-1.5">
          <div className="text-[11px] text-slate-300">Location Label Density</div>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/[0.04] p-1 text-[11px] font-semibold">
            {(["minimal", "balanced", "detailed"] as LabelDensityId[]).map((d) => (
              <button
                key={d}
                onClick={() => onChange({ labelDensity: d })}
                className={`rounded-md py-1.5 capitalize transition ${
                  settings.labelDensity === d ? "bg-white/15 text-white" : "text-slate-400"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
        <ToggleRow label="Region / District Labels" checked={settings.showRegionLabels} onChange={(v) => onChange({ showRegionLabels: v })} />
        {settings.showRegionLabels && (
          <SliderRow label="Region Opacity" value={settings.regionLabelOpacity} min={0.2} max={1} step={0.05} onChange={(v) => onChange({ regionLabelOpacity: v })} />
        )}
        <ToggleRow label="Show All Places From Start" hint="Keep place names steady from 0s (no pop-in/out)" checked={settings.alwaysShowLocations} onChange={(v) => onChange({ alwaysShowLocations: v })} />
        <ToggleRow label="4-Way Anti-Collision Engine" hint="Prevents overlapping city names" checked={settings.collisionAvoidance} onChange={(v) => onChange({ collisionAvoidance: v })} />

        {/* Custom Rainbow Palette Editor */}
        <div className="space-y-2 border-t border-white/8 pt-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-300">Custom Route Palette</span>
            <button
              onClick={() => onChange({ customPalette: [...DEFAULT_RAINBOW_PALETTE] })}
              className="text-[10px] font-semibold text-slate-400 hover:text-white"
            >
              Reset
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {settings.customPalette.map((hex, i) => (
              <div key={i} className="group relative">
                <input
                  type="color"
                  value={hex}
                  onChange={(e) => {
                    const next = settings.customPalette.slice();
                    next[i] = e.target.value;
                    onChange({ customPalette: next, colorMode: "rainbow" });
                  }}
                  className="swatch-input h-7 w-7"
                />
                {settings.customPalette.length > 2 && (
                  <button
                    onClick={() => {
                      const next = settings.customPalette.filter((_, idx) => idx !== i);
                      onChange({ customPalette: next, colorMode: "rainbow" });
                    }}
                    className="absolute -right-1 -top-1 hidden h-3.5 w-3.5 items-center justify-center rounded-full bg-rose-500 text-white group-hover:flex"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            ))}
            <button
              onClick={() => onChange({ customPalette: [...settings.customPalette, "#22D3EE"], colorMode: "rainbow" })}
              className="flex h-7 w-7 items-center justify-center rounded-md border border-dashed border-white/25 text-slate-400 hover:border-white/50 hover:text-white"
              title="Add color"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </Section>

      {/* Export & Encoding */}
      <Section
        title="Export & Encoding"
        icon={<Film className="h-3.5 w-3.5 text-rose-400" />}
        open={open.export}
        onToggle={() => toggle("export")}
      >
        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className="mb-1 block text-[10px] text-slate-400">Resolution</span>
            <select
              value={settings.resolution}
              onChange={(e) => onChange({ resolution: e.target.value as VideoSettings["resolution"] })}
              className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white outline-none"
            >
              <option value="1080p">1080p Full HD</option>
              <option value="720p">720p Fast HD</option>
            </select>
          </div>
          <div>
            <span className="mb-1 block text-[10px] text-slate-400">Frame Rate</span>
            <select
              value={settings.fps}
              onChange={(e) => onChange({ fps: Number(e.target.value) as 24 | 30 | 60 })}
              className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white outline-none"
            >
              <option value={24}>24 fps (Cinema)</option>
              <option value={30}>30 fps (Standard)</option>
              <option value={60}>60 fps (Ultra Smooth)</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className="mb-1 block text-[10px] text-slate-400">Quality / Bitrate</span>
            <select
              value={settings.quality}
              onChange={(e) => onChange({ quality: e.target.value as QualityId })}
              className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white outline-none"
            >
              {(Object.keys(QUALITY_BITRATES) as QualityId[]).map((q) => (
                <option key={q} value={q}>
                  {QUALITY_BITRATES[q].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <span className="mb-1 block text-[10px] text-slate-400">Format</span>
            <select
              value={settings.exportFormat}
              onChange={(e) => onChange({ exportFormat: e.target.value as VideoSettings["exportFormat"] })}
              className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white outline-none"
            >
              <option value="auto">Auto (MP4 H.264)</option>
              <option value="mp4">Force MP4</option>
              <option value="webm">WebM (VP9)</option>
            </select>
          </div>
        </div>
      </Section>

      <button
        onClick={onResetSettings}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Reset All Visual Settings
      </button>
    </div>
  );
};
