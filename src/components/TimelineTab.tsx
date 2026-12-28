import React, { useMemo, useState } from "react";
import {
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Star,
  Crosshair,
  Search,
  MapPin,
  ShieldCheck,
  Sparkles,
  ArrowUp,
  ArrowDown,
  LocateFixed,
} from "lucide-react";
import { CompiledTimeline, ModeStat, PlaceLabel, PrivacyZone, RouteLeg, TravelMode } from "../types";
import { MODE_META } from "../utils/geo";
import { MapPickMode } from "./PreviewStage";

interface TimelineTabProps {
  legs: RouteLeg[];
  compiled: CompiledTimeline;
  labels: PlaceLabel[];
  privacyZones: PrivacyZone[];
  modeStats: ModeStat[];
  onUpdateLeg: (id: string, patch: Partial<RouteLeg>) => void;
  onDeleteLeg: (id: string) => void;
  onMoveLeg: (id: string, dir: -1 | 1) => void;
  onAddManualLeg: () => void;
  onJumpToLeg: (id: string) => void;
  onHighlightLeg: (id: string | null) => void;
  onUpdateLabel: (id: string, patch: Partial<PlaceLabel>) => void;
  onDeleteLabel: (id: string) => void;
  onAddLabelManual: () => void;
  onAutoLookupPlaces: () => void;
  isLookingUp: boolean;
  lookupStatus: string | null;
  onUpdatePrivacyZone: (id: string, patch: Partial<PrivacyZone>) => void;
  onDeletePrivacyZone: (id: string) => void;
  onTogglePrivacyOverlay: (v: boolean) => void;
  showPrivacyOverlay: boolean;
  onUpdateModeStat: (mode: TravelMode, patch: Partial<ModeStat>) => void;
  pickMode: MapPickMode;
  onStartPick: (mode: MapPickMode) => void;
}

type SubTab = "legs" | "labels" | "privacy" | "modes";

const MODES: TravelMode[] = [
  "MOTORCYCLING",
  "IN_PASSENGER_VEHICLE",
  "IN_TRAIN",
  "IN_BUS",
  "WALKING",
  "IN_SUBWAY",
  "CYCLING",
  "FLYING",
  "UNKNOWN",
];

export const TimelineTab: React.FC<TimelineTabProps> = ({
  legs,
  compiled,
  labels,
  privacyZones,
  modeStats,
  onUpdateLeg,
  onDeleteLeg,
  onMoveLeg,
  onAddManualLeg,
  onJumpToLeg,
  onHighlightLeg,
  onUpdateLabel,
  onDeleteLabel,
  onAddLabelManual,
  onAutoLookupPlaces,
  isLookingUp,
  lookupStatus,
  onUpdatePrivacyZone,
  onDeletePrivacyZone,
  onTogglePrivacyOverlay,
  showPrivacyOverlay,
  onUpdateModeStat,
  pickMode,
  onStartPick,
}) => {
  const [sub, setSub] = useState<SubTab>("legs");
  const [query, setQuery] = useState("");
  const [onlyMilestones, setOnlyMilestones] = useState(false);

  const filteredLegs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return legs.filter((l) => {
      if (onlyMilestones && !l.isMilestone) return false;
      if (!q) return true;
      return (
        l.tag.toLowerCase().includes(q) ||
        l.isoStart.includes(q) ||
        l.isoEnd.includes(q) ||
        MODE_META[l.mode].label.toLowerCase().includes(q)
      );
    });
  }, [legs, query, onlyMilestones]);

  const filteredLabels = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return labels;
    return labels.filter((l) => l.name.toLowerCase().includes(q));
  }, [labels, query]);

  return (
    <div className="space-y-3 pb-8">
      {/* Sub-navigation */}
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-white/[0.04] p-1 text-[11px] font-bold">
        {(
          [
            ["legs", `Trips (${legs.length})`],
            ["labels", `Places (${labels.length})`],
            ["privacy", `Privacy (${privacyZones.length})`],
            ["modes", "Modes"],
          ] as Array<[SubTab, string]>
        ).map(([id, lbl]) => (
          <button
            key={id}
            onClick={() => {
              setSub(id);
              setQuery("");
              if (id === "privacy") onTogglePrivacyOverlay(true);
              else onTogglePrivacyOverlay(false);
            }}
            className={`rounded-lg py-1.5 transition ${
              sub === id ? "bg-white/15 text-white" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* TRIPS / LEGS EDITOR */}
      {sub === "legs" && (
        <div className="space-y-3">
          <div className="flex gap-1.5">
            <button
              onClick={onAddManualLeg}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-200 ring-1 ring-emerald-400/35 transition hover:bg-emerald-500/30"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Trip Leg
            </button>
            <button
              onClick={() => onStartPick(pickMode === "stop" ? null : "stop")}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                pickMode === "stop"
                  ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                  : "border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
              }`}
              title="Click on the preview map to append a stop"
            >
              <Crosshair className="h-3.5 w-3.5" />
              Pick Stop
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by date, town, mode..."
                className="w-full rounded-lg border border-white/10 bg-slate-900 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400/60"
              />
            </div>
            <button
              onClick={() => setOnlyMilestones((v) => !v)}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                onlyMilestones
                  ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                  : "border-white/10 bg-white/[0.03] text-slate-400"
              }`}
              title="Show milestones only"
            >
              <Star className="h-3 w-3" />
            </button>
          </div>

          <div className="space-y-2">
            {filteredLegs.length === 0 && (
              <div className="rounded-xl border border-dashed border-white/10 py-8 text-center text-xs text-slate-500">
                No trips match. Click <strong>Add Trip Leg</strong> or <strong>Pick Stop</strong> on the map.
              </div>
            )}
            {filteredLegs.map((lg) => {
              const timed = compiled.legs.find((t) => t.id === lg.id);
              const colorShow = lg.customColor || timed?.resolvedColor || lg.color;
              return (
                <div
                  key={lg.id}
                  onMouseEnter={() => onHighlightLeg(lg.id)}
                  onMouseLeave={() => onHighlightLeg(null)}
                  className={`rounded-xl border p-2.5 transition ${
                    lg.hidden
                      ? "border-white/5 bg-white/[0.015] opacity-55"
                      : "border-white/10 bg-slate-900/75 hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={colorShow}
                      onChange={(e) => onUpdateLeg(lg.id, { customColor: e.target.value })}
                      className="swatch-input h-6 w-6 shrink-0"
                      title="Trip color"
                    />
                    <input
                      type="text"
                      value={lg.tag}
                      onChange={(e) => onUpdateLeg(lg.id, { tag: e.target.value })}
                      placeholder="Label (e.g. Ooty · Nilgiris)"
                      className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-xs font-bold text-white placeholder-slate-500 outline-none focus:border-white/15 focus:bg-black/40"
                    />
                    <button
                      onClick={() => onJumpToLeg(lg.id)}
                      className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-cyan-300"
                      title="Jump playhead here"
                    >
                      <LocateFixed className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onUpdateLeg(lg.id, { isMilestone: !lg.isMilestone })}
                      className={`rounded p-1 transition ${
                        lg.isMilestone ? "text-amber-300" : "text-slate-500 hover:text-slate-200"
                      }`}
                      title="Toggle milestone highlight pill"
                    >
                      <Star className={`h-3.5 w-3.5 ${lg.isMilestone ? "fill-current" : ""}`} />
                    </button>
                    <button
                      onClick={() => onUpdateLeg(lg.id, { hidden: !lg.hidden })}
                      className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                      title="Hide / Show leg"
                    >
                      {lg.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      onClick={() => onDeleteLeg(lg.id)}
                      className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                      title="Delete leg"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2 grid grid-cols-3 gap-1.5 text-[10px]">
                    <input
                      type="date"
                      value={lg.isoStart}
                      onChange={(e) => onUpdateLeg(lg.id, { isoStart: e.target.value })}
                      className="rounded-md border border-white/8 bg-black/40 px-1.5 py-1 text-slate-200 outline-none"
                    />
                    <div className="flex items-center rounded-md border border-white/8 bg-black/40 px-1.5">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={Math.round(lg.distanceKm)}
                        onChange={(e) => onUpdateLeg(lg.id, { distanceKm: Math.max(0, Number(e.target.value)) })}
                        className="w-full bg-transparent py-1 font-mono text-slate-100 outline-none"
                      />
                      <span className="text-slate-500">km</span>
                    </div>
                    <select
                      value={lg.mode}
                      onChange={(e) => onUpdateLeg(lg.id, { mode: e.target.value as TravelMode })}
                      className="rounded-md border border-white/8 bg-black/40 px-1 py-1 text-slate-200 outline-none"
                    >
                      {MODES.map((m) => (
                        <option key={m} value={m}>
                          {MODE_META[m].short}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <span>Speed</span>
                      <input
                        type="range"
                        min={0.4}
                        max={3.5}
                        step={0.1}
                        value={lg.pacingWeight}
                        onChange={(e) => onUpdateLeg(lg.id, { pacingWeight: Number(e.target.value) })}
                        className="studio-slider w-20"
                      />
                      <span className="font-mono text-slate-300">{lg.pacingWeight.toFixed(1)}×</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => onMoveLeg(lg.id, -1)}
                        className="rounded bg-white/5 p-0.5 hover:bg-white/15"
                        title="Move earlier"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => onMoveLeg(lg.id, 1)}
                        className="rounded bg-white/5 p-0.5 hover:bg-white/15"
                        title="Move later"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* LOCATIONS / LABELS EDITOR */}
      {sub === "labels" && (
        <div className="space-y-3">
          <button
            onClick={onAutoLookupPlaces}
            disabled={isLookingUp || legs.length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500/20 to-emerald-500/20 py-2.5 text-xs font-bold text-cyan-200 ring-1 ring-cyan-400/35 transition hover:brightness-115 disabled:opacity-50"
          >
            <Sparkles className={`h-3.5 w-3.5 ${isLookingUp ? "animate-spin" : ""}`} />
            {isLookingUp ? "Looking up coarse town names..." : "Auto-Detect Place Names (Privacy-Safe)"}
          </button>
          {lookupStatus && <div className="text-center text-[10px] text-emerald-300">{lookupStatus}</div>}

          <div className="flex gap-1.5">
            <button
              onClick={onAddLabelManual}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.08]"
            >
              <MapPin className="h-3.5 w-3.5 text-emerald-300" />
              Add Label
            </button>
            <button
              onClick={() => onStartPick(pickMode === "label" ? null : "label")}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                pickMode === "label"
                  ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                  : "border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              Click Map
            </button>
          </div>

          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search labels..."
              className="w-full rounded-lg border border-white/10 bg-slate-900 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400/60"
            />
          </div>

          <div className="space-y-1.5">
            {filteredLabels.map((lbl) => (
              <div
                key={lbl.id}
                className={`rounded-xl border p-2.5 ${
                  lbl.hidden ? "border-white/5 bg-white/[0.015] opacity-55" : "border-white/10 bg-slate-900/70"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={lbl.name}
                    onChange={(e) => onUpdateLabel(lbl.id, { name: e.target.value })}
                    className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 text-xs font-bold text-white outline-none focus:bg-black/40"
                  />
                  <select
                    value={lbl.tier}
                    onChange={(e) => onUpdateLabel(lbl.id, { tier: Number(e.target.value) as PlaceLabel["tier"] })}
                    className="rounded border border-white/10 bg-black/40 px-1.5 py-0.5 text-[10px] text-slate-200 outline-none"
                  >
                    <option value={1}>Hub</option>
                    <option value={2}>Town</option>
                    <option value={3}>Minor</option>
                    <option value={4}>District</option>
                    <option value={5}>State</option>
                  </select>
                  <button
                    onClick={() => onUpdateLabel(lbl.id, { hidden: !lbl.hidden })}
                    className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    {lbl.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    onClick={() => onDeleteLabel(lbl.id)}
                    className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-[10px]">
                  <input
                    type="number"
                    step={0.01}
                    value={Number(lbl.lat.toFixed(3))}
                    onChange={(e) => onUpdateLabel(lbl.id, { lat: Number(e.target.value) })}
                    className="rounded border border-white/8 bg-black/40 px-1.5 py-0.5 font-mono text-slate-300 outline-none"
                    title="Latitude"
                  />
                  <input
                    type="number"
                    step={0.01}
                    value={Number(lbl.lng.toFixed(3))}
                    onChange={(e) => onUpdateLabel(lbl.id, { lng: Number(e.target.value) })}
                    className="rounded border border-white/8 bg-black/40 px-1.5 py-0.5 font-mono text-slate-300 outline-none"
                    title="Longitude"
                  />
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    placeholder="Auto s"
                    value={lbl.appearTime === null ? "" : lbl.appearTime}
                    onChange={(e) =>
                      onUpdateLabel(lbl.id, { appearTime: e.target.value === "" ? null : Number(e.target.value) })
                    }
                    className="rounded border border-white/8 bg-black/40 px-1.5 py-0.5 font-mono text-slate-300 outline-none"
                    title="Appear time in seconds (blank = auto)"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PRIVACY ZONES EDITOR */}
      {sub === "privacy" && (
        <div className="space-y-3">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3 text-[11px] leading-relaxed text-emerald-200/90">
            Exact coordinates stay strictly in your browser and are never exported into videos or sent to Nominatim. Dashed rings appear only inside this tab preview.
          </div>

          <div className="flex gap-1.5">
            <button
              onClick={() => onStartPick(pickMode === "privacy" ? null : "privacy")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition ${
                pickMode === "privacy"
                  ? "border-emerald-400 bg-emerald-500/25 text-emerald-100"
                  : "border-emerald-500/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              Add Privacy Zone on Map
            </button>
            <button
              onClick={() => onTogglePrivacyOverlay(!showPrivacyOverlay)}
              className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.08]"
            >
              {showPrivacyOverlay ? "Hide Rings" : "Show Rings"}
            </button>
          </div>

          <div className="space-y-2">
            {privacyZones.length === 0 && (
              <div className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-slate-500">
                No Home/Work zones detected. You can click <strong>Add Privacy Zone on Map</strong> to mask any location.
              </div>
            )}
            {privacyZones.map((pz) => (
              <div key={pz.id} className="rounded-xl border border-white/10 bg-slate-900/75 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className={`h-4 w-4 ${pz.enabled ? "text-emerald-400" : "text-slate-500"}`} />
                    <input
                      type="text"
                      value={pz.label}
                      onChange={(e) => onUpdatePrivacyZone(pz.id, { label: e.target.value })}
                      className="w-32 bg-transparent text-xs font-bold text-white outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => onUpdatePrivacyZone(pz.id, { enabled: !pz.enabled })}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        pz.enabled ? "bg-emerald-500/20 text-emerald-300" : "bg-white/5 text-slate-400"
                      }`}
                    >
                      {pz.enabled ? "ON" : "OFF"}
                    </button>
                    <button
                      onClick={() => onDeletePrivacyZone(pz.id)}
                      className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                  <span>{pz.visitCount} visits masked</span>
                  <span className="font-mono text-emerald-300">r = {pz.radiusKm.toFixed(1)} km</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODE SUMMARY EDITOR */}
      {sub === "modes" && (
        <div className="space-y-2">
          <div className="text-[11px] text-slate-400">
            Customize labels, distances, and visibility for the finale summary capsule.
          </div>
          {modeStats.map((m) => (
            <div key={m.mode} className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-2.5">
              <button
                onClick={() => onUpdateModeStat(m.mode, { visible: !m.visible })}
                className={`rounded p-1 ${m.visible ? "text-emerald-400" : "text-slate-600"}`}
                title="Show in summary pill"
              >
                {m.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>
              <input
                type="text"
                value={m.label}
                onChange={(e) => onUpdateModeStat(m.mode, { label: e.target.value })}
                className="w-24 rounded border border-white/10 bg-black/40 px-2 py-1 text-xs font-semibold text-white outline-none"
              />
              <div className="flex flex-1 items-center rounded border border-white/10 bg-black/40 px-2">
                <input
                  type="number"
                  min={0}
                  value={m.km}
                  onChange={(e) => onUpdateModeStat(m.mode, { km: Math.max(0, Number(e.target.value)) })}
                  className="w-full bg-transparent py-1 font-mono text-xs text-slate-100 outline-none"
                />
                <span className="text-[10px] text-slate-500">km</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
