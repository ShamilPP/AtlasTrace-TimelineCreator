import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { CompiledTimeline, VideoSettings } from "../types";
import { ASPECT_SPECS, QUALITY_BITRATES } from "./presets";
import { OfflineBorders } from "./assets";
import { renderTimelineFrame } from "./renderer";
import { TileManager } from "./tileManager";

export interface ExportProgress {
  phase: "tiles" | "encoding" | "finalizing" | "done" | "error" | "cancelled";
  encoderLabel: string;
  done: number;
  total: number;
  etaSec: number | null;
  message?: string;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
  encoderUsed: string;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
}

async function pickWebCodecsConfig(width: number, height: number, bitrate: number, fps: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return null;
  // Try High, Main, Baseline H.264 levels suitable for 1080p/720p up to 60fps
  const candidates = ["avc1.64002a", "avc1.640028", "avc1.4d002a", "avc1.4d0028", "avc1.420028", "avc1.42001f"];
  for (const codec of candidates) {
    const cfg: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate,
      framerate: fps,
      hardwareAcceleration: "prefer-hardware",
      latencyMode: "quality",
    };
    try {
      const sup = await VideoEncoder.isConfigSupported(cfg);
      if (sup.supported) return sup.config || cfg;
    } catch {
      // try next codec
    }
    try {
      const soft: VideoEncoderConfig = { ...cfg, hardwareAcceleration: "no-preference" };
      const sup = await VideoEncoder.isConfigSupported(soft);
      if (sup.supported) return sup.config || soft;
    } catch {
      // try next codec
    }
  }
  return null;
}

export async function exportTravelVideo(
  compiled: CompiledTimeline,
  settings: VideoSettings,
  tiles: TileManager,
  borders: OfflineBorders | null,
  previewCanvas: HTMLCanvasElement | null,
  onProgress: (p: ExportProgress) => void,
  signal: AbortSignal
): Promise<ExportResult> {
  const [width, height] = ASPECT_SPECS[settings.aspect].res[settings.resolution];
  const fps = settings.fps;
  const totalFrames = Math.max(1, Math.round(compiled.tTotal * fps));
  const bitrate = QUALITY_BITRATES[settings.quality][settings.resolution === "1080p" ? "bps1080" : "bps720"];
  const slug = (settings.title || "travel-timeline")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "travel-timeline";

  // Ensure fonts are loaded before rendering into offscreen export canvas
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  // Phase 1: Prefetch EVERY tile needed along the camera curve so zero blurry pop-in occurs!
  onProgress({
    phase: "tiles",
    encoderLabel: "Preparing HD satellite tiles",
    done: 0,
    total: 1,
    etaSec: null,
  });
  await tiles.prefetchForTimeline(
    compiled,
    settings.mapStyle,
    width,
    height,
    settings.tileZoomBoost,
    (done, total) => {
      onProgress({
        phase: "tiles",
        encoderLabel: "Caching satellite tiles",
        done,
        total,
        etaSec: null,
      });
    },
    signal
  );
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");

  // Offscreen exact-resolution export canvas
  const off = document.createElement("canvas");
  off.width = width;
  off.height = height;
  const ctx = off.getContext("2d", { alpha: false, willReadFrequently: false });
  if (!ctx) throw new Error("Unable to create 2D export canvas.");

  const wantMp4 = settings.exportFormat !== "webm";
  const wcConfig = wantMp4 ? await pickWebCodecsConfig(width, height, bitrate, fps) : null;

  // Phase 2A: PRIMARY — Deterministic offline WebCodecs H.264 MP4 muxing! (Zero dropped frames, universally playable!)
  if (wcConfig) {
    const encoderLabel = `WebCodecs H.264 (${wcConfig.codec})`;
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: "avc",
        width,
        height,
      },
      fastStart: "in-memory",
    });

    let encodeErr: Error | null = null;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta);
      },
      error: (e) => {
        encodeErr = e;
      },
    });
    encoder.configure(wcConfig);

    const startWall = performance.now();
    const frameDurUs = Math.round(1_000_000 / fps);
    const previewCtx = previewCanvas ? previewCanvas.getContext("2d") : null;

    for (let i = 0; i < totalFrames; i++) {
      if (signal.aborted) {
        try {
          encoder.close();
        } catch {
          /* ignore */
        }
        throw new DOMException("Cancelled", "AbortError");
      }
      if (encodeErr) throw encodeErr;

      const t = i / fps;
      renderTimelineFrame(ctx, width, height, t, compiled, settings, tiles, borders);

      // Update small live export thumbnail preview every 3 frames
      if (previewCanvas && previewCtx && i % 3 === 0) {
        previewCtx.drawImage(off, 0, 0, previewCanvas.width, previewCanvas.height);
      }

      const frame = new VideoFrame(off, {
        timestamp: i * frameDurUs,
        duration: frameDurUs,
      });
      encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();

      // Backpressure control so GPU encoder queue stays silky without OOM
      if (encoder.encodeQueueSize > 8) {
        await new Promise<void>((resolve) => {
          const check = () => {
            if (encoder.encodeQueueSize <= 4 || signal.aborted) resolve();
            else setTimeout(check, 6);
          };
          check();
        });
      }

      // Yield periodically so progress UI stays buttery responsive
      if (i % 4 === 0 || i === totalFrames - 1) {
        const elapsed = (performance.now() - startWall) / 1000;
        const rate = (i + 1) / Math.max(0.05, elapsed);
        const etaSec = Math.max(0, Math.round((totalFrames - (i + 1)) / rate));
        onProgress({
          phase: "encoding",
          encoderLabel,
          done: i + 1,
          total: totalFrames,
          etaSec,
        });
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    onProgress({
      phase: "finalizing",
      encoderLabel,
      done: totalFrames,
      total: totalFrames,
      etaSec: 0,
    });
    await encoder.flush();
    encoder.close();
    muxer.finalize();

    const blob = new Blob([target.buffer], { type: "video/mp4" });
    return {
      blob,
      url: URL.createObjectURL(blob),
      fileName: `${slug}.mp4`,
      mimeType: "video/mp4",
      encoderUsed: encoderLabel,
      width,
      height,
      fps,
      durationSec: compiled.tTotal,
    };
  }

  // Phase 2B: FALLBACK — MediaRecorder (Firefox / older browsers without WebCodecs H.264)
  if (typeof MediaRecorder === "undefined" || !("captureStream" in off)) {
    throw new Error("Your browser does not support in-browser video export. Please try Chrome, Edge, or Safari 16.4+.");
  }

  const mimeCandidates =
    settings.exportFormat === "mp4"
      ? ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
      : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
  const isMp4 = mimeType.includes("mp4");
  const encoderLabel = `MediaRecorder (${mimeType || "default"})`;

  const stream = off.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: mimeType || undefined,
    videoBitsPerSecond: bitrate,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stopPromise = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  const previewCtx = previewCanvas ? previewCanvas.getContext("2d") : null;
  recorder.start(100);
  const startWall = performance.now();

  await new Promise<void>((resolve, reject) => {
    const step = () => {
      if (signal.aborted) {
        recorder.stop();
        reject(new DOMException("Cancelled", "AbortError"));
        return;
      }
      const elapsed = (performance.now() - startWall) / 1000;
      const t = Math.min(compiled.tTotal, elapsed);
      renderTimelineFrame(ctx, width, height, t, compiled, settings, tiles, borders);
      if (previewCanvas && previewCtx) {
        previewCtx.drawImage(off, 0, 0, previewCanvas.width, previewCanvas.height);
      }
      const done = Math.min(totalFrames, Math.round(t * fps));
      onProgress({
        phase: "encoding",
        encoderLabel,
        done,
        total: totalFrames,
        etaSec: Math.max(0, Math.round(compiled.tTotal - elapsed)),
      });
      if (elapsed >= compiled.tTotal) {
        resolve();
      } else {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  });

  onProgress({ phase: "finalizing", encoderLabel, done: totalFrames, total: totalFrames, etaSec: 0 });
  recorder.stop();
  await stopPromise;
  stream.getTracks().forEach((tr) => tr.stop());

  const blob = new Blob(chunks, { type: mimeType || (isMp4 ? "video/mp4" : "video/webm") });
  return {
    blob,
    url: URL.createObjectURL(blob),
    fileName: `${slug}.${isMp4 ? "mp4" : "webm"}`,
    mimeType: blob.type,
    encoderUsed: encoderLabel,
    width,
    height,
    fps,
    durationSec: compiled.tTotal,
  };
}
