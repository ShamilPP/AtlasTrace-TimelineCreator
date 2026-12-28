import React from "react";
import { ShieldCheck, Calendar, Palette, Maximize2 } from "lucide-react";
import { AspectId, ColorModeId, MapStyleId, PrivacyZone, TimelineSourceMeta, VideoSettings } from "../types";
import { ASPECT_SPECS, COLOR_PALETTES, MAP_STYLES } from "../utils/presets";

interface SimpleTabProps {
  settings: VideoSettings;
  onChange: (patch: Partial<VideoSettings>) => void;
  meta: TimelineSourceMeta;
  privacyZones: PrivacyZone[];
  privacyMinDistKm: number | null;
  privacyCollapsed?: boolean;
  autoMatchedPlacesCount?: number;
  onRebuildFromDates: (from: string, to: string) => void;
}

const LENGTH_PRESETS = [15, 28, 45, 60];

export const SimpleTab: React.FC<SimpleTabProps> = ({
  settings,
  onChange,
  meta,
  privacyZones,
  privacyMinDistKm,
  privacyCollapsed,
  autoMatchedPlacesCount,
  onRebuildFromDates,
}) => {
  const homeCount = privacyZones.filter((z) => z.kind === "HOME" && z.enabled).length;
  const workCount = privacyZones.filter((z) => z.kind === "WORK" && z.enabled).length;

  return (
    <div className="space-y-6 pb-8">
      {/* Title & Subtitle */}
      <section className="space-y-3">
        <label className="block text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
          Title &amp; Header
        </label>
        <input
          type="text"
          value={settings.title}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder="My Travel Timeline 2026"
          className="w-full rounded-xl border border-white/10 bg-slate-900/90 px-3.5 py-2.5 text-sm font-medium text-white placeholder-slate-500 outline-none focus:border-emerald-400/70"
        />
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-white/[0.04] p-1 text-[11px] font-semibold">
          {(
            [
              ["auto-date", "Live Date"],
              ["trips-and-range", "Trips & Span"],
              ["custom", "Custom"],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              onClick={() => onChange({ subtitleMode: id })}
              className={`rounded-lg py-1.5 transition ${
                settings.subtitleMode === id ? "bg-white/15 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        {settings.subtitleMode === "custom" && (
          <input
            type="text"
            value={settings.customSubtitle}
            onChange={(e) => onChange({ customSubtitle: e.target.value })}
            placeholder="e.g. A year across India"
            className="w-full rounded-xl border border-white/10 bg-slate-900/90 px-3.5 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400/70"
          />
        )}
      </section>

      {/* Video Length */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Video Length
          </label>
          <span
            className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-300 tabular-nums"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {settings.durationSec}s
          </span>
        </div>
        <input
          type="range"
          min={8}
          max={120}
          step={1}
          value={settings.durationSec}
          onChange={(e) => onChange({ durationSec: Number(e.target.value) })}
          className="studio-slider"
        />
        <div className="grid grid-cols-4 gap-1.5">
          {LENGTH_PRESETS.map((sec) => (
            <button
              key={sec}
              onClick={() => onChange({ durationSec: sec })}
              className={`rounded-lg border py-1.5 text-xs font-semibold transition ${
                settings.durationSec === sec
                  ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                  : "border-white/8 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
              }`}
            >
              {sec}s
            </button>
          ))}
        </div>
      </section>

      {/* Aspect Ratio */}
      <section className="space-y-2.5">
        <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
          <Maximize2 className="h-3.5 w-3.5" />
          Aspect Ratio
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(ASPECT_SPECS) as AspectId[]).map((id) => {
            const spec = ASPECT_SPECS[id];
            const active = settings.aspect === id;
            return (
              <button
                key={id}
                onClick={() => onChange({ aspect: id })}
                className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition ${
                  active
                    ? "border-emerald-400/60 bg-emerald-500/12 text-white"
                    : "border-white/8 bg-white/[0.025] text-slate-300 hover:bg-white/[0.06]"
                }`}
              >
                <div
                  className={`shrink-0 rounded-sm border ${
                    active ? "border-emerald-300 bg-emerald-400/20" : "border-slate-500/60 bg-white/5"
                  }`}
                  style={{
                    width: id === "16:9" ? 24 : id === "1:1" ? 18 : id === "4:5" ? 16 : 13,
                    height: id === "16:9" ? 14 : id === "1:1" ? 18 : id === "4:5" ? 20 : 23,
                  }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight">{spec.label}</div>
                  <div className="truncate text-[10px] text-slate-400">{spec.sub}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Date Range */}
      {meta.format !== "manual" && meta.minDate && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              Date Range
            </label>
            <div className="flex gap-1">
              {meta.minDate.slice(0, 4) !== meta.maxDate.slice(0, 4) && (
                <button
                  onClick={() => {
                    const y = meta.maxDate.slice(0, 4);
                    onRebuildFromDates(`${y}-01-01`, `${y}-12-31`);
                  }}
                  className="rounded-md bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-300 hover:bg-cyan-500/25"
                >
                  {meta.maxDate.slice(0, 4)} Only
                </button>
              )}
              {(settings.dateFrom || settings.dateTo) && (
                <button
                  onClick={() => onRebuildFromDates("", "")}
                  className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-300 hover:bg-white/20"
                >
                  All
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="mb-1 block text-[10px] text-slate-500">From</span>
              <input
                type="date"
                value={settings.dateFrom || meta.minDate}
                min={meta.minDate}
                max={meta.maxDate}
                onChange={(e) => onRebuildFromDates(e.target.value, settings.dateTo)}
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-400/60"
              />
            </div>
            <div>
              <span className="mb-1 block text-[10px] text-slate-500">To</span>
              <input
                type="date"
                value={settings.dateTo || meta.maxDate}
                min={meta.minDate}
                max={meta.maxDate}
                onChange={(e) => onRebuildFromDates(settings.dateFrom, e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-400/60"
              />
            </div>
          </div>
        </section>
      )}

      {/* Map Style */}
      <section className="space-y-2.5">
        <label className="block text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
          Map Style
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(MAP_STYLES) as MapStyleId[]).map((id) => {
            const st = MAP_STYLES[id];
            const active = settings.mapStyle === id;
            return (
              <button
                key={id}
                onClick={() => onChange({ mapStyle: id })}
                className={`overflow-hidden rounded-xl border text-left transition ${
                  active ? "border-emerald-400/75 ring-1 ring-emerald-400/40" : "border-white/10 hover:border-white/25"
                }`}
              >
                <div className="h-11 w-full" style={{ background: st.swatch }} />
                <div className="bg-slate-900/90 px-2.5 py-2">
                  <div className="text-xs font-bold text-white">{st.label}</div>
                  <div className="truncate text-[10px] text-slate-400">{st.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Route Color Theme */}
      <section className="space-y-2.5">
        <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
          <Palette className="h-3.5 w-3.5" />
          Route Colours
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(["rainbow", "mode", "sunset", "ocean", "cyber", "gold"] as ColorModeId[]).map((id) => {
            const active = settings.colorMode === id;
            const swatches =
              id === "mode"
                ? ["#FF6B6B", "#38BDF8", "#34D399", "#FBBF24"]
                : COLOR_PALETTES[id].colors.slice(0, 5);
            const label = id === "mode" ? "By Mode" : COLOR_PALETTES[id].label;
            return (
              <button
                key={id}
                onClick={() => onChange({ colorMode: id })}
                className={`rounded-xl border p-2.5 text-left transition ${
                  active ? "border-emerald-400/65 bg-emerald-500/10" : "border-white/8 bg-white/[0.025] hover:bg-white/[0.06]"
                }`}
              >
                <div className="mb-1.5 flex gap-1">
                  {swatches.map((hex) => (
                    <span key={hex} className="h-2.5 flex-1 rounded-full" style={{ background: hex }} />
                  ))}
                </div>
                <div className="text-xs font-semibold text-white">{label}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Privacy Shield */}
      <section className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <div>
              <div className="text-xs font-bold text-white">Hide Home &amp; Work</div>
              <div className="text-[10px] text-emerald-300/85">
                {homeCount} Home · {workCount} Work masked
                {privacyMinDistKm !== null ? ` (≥ ${privacyMinDistKm} km)` : ""}
              </div>
            </div>
          </div>
          <button
            onClick={() => onChange({ privacyEnabled: !settings.privacyEnabled })}
            className={`relative h-6 w-11 rounded-full transition ${
              settings.privacyEnabled ? "bg-emerald-500" : "bg-slate-700"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                settings.privacyEnabled ? "left-[22px]" : "left-0.5"
              }`}
            />
          </button>
        </div>
        {settings.privacyEnabled && (
          <div className="mt-3 space-y-1.5">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-300">Mask Radius</span>
              <span className="font-mono font-bold text-emerald-300">{settings.privacyRadiusKm.toFixed(1)} km</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={12}
              step={0.5}
              value={settings.privacyRadiusKm}
              onChange={(e) => onChange({ privacyRadiusKm: Number(e.target.value) })}
              className="studio-slider"
            />
          </div>
        )}
        {settings.privacyEnabled && privacyCollapsed && (
          <div className="mt-2.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1.5 text-[10px] leading-snug text-amber-200">
            Most trips sit inside this {settings.privacyRadiusKm.toFixed(1)} km radius. Lower it or turn off masking to reveal local city routes.
          </div>
        )}
      </section>

      {/* Auto-matched place badge */}
      {typeof autoMatchedPlacesCount === "number" && autoMatchedPlacesCount > 0 && (
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.06] px-3 py-2 text-[11px] text-cyan-200">
          <strong>{autoMatchedPlacesCount} place names</strong> matched offline from local India &amp; world atlas (zero upload).
        </div>
      )}

      {/* Quick Overlay Toggles */}
      <section className="space-y-2.5">
        <label className="block text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
          On-Screen Elements
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["showKmCounter", "Live km Counter"],
              ["showDateHeader", "Date Header"],
              ["showTitle", "Title"],
              ["showLegDelta", "Dot +km Badge"],
              ["showLocations", "Location Names"],
              ["showMilestones", "Milestone Pills"],
              ["showModePill", "Mode Summary"],
              ["showProgressBar", "Progress Bar"],
            ] as const
          ).map(([key, label]) => {
            const on = settings[key];
            return (
              <button
                key={key}
                onClick={() => onChange({ [key]: !on })}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition ${
                  on
                    ? "border-emerald-400/40 bg-emerald-500/10 text-white"
                    : "border-white/8 bg-white/[0.02] text-slate-400 hover:bg-white/[0.06]"
                }`}
              >
                <span className="truncate">{label}</span>
                <span className={`ml-2 h-2 w-2 shrink-0 rounded-full ${on ? "bg-emerald-400" : "bg-slate-600"}`} />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
