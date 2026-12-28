import React, { useState } from "react";
import { Download, SlidersHorizontal, Sparkles, ListTree, Save, FolderOpen, ShieldCheck } from "lucide-react";
import { BrandIcon } from "./BrandIcon";
import {
  CompiledTimeline,
  LatLng,
  ModeStat,
  PlaceLabel,
  PrivacyZone,
  RouteLeg,
  TimelineSourceMeta,
  TravelMode,
  VideoSettings,
} from "../types";
import { PreviewStage, MapPickMode } from "./PreviewStage";
import { SimpleTab } from "./SimpleTab";
import { AdvancedTab } from "./AdvancedTab";
import { TimelineTab } from "./TimelineTab";
import { OfflineBorders } from "../utils/assets";
import { TileManager } from "../utils/tileManager";

type InspectorTab = "simple" | "advanced" | "timeline";

interface StudioViewProps {
  meta: TimelineSourceMeta;
  settings: VideoSettings;
  compiled: CompiledTimeline;
  legs: RouteLeg[];
  labels: PlaceLabel[];
  privacyZones: PrivacyZone[];
  modeStats: ModeStat[];
  tiles: TileManager;
  borders: OfflineBorders | null;
  tileVersion: number;
  currentTime: number;
  isPlaying: boolean;
  speed: number;
  pickMode: MapPickMode;
  showPrivacyOverlay: boolean;
  highlightLegId: string | null;
  isLookingUp: boolean;
  lookupStatus: string | null;
  privacyCollapsed?: boolean;
  autoMatchedPlacesCount?: number;
  onGoHome: () => void;
  onSettingsChange: (patch: Partial<VideoSettings>) => void;
  onResetSettings: () => void;
  onRebuildFromDates: (from: string, to: string) => void;
  onRebuildLegs: () => void;
  onSaveProject: () => void;
  onExportVideo: () => void;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onRestart: () => void;
  onSpeedChange: (s: number) => void;
  onStartPick: (m: MapPickMode) => void;
  onMapPick: (coord: LatLng) => void;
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
  onUpdatePrivacyZone: (id: string, patch: Partial<PrivacyZone>) => void;
  onDeletePrivacyZone: (id: string) => void;
  onTogglePrivacyOverlay: (v: boolean) => void;
  onUpdateModeStat: (mode: TravelMode, patch: Partial<ModeStat>) => void;
}

export const StudioView: React.FC<StudioViewProps> = ({
  meta,
  settings,
  compiled,
  legs,
  labels,
  privacyZones,
  modeStats,
  tiles,
  borders,
  tileVersion,
  currentTime,
  isPlaying,
  speed,
  pickMode,
  showPrivacyOverlay,
  highlightLegId,
  isLookingUp,
  lookupStatus,
  privacyCollapsed,
  autoMatchedPlacesCount,
  onGoHome,
  onSettingsChange,
  onResetSettings,
  onRebuildFromDates,
  onRebuildLegs,
  onSaveProject,
  onExportVideo,
  onTogglePlay,
  onSeek,
  onRestart,
  onSpeedChange,
  onStartPick,
  onMapPick,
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
  onUpdatePrivacyZone,
  onDeletePrivacyZone,
  onTogglePrivacyOverlay,
  onUpdateModeStat,
}) => {
  const [tab, setTab] = useState<InspectorTab>("simple");

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#060a11] text-slate-100">
      {/* Top Studio Toolbar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/8 bg-[#080d16]/95 px-4 backdrop-blur">
        <div className="flex min-w-0 items-center gap-3">
          <button
            onClick={onGoHome}
            className="flex shrink-0 items-center gap-2 rounded-xl pr-2 transition hover:opacity-90"
            title="Back to upload / load new file"
          >
            <BrandIcon size={32} className="shrink-0" />
            <span className="hidden text-sm font-extrabold tracking-tight text-white sm:inline">AtlasTrace</span>
          </button>

          <div className="h-5 w-px bg-white/10" />

          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-white">{settings.title || meta.fileName}</div>
            <div className="flex items-center gap-2 text-[10px] text-slate-400">
              <span className="font-mono text-emerald-300">{compiled.totalKm.toLocaleString("en-US")} km</span>
              <span>·</span>
              <span>{compiled.totalTrips.toLocaleString("en-US")} trips</span>
              {settings.privacyEnabled && privacyZones.some((z) => z.enabled) && (
                <span className="hidden items-center gap-0.5 text-emerald-400 md:inline-flex">
                  <ShieldCheck className="h-3 w-3" /> Private
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={onGoHome}
            className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 md:flex"
          >
            <FolderOpen className="h-3.5 w-3.5 text-slate-400" />
            New File
          </button>
          <button
            onClick={onSaveProject}
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
            title="Save editable project JSON"
          >
            <Save className="h-3.5 w-3.5 text-cyan-300" />
            <span className="hidden sm:inline">Save Project</span>
          </button>
          <button
            onClick={onExportVideo}
            disabled={compiled.legs.length === 0}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-4 py-1.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            Export {settings.exportFormat === "webm" ? "WebM" : "MP4"}
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Live Canvas Stage */}
        <PreviewStage
          compiled={compiled}
          settings={settings}
          tiles={tiles}
          borders={borders}
          currentTime={currentTime}
          isPlaying={isPlaying}
          speed={speed}
          tileVersion={tileVersion}
          showPrivacyOverlay={showPrivacyOverlay}
          privacyZones={privacyZones}
          highlightLegId={highlightLegId}
          pickMode={pickMode}
          onCancelPick={() => onStartPick(null)}
          onMapPick={onMapPick}
          onTogglePlay={onTogglePlay}
          onSeek={onSeek}
          onRestart={onRestart}
          onSpeedChange={onSpeedChange}
        />

        {/* Right Tabbed Inspector Sidebar */}
        <aside className="flex h-[44vh] w-full shrink-0 flex-col border-t border-white/8 bg-[#080d16] lg:h-full lg:w-[390px] lg:border-l lg:border-t-0">
          {/* 3-Tab Switcher: Simple | Advanced | Timeline */}
          <nav className="grid shrink-0 grid-cols-3 border-b border-white/8 p-2">
            {(
              [
                ["simple", "Simple", <Sparkles key="s" className="h-3.5 w-3.5" />],
                ["advanced", "Advanced", <SlidersHorizontal key="a" className="h-3.5 w-3.5" />],
                ["timeline", "Timeline", <ListTree key="t" className="h-3.5 w-3.5" />],
              ] as Array<[InspectorTab, string, React.ReactNode]>
            ).map(([id, label, icon]) => (
              <button
                key={id}
                onClick={() => {
                  setTab(id);
                  if (id !== "timeline") onTogglePrivacyOverlay(false);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                  tab === id
                    ? "bg-white/12 text-white shadow-inner ring-1 ring-white/12"
                    : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                }`}
              >
                {icon}
                {label}
              </button>
            ))}
          </nav>

          {/* Scrollable Tab Body */}
          <div className="studio-scroll min-h-0 flex-1 overflow-y-auto px-4 pt-4">
            {tab === "simple" && (
              <SimpleTab
                settings={settings}
                onChange={onSettingsChange}
                meta={meta}
                privacyZones={privacyZones}
                privacyMinDistKm={compiled.privacyMinDistKm}
                privacyCollapsed={privacyCollapsed}
                autoMatchedPlacesCount={autoMatchedPlacesCount}
                onRebuildFromDates={onRebuildFromDates}
              />
            )}
            {tab === "advanced" && (
              <AdvancedTab
                settings={settings}
                onChange={onSettingsChange}
                onResetSettings={onResetSettings}
                onRebuildLegs={onRebuildLegs}
              />
            )}
            {tab === "timeline" && (
              <TimelineTab
                legs={legs}
                compiled={compiled}
                labels={labels}
                privacyZones={privacyZones}
                modeStats={modeStats}
                onUpdateLeg={onUpdateLeg}
                onDeleteLeg={onDeleteLeg}
                onMoveLeg={onMoveLeg}
                onAddManualLeg={onAddManualLeg}
                onJumpToLeg={onJumpToLeg}
                onHighlightLeg={onHighlightLeg}
                onUpdateLabel={onUpdateLabel}
                onDeleteLabel={onDeleteLabel}
                onAddLabelManual={onAddLabelManual}
                onAutoLookupPlaces={onAutoLookupPlaces}
                isLookingUp={isLookingUp}
                lookupStatus={lookupStatus}
                onUpdatePrivacyZone={onUpdatePrivacyZone}
                onDeletePrivacyZone={onDeletePrivacyZone}
                onTogglePrivacyOverlay={onTogglePrivacyOverlay}
                showPrivacyOverlay={showPrivacyOverlay}
                onUpdateModeStat={onUpdateModeStat}
                pickMode={pickMode}
                onStartPick={onStartPick}
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
