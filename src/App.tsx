import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LatLng,
  ModeStat,
  PlaceLabel,
  PrivacyZone,
  RawDataset,
  RouteLeg,
  SavedProject,
  TimelineSourceMeta,
  TravelMode,
  VideoSettings,
} from "./types";
import { DEFAULT_SETTINGS, loadDemoProject } from "./utils/presets";
import {
  buildLegsFromDataset,
  compileTimeline,
  detectPrivacyZones,
  parseTimelineJSON,
  recommendedZoomsForLegs,
} from "./utils/parser";
import { lookupCoarsePlaceNames } from "./utils/geocoder";
import {
  OfflineAtlas,
  OfflineBorders,
  loadOfflineAtlas,
  loadOfflineBorders,
  matchOfflinePlacesAndTags,
} from "./utils/assets";
import { TileManager } from "./utils/tileManager";
import { ExportProgress, ExportResult, exportTravelVideo } from "./utils/exporter";
import { cumLengthKm, haversineKm, offsetCoordKm, uid } from "./utils/geo";
import { LandingView } from "./components/LandingView";
import { StudioView } from "./components/StudioView";
import { ExportModal } from "./components/ExportModal";
import { MapPickMode } from "./components/PreviewStage";

const EMPTY_META: TimelineSourceMeta = {
  fileName: "Custom-Timeline.json",
  format: "manual",
  rawPointsCount: 0,
  rawActivitiesCount: 0,
  minDate: "2026-01-01",
  maxDate: "2026-12-31",
  totalKm: 0,
  glitchesRemoved: 0,
  homeClusters: 0,
  workClusters: 0,
};

export function App() {
  const [view, setView] = useState<"landing" | "studio">("landing");
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [dataset, setDataset] = useState<RawDataset | null>(null);
  const [meta, setMeta] = useState<TimelineSourceMeta>(EMPTY_META);
  const [settings, setSettings] = useState<VideoSettings>(DEFAULT_SETTINGS);
  const [legs, setLegs] = useState<RouteLeg[]>([]);
  const [labels, setLabels] = useState<PlaceLabel[]>([]);
  const [privacyZones, setPrivacyZones] = useState<PrivacyZone[]>([]);
  const [modeStats, setModeStats] = useState<ModeStat[]>([]);
  const [totalTripsRaw, setTotalTripsRaw] = useState(0);

  const [borders, setBorders] = useState<OfflineBorders | null>(null);
  const [atlas, setAtlas] = useState<OfflineAtlas | null>(null);
  const [privacyCollapsed, setPrivacyCollapsed] = useState(false);
  const [autoMatchedPlacesCount, setAutoMatchedPlacesCount] = useState(0);
  const [tileVersion, setTileVersion] = useState(0);
  const tilesRef = useRef<TileManager | null>(null);
  if (!tilesRef.current) {
    tilesRef.current = new TileManager();
  }

  // Playback state
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);

  // Interactive editor state
  const [pickMode, setPickMode] = useState<MapPickMode>(null);
  const [showPrivacyOverlay, setShowPrivacyOverlay] = useState(false);
  const [highlightLegId, setHighlightLegId] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<string | null>(null);

  // Export modal state
  const [exportOpen, setExportOpen] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const exportPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Subscribe tile manager load notifications (debounced softly)
  useEffect(() => {
    const tm = tilesRef.current!;
    let raf: number | null = null;
    tm.setOnLoad(() => {
      if (raf !== null) return;
      raf = requestAnimationFrame(() => {
        raf = null;
        setTileVersion((v) => v + 1);
      });
    });
    return () => tm.setOnLoad(null);
  }, []);

  // Compile deterministic playback timeline whenever edits/settings change
  const compiled = useMemo(
    () => compileTimeline(legs, labels, privacyZones, modeStats, totalTripsRaw, settings),
    [legs, labels, privacyZones, modeStats, totalTripsRaw, settings]
  );

  // Preload offline India & World atlas immediately on mount (<15 ms, 100% local assets!)
  useEffect(() => {
    let alive = true;
    loadOfflineAtlas().then((a) => {
      if (alive) setAtlas(a);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Auto-load offline borders (world + India states + Kerala/India districts) whenever bbox changes
  useEffect(() => {
    if (view !== "studio") return;
    let alive = true;
    loadOfflineBorders(compiled.bbox).then((b) => {
      if (alive) setBorders(b);
    });
    return () => {
      alive = false;
    };
  }, [view, compiled.bbox]);

  // Smooth RAF playback loop
  useEffect(() => {
    if (view !== "studio" || !isPlaying || exportOpen) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000) * speed;
      last = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= compiled.tTotal) {
          return 0; // loop preview seamlessly
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, isPlaying, speed, compiled.tTotal, exportOpen]);

  // Keyboard shortcuts (Space = Play/Pause, Escape = cancel pick)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space" && view === "studio" && !exportOpen) {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.code === "Escape") {
        setPickMode(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, exportOpen]);

  const applyOfflineMatching = useCallback(
    async (
      targetLegs: RouteLeg[],
      targetZones: PrivacyZone[],
      baseLabels: PlaceLabel[]
    ): Promise<{ legs: RouteLeg[]; labels: PlaceLabel[]; count: number }> => {
      const loadedAtlas = atlas || (await loadOfflineAtlas());
      if (!atlas) setAtlas(loadedAtlas);
      const res = matchOfflinePlacesAndTags(loadedAtlas, targetLegs, targetZones, baseLabels);
      const taggedLegs = targetLegs.map((lg) => {
        const autoTag = res.legTags.get(lg.id);
        return !lg.tag && autoTag ? { ...lg, tag: autoTag } : lg;
      });
      return { legs: taggedLegs, labels: res.labels, count: res.matchedTownCount };
    },
    [atlas]
  );

  const applyNewDataset = useCallback(
    async (ds: RawDataset, seedLabels: PlaceLabel[], preferredSettings?: Partial<VideoSettings>) => {
      const nextSettings: VideoSettings = { ...DEFAULT_SETTINGS, ...preferredSettings };
      const maxY = ds.meta.maxDate.slice(0, 4);
      const minY = ds.meta.minDate.slice(0, 4);
      if (minY !== maxY && ds.meta.format !== "demo") {
        const latestYearPts = ds.points.filter((p) => p.iso.startsWith(maxY));
        if (latestYearPts.length >= 50) {
          nextSettings.dateFrom = `${maxY}-01-01`;
          nextSettings.dateTo = `${maxY}-12-31`;
          nextSettings.title = `My Travel Timeline ${maxY}`;
        }
      } else if (maxY && !preferredSettings?.title) {
        nextSettings.title = `My Travel Timeline ${maxY}`;
      }

      const zones = detectPrivacyZones(ds, nextSettings.privacyRadiusKm);
      const built = buildLegsFromDataset(ds, zones, nextSettings);
      // Auto-adapt camera zooms to actual geography (city -> Kerala -> All-India -> Global!)
      const zooms = recommendedZoomsForLegs(built.legs);
      nextSettings.followZoomLocal = zooms.followZoomLocal;
      nextSettings.followZoomLong = zooms.followZoomLong;

      // Immediately match real place names, state/district labels & milestone tags from OFFLINE assets!
      const matched = await applyOfflineMatching(built.legs, zones, seedLabels);

      setDataset(ds);
      setMeta({
        ...ds.meta,
        glitchesRemoved: built.glitchesRemoved,
        homeClusters: zones.filter((z) => z.kind === "HOME").length,
        workClusters: zones.filter((z) => z.kind === "WORK").length,
        totalKm: built.totalKm,
      });
      setSettings(nextSettings);
      setPrivacyZones(zones);
      setPrivacyCollapsed(built.privacyCollapsed);
      setLegs(matched.legs);
      setLabels(matched.labels);
      setAutoMatchedPlacesCount(matched.count);
      setModeStats(built.modeStats);
      setTotalTripsRaw(built.totalTrips);
      setCurrentTime(0);
      setIsPlaying(true);
      setView("studio");
      setLookupStatus(
        matched.count > 0 ? `Auto-matched ${matched.count} place names offline from local atlas.` : null
      );
    },
    [applyOfflineMatching]
  );

  const handleFileSelected = useCallback(
    async (file: File) => {
      setParseError(null);
      setIsParsing(true);
      try {
        // Yield a frame so spinner paints immediately on large 30+ MB Timeline.json files
        await new Promise((r) => setTimeout(r, 20));
        const text = await file.text();
        const res = parseTimelineJSON(text, file.name);
        if (res.kind === "project") {
          const p = res.project;
          setDataset(null);
          setMeta(p.meta);
          setSettings({ ...DEFAULT_SETTINGS, ...p.settings });
          setLegs(p.legs);
          setLabels(p.labels);
          setPrivacyZones(p.privacyZones);
          setModeStats(p.modeOverrides);
          setTotalTripsRaw(p.meta.rawActivitiesCount || p.legs.length);
          setCurrentTime(0);
          setIsPlaying(true);
          setView("studio");
        } else {
          await applyNewDataset(res.dataset, res.suggestedLabels);
        }
      } catch (e) {
        setParseError(e instanceof Error ? e.message : "Could not parse the selected JSON file.");
      } finally {
        setIsParsing(false);
      }
    },
    [applyNewDataset]
  );

  const handleTryDemo = useCallback(async () => {
    setParseError(null);
    setIsParsing(true);
    try {
      const p = await loadDemoProject();
      setDataset(null);
      setMeta(p.meta);
      setSettings({ ...DEFAULT_SETTINGS, ...p.settings });
      setLegs(p.legs);
      setLabels(p.labels);
      setPrivacyZones(p.privacyZones);
      setPrivacyCollapsed(false);
      setAutoMatchedPlacesCount(p.labels.filter((l) => l.tier <= 3).length);
      setModeStats(p.modeOverrides);
      setTotalTripsRaw(p.meta.rawActivitiesCount || p.legs.length);
      setCurrentTime(0);
      setIsPlaying(true);
      setView("studio");
    } catch (e) {
      setParseError(e instanceof Error ? e.message : "Could not load demo timeline.");
    } finally {
      setIsParsing(false);
    }
  }, []);

  const handleStartBlank = useCallback(() => {
    setDataset(null);
    setMeta(EMPTY_META);
    setSettings({ ...DEFAULT_SETTINGS, title: "My Custom Journey" });
    setLegs([]);
    setLabels([]);
    setPrivacyZones([]);
    setModeStats([]);
    setTotalTripsRaw(0);
    setCurrentTime(0);
    setIsPlaying(false);
    setView("studio");
  }, []);

  const handleSettingsChange = useCallback(
    (patch: Partial<VideoSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      if (dataset && ("privacyEnabled" in patch || "privacyRadiusKm" in patch)) {
        const nextS = { ...settings, ...patch };
        const updatedZones = privacyZones.map((z) => ({
          ...z,
          radiusKm: patch.privacyRadiusKm ?? z.radiusKm,
        }));
        const built = buildLegsFromDataset(dataset, updatedZones, nextS);
        setPrivacyCollapsed(built.privacyCollapsed);
        applyOfflineMatching(built.legs, updatedZones, labels).then((matched) => {
          setLegs(matched.legs);
          setLabels(matched.labels);
          setAutoMatchedPlacesCount(matched.count);
        });
        setModeStats(built.modeStats);
        setTotalTripsRaw(built.totalTrips);
      }
    },
    [dataset, settings, privacyZones, labels, applyOfflineMatching]
  );

  const handleRebuildFromDates = useCallback(
    async (from: string, to: string) => {
      const nextS = { ...settings, dateFrom: from, dateTo: to };
      if (dataset) {
        const built = buildLegsFromDataset(dataset, privacyZones, nextS);
        const zooms = recommendedZoomsForLegs(built.legs);
        nextS.followZoomLocal = zooms.followZoomLocal;
        nextS.followZoomLong = zooms.followZoomLong;
        setSettings(nextS);
        setPrivacyCollapsed(built.privacyCollapsed);
        const matched = await applyOfflineMatching(built.legs, privacyZones, labels);
        setLegs(matched.legs);
        setLabels(matched.labels);
        setAutoMatchedPlacesCount(matched.count);
        setModeStats(built.modeStats);
        setTotalTripsRaw(built.totalTrips);
        setCurrentTime(0);
      } else {
        setSettings(nextS);
      }
    },
    [dataset, privacyZones, settings, labels, applyOfflineMatching]
  );

  const handleRebuildLegs = useCallback(async () => {
    if (!dataset) return;
    const built = buildLegsFromDataset(dataset, privacyZones, settings);
    setPrivacyCollapsed(built.privacyCollapsed);
    const matched = await applyOfflineMatching(built.legs, privacyZones, labels);
    setLegs(matched.legs);
    setLabels(matched.labels);
    setAutoMatchedPlacesCount(matched.count);
    setModeStats(built.modeStats);
    setTotalTripsRaw(built.totalTrips);
    setCurrentTime(0);
  }, [dataset, privacyZones, settings, labels, applyOfflineMatching]);

  // Save full editable project JSON locally
  const handleSaveProject = useCallback(() => {
    const proj: SavedProject = {
      version: 1,
      savedAt: new Date().toISOString(),
      settings,
      legs,
      labels,
      privacyZones,
      modeOverrides: modeStats,
      meta,
    };
    const blob = new Blob([JSON.stringify(proj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = (settings.title || "atlastrace-project").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    a.href = url;
    a.download = `${slug}-project.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [settings, legs, labels, privacyZones, modeStats, meta]);

  // Export MP4 / WebM
  const handleExportVideo = useCallback(async () => {
    setIsPlaying(false);
    setShowPrivacyOverlay(false);
    setExportResult((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return null;
    });
    setExportProgress({
      phase: "tiles",
      encoderLabel: "Initializing",
      done: 0,
      total: 1,
      etaSec: null,
    });
    setExportOpen(true);

    const ac = new AbortController();
    exportAbortRef.current = ac;
    try {
      const res = await exportTravelVideo(
        compiled,
        settings,
        tilesRef.current!,
        borders,
        exportPreviewCanvasRef.current,
        (p) => setExportProgress(p),
        ac.signal
      );
      setExportResult(res);
      setExportProgress({ phase: "done", encoderLabel: res.encoderUsed, done: 1, total: 1, etaSec: 0 });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setExportOpen(false);
        setExportProgress(null);
      } else {
        setExportProgress({
          phase: "error",
          encoderLabel: "",
          done: 0,
          total: 1,
          etaSec: null,
          message: e instanceof Error ? e.message : "Export failed.",
        });
      }
    } finally {
      exportAbortRef.current = null;
    }
  }, [compiled, settings, borders]);

  // Timeline CRUD handlers
  const handleUpdateLeg = useCallback((id: string, patch: Partial<RouteLeg>) => {
    setLegs((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }, []);

  const handleDeleteLeg = useCallback((id: string) => {
    setLegs((prev) => prev.filter((l) => l.id !== id));
  }, []);

  const handleMoveLeg = useCallback((id: string, dir: -1 | 1) => {
    setLegs((prev) => {
      const idx = prev.findIndex((l) => l.id === id);
      const nextIdx = idx + dir;
      if (idx === -1 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = prev.slice();
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  }, []);

  const handleAddManualLeg = useCallback(() => {
    setLegs((prev) => {
      const lastPt: LatLng =
        prev.length > 0 ? prev[prev.length - 1].rawPts[prev[prev.length - 1].rawPts.length - 1] : [10.5276, 76.2144];
      const nextPt = offsetCoordKm(lastPt, 85, 20 + prev.length * 45);
      const pts: LatLng[] = [lastPt, nextPt];
      const cg = cumLengthKm(pts);
      const dist = Math.round(haversineKm(lastPt, nextPt));
      return [
        ...prev,
        {
          id: uid("leg"),
          isoStart: new Date().toISOString().slice(0, 10),
          isoEnd: new Date().toISOString().slice(0, 10),
          rawPts: pts,
          pts,
          cumGeom: cg,
          geomKm: cg[1],
          distanceKm: dist,
          mode: "IN_PASSENGER_VEHICLE",
          color: settings.customPalette[prev.length % settings.customPalette.length] || "#38BDF8",
          tag: `Trip #${prev.length + 1}`,
          isMilestone: false,
          pacingWeight: 1.0,
          hidden: false,
          isManual: true,
        },
      ];
    });
  }, [settings.customPalette]);

  const handleJumpToLeg = useCallback(
    (id: string) => {
      const found = compiled.legs.find((l) => l.id === id);
      if (found) {
        setIsPlaying(false);
        setCurrentTime((found.t0 + found.t1) / 2);
      }
    },
    [compiled.legs]
  );

  const handleMapPick = useCallback(
    (coord: LatLng) => {
      if (pickMode === "label") {
        setLabels((prev) => [
          ...prev,
          {
            id: uid("lbl"),
            name: "New Place",
            lat: coord[0],
            lng: coord[1],
            tier: 2,
            appearTime: Number(currentTime.toFixed(1)),
            hidden: false,
            isManual: true,
          },
        ]);
      } else if (pickMode === "privacy") {
        const anchor = offsetCoordKm(coord, Math.max(settings.privacyRadiusKm + 2, 5), 220);
        const nextZones: PrivacyZone[] = [
          ...privacyZones,
          {
            id: uid("pz"),
            label: `Hidden #${privacyZones.length + 1}`,
            kind: "CUSTOM",
            lat: coord[0],
            lng: coord[1],
            radiusKm: settings.privacyRadiusKm || 3,
            anchorLat: anchor[0],
            anchorLng: anchor[1],
            enabled: true,
            visitCount: 0,
          },
        ];
        setPrivacyZones(nextZones);
        if (dataset) {
          const built = buildLegsFromDataset(dataset, nextZones, settings);
          setLegs(built.legs);
        }
      } else if (pickMode === "stop") {
        setLegs((prev) => {
          const start: LatLng =
            prev.length > 0 ? prev[prev.length - 1].rawPts[prev[prev.length - 1].rawPts.length - 1] : coord;
          const pts: LatLng[] = prev.length > 0 ? [start, coord] : [coord, offsetCoordKm(coord, 25, 45)];
          const cg = cumLengthKm(pts);
          const dist = Math.round(cg[cg.length - 1]);
          return [
            ...prev,
            {
              id: uid("leg"),
              isoStart: new Date().toISOString().slice(0, 10),
              isoEnd: new Date().toISOString().slice(0, 10),
              rawPts: pts,
              pts,
              cumGeom: cg,
              geomKm: cg[cg.length - 1],
              distanceKm: dist,
              mode: "IN_PASSENGER_VEHICLE",
              color: settings.customPalette[prev.length % settings.customPalette.length] || "#34D399",
              tag: `Stop #${prev.length + 1}`,
              isMilestone: false,
              pacingWeight: 1.2,
              hidden: false,
              isManual: true,
            },
          ];
        });
      }
      setPickMode(null);
    },
    [pickMode, currentTime, settings, privacyZones, dataset]
  );

  const handleAutoLookupPlaces = useCallback(async () => {
    setIsLookingUp(true);
    setLookupStatus("Sending coarse rounded (~11 km) cells only...");
    try {
      const added = await lookupCoarsePlaceNames(legs, privacyZones, labels, (done, total, latest) => {
        setLookupStatus(latest ? `(${done}/${total}) Added ${latest}` : `(${done}/${total}) Scanning...`);
      });
      if (added.length > 0) {
        setLabels((prev) => [...prev, ...added]);
        setLookupStatus(`Added ${added.length} place labels (zero exact coords sent).`);
      } else {
        setLookupStatus("No new unlabeled towns found.");
      }
    } finally {
      setIsLookingUp(false);
    }
  }, [legs, privacyZones, labels]);

  const handleUpdatePrivacyZone = useCallback(
    (id: string, patch: Partial<PrivacyZone>) => {
      const nextZones = privacyZones.map((z) => (z.id === id ? { ...z, ...patch } : z));
      setPrivacyZones(nextZones);
      if (dataset) {
        const built = buildLegsFromDataset(dataset, nextZones, settings);
        setLegs(built.legs);
      }
    },
    [privacyZones, dataset, settings]
  );

  const handleDeletePrivacyZone = useCallback(
    (id: string) => {
      const nextZones = privacyZones.filter((z) => z.id !== id);
      setPrivacyZones(nextZones);
      if (dataset) {
        const built = buildLegsFromDataset(dataset, nextZones, settings);
        setLegs(built.legs);
      }
    },
    [privacyZones, dataset, settings]
  );

  const handleUpdateModeStat = useCallback((mode: TravelMode, patch: Partial<ModeStat>) => {
    setModeStats((prev) => prev.map((m) => (m.mode === mode ? { ...m, ...patch } : m)));
  }, []);

  return (
    <>
      {view === "landing" ? (
        <LandingView
          onFileSelected={handleFileSelected}
          onTryDemo={handleTryDemo}
          onStartBlank={handleStartBlank}
          isParsing={isParsing}
          parseError={parseError}
          onClearError={() => setParseError(null)}
        />
      ) : (
        <StudioView
          meta={meta}
          settings={settings}
          compiled={compiled}
          legs={legs}
          labels={labels}
          privacyZones={privacyZones}
          modeStats={modeStats}
          tiles={tilesRef.current!}
          borders={borders}
          tileVersion={tileVersion}
          currentTime={currentTime}
          isPlaying={isPlaying}
          speed={speed}
          pickMode={pickMode}
          showPrivacyOverlay={showPrivacyOverlay}
          highlightLegId={highlightLegId}
          isLookingUp={isLookingUp}
          lookupStatus={lookupStatus}
          privacyCollapsed={privacyCollapsed}
          autoMatchedPlacesCount={autoMatchedPlacesCount}
          onGoHome={() => {
            setIsPlaying(false);
            setView("landing");
          }}
          onSettingsChange={handleSettingsChange}
          onResetSettings={() => setSettings({ ...DEFAULT_SETTINGS, title: settings.title })}
          onRebuildFromDates={handleRebuildFromDates}
          onRebuildLegs={handleRebuildLegs}
          onSaveProject={handleSaveProject}
          onExportVideo={handleExportVideo}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onSeek={(t) => setCurrentTime(Math.max(0, Math.min(compiled.tTotal, t)))}
          onRestart={() => {
            setCurrentTime(0);
            setIsPlaying(true);
          }}
          onSpeedChange={setSpeed}
          onStartPick={setPickMode}
          onMapPick={handleMapPick}
          onUpdateLeg={handleUpdateLeg}
          onDeleteLeg={handleDeleteLeg}
          onMoveLeg={handleMoveLeg}
          onAddManualLeg={handleAddManualLeg}
          onJumpToLeg={handleJumpToLeg}
          onHighlightLeg={setHighlightLegId}
          onUpdateLabel={(id, patch) => setLabels((p) => p.map((l) => (l.id === id ? { ...l, ...patch } : l)))}
          onDeleteLabel={(id) => setLabels((p) => p.filter((l) => l.id !== id))}
          onAddLabelManual={() => {
            const c = compiled.cam[0] || [10.5, 76.25, 9];
            setLabels((p) => [
              ...p,
              {
                id: uid("lbl"),
                name: "New City",
                lat: c[0],
                lng: c[1],
                tier: 2,
                appearTime: 0,
                hidden: false,
                isManual: true,
              },
            ]);
          }}
          onAutoLookupPlaces={handleAutoLookupPlaces}
          onUpdatePrivacyZone={handleUpdatePrivacyZone}
          onDeletePrivacyZone={handleDeletePrivacyZone}
          onTogglePrivacyOverlay={setShowPrivacyOverlay}
          onUpdateModeStat={handleUpdateModeStat}
        />
      )}

      <ExportModal
        open={exportOpen}
        progress={exportProgress}
        result={exportResult}
        previewCanvasRef={exportPreviewCanvasRef}
        onCancel={() => exportAbortRef.current?.abort()}
        onClose={() => {
          setExportOpen(false);
          setExportProgress(null);
        }}
        onExportAgain={handleExportVideo}
      />
    </>
  );
}

export default App;
