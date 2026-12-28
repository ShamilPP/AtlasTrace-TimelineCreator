import React, { useEffect, useRef } from "react";
import { Download, CheckCircle2, AlertCircle, X, Film } from "lucide-react";
import { ExportProgress, ExportResult } from "../utils/exporter";

interface ExportModalProps {
  open: boolean;
  progress: ExportProgress | null;
  result: ExportResult | null;
  previewCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  onCancel: () => void;
  onClose: () => void;
  onExportAgain: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  progress,
  result,
  previewCanvasRef,
  onCancel,
  onClose,
  onExportAgain,
}) => {
  const autoDownloadedRef = useRef<string | null>(null);

  useEffect(() => {
    if (result && autoDownloadedRef.current !== result.url) {
      autoDownloadedRef.current = result.url;
    }
  }, [result]);

  if (!open) return null;

  const pct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;
  const isBusy = progress && (progress.phase === "tiles" || progress.phase === "encoding" || progress.phase === "finalizing");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-white/12 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/8 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Film className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold text-white">
              {result ? "Video Ready!" : progress?.phase === "error" ? "Export Failed" : "Rendering Travel Video"}
            </h2>
          </div>
          {!isBusy && (
            <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="p-6">
          {/* Live Miniature Preview during encoding */}
          {isBusy && (
            <div className="space-y-4">
              <div className="mx-auto flex h-56 w-full items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-black">
                <canvas ref={previewCanvasRef} width={270} height={480} className="h-full w-auto object-contain" />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    {progress.phase === "tiles"
                      ? "Caching HD satellite tiles..."
                      : progress.phase === "finalizing"
                        ? "Finalizing MP4 container..."
                        : `Encoding frame ${progress.done} / ${progress.total}`}
                  </span>
                  <span className="font-mono font-bold text-emerald-300">{pct}%</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-violet-400 transition-all duration-150"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{progress.encoderLabel}</span>
                  <span>
                    {progress.etaSec !== null && progress.etaSec > 0 ? `~${progress.etaSec}s remaining` : ""}
                  </span>
                </div>
              </div>

              <button
                onClick={onCancel}
                className="w-full rounded-xl border border-white/12 bg-white/5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
              >
                Cancel Export
              </button>
            </div>
          )}

          {/* Error state */}
          {progress?.phase === "error" && (
            <div className="space-y-4 text-center">
              <AlertCircle className="mx-auto h-10 w-10 text-rose-400" />
              <p className="text-sm text-rose-200">{progress.message || "Something went wrong while exporting."}</p>
              <button
                onClick={onClose}
                className="w-full rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white hover:bg-white/20"
              >
                Close
              </button>
            </div>
          )}

          {/* Complete state */}
          {result && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4">
                <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-400" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-white">{result.fileName}</div>
                  <div className="mt-0.5 text-xs text-emerald-200/85">
                    {result.width}×{result.height} · {result.fps} fps · {result.durationSec.toFixed(1)}s ·{" "}
                    {(result.blob.size / (1024 * 1024)).toFixed(1)} MB
                  </div>
                </div>
              </div>

              <video
                src={result.url}
                controls
                playsInline
                className="mx-auto max-h-64 w-full rounded-2xl border border-white/10 bg-black"
              />

              <a
                href={result.url}
                download={result.fileName}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110"
              >
                <Download className="h-4 w-4" />
                Download {result.fileName.endsWith(".mp4") ? "MP4" : "Video"}
              </a>
              <div className="flex gap-2">
                <button
                  onClick={onExportAgain}
                  className="flex-1 rounded-xl border border-white/12 bg-white/5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  Re-Export
                </button>
                <button
                  onClick={onClose}
                  className="flex-1 rounded-xl border border-white/12 bg-white/5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  Back to Studio
                </button>
              </div>
              <div className="text-center text-[10px] text-slate-500">Encoded locally via {result.encoderUsed}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
