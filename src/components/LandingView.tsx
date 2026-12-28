import React, { useRef, useState } from "react";
import {
  Upload,
  ShieldCheck,
  Sparkles,
  Film,
  Map as MapIcon,
  HelpCircle,
  X,
  Plus,
  Play,
  FileJson,
  Smartphone,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

import { BrandIcon } from "./BrandIcon";

interface LandingViewProps {
  onFileSelected: (file: File) => void;
  onTryDemo: () => void;
  onStartBlank: () => void;
  isParsing: boolean;
  parseError: string | null;
  onClearError: () => void;
}

export const LandingView: React.FC<LandingViewProps> = ({
  onFileSelected,
  onTryDemo,
  onStartBlank,
  isParsing,
  parseError,
  onClearError,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  const handleBrowse = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFileSelected(file);
    e.target.value = "";
  };

  return (
    <div className="topo-bg relative min-h-screen overflow-hidden text-slate-100">
      {/* Subtle decorative SVG contour rings */}
      <svg
        className="pointer-events-none fixed inset-0 h-full w-full opacity-[0.06]"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <path
          d="M-80 640 C180 480, 420 720, 720 520 C1020 320, 1180 420, 1520 180"
          fill="none"
          stroke="#34d399"
          strokeWidth="1.5"
        />
        <path
          d="M-80 710 C220 520, 440 770, 760 560 C1060 360, 1220 460, 1520 250"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="1.2"
        />
        <path
          d="M-60 220 C260 310, 490 90, 820 220 C1120 340, 1260 120, 1520 140"
          fill="none"
          stroke="#a78bfa"
          strokeWidth="1.1"
        />
        <circle cx="1120" cy="280" r="140" fill="none" stroke="#ffffff" strokeDasharray="4 8" />
        <circle cx="1120" cy="280" r="220" fill="none" stroke="#ffffff" strokeDasharray="2 10" />
      </svg>

      {/* Header */}
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <BrandIcon size={38} className="shadow-lg shadow-emerald-500/15" />
          <div>
            <div className="text-base font-extrabold tracking-tight text-white">AtlasTrace</div>
            <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-slate-400">
              Timeline Studio
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 sm:flex">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% Local · Zero Upload
          </div>
          <button
            onClick={() => setShowGuide(true)}
            className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/10"
          >
            <HelpCircle className="h-3.5 w-3.5 text-slate-400" />
            How to Export
          </button>
        </div>
      </header>

      {/* Hero + Dropzone */}
      <main className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-6 pb-20 pt-8 text-center md:pt-14">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-xs font-medium text-slate-300 backdrop-blur">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          Free Satellite Imagery · WebCodecs MP4 Export · Zero Backend
        </div>

        <h1 className="max-w-3xl text-4xl font-black leading-[1.06] tracking-tight text-white sm:text-5xl md:text-6xl">
          Turn your Google Maps{" "}
          <span
            className="bg-gradient-to-r from-emerald-300 via-cyan-300 to-violet-300 bg-clip-text font-semibold italic text-transparent"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            Timeline
          </span>{" "}
          into a cinematic film
        </h1>

        <p className="mt-5 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
          Drop your exported Google Maps JSON to generate a smooth satellite travel animation with
          glowing routes, live km counter, smart location labels, and automatic Home &amp; Work privacy
          masking — entirely inside your browser.
        </p>

        {/* Primary Drag & Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
          }}
          className={`group relative mt-10 w-full max-w-2xl cursor-pointer overflow-hidden rounded-3xl border-2 border-dashed p-10 transition-all duration-200 sm:p-12 ${
            dragging
              ? "scale-[1.015] border-emerald-400 bg-emerald-500/12 shadow-[0_0_60px_rgba(16,185,129,0.28)]"
              : "border-white/18 bg-slate-900/55 shadow-2xl shadow-black/50 backdrop-blur-xl hover:border-emerald-400/60 hover:bg-slate-900/75"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleBrowse}
            className="hidden"
          />

          <div className="pointer-events-none flex flex-col items-center">
            <div className="relative mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 ring-1 ring-emerald-400/35 transition-transform duration-200 group-hover:-translate-y-1">
              <div className="animate-pulse-ring absolute inset-0 rounded-2xl border border-emerald-400/50" />
              {isParsing ? (
                <div className="h-7 w-7 animate-spin rounded-full border-2 border-emerald-300 border-t-transparent" />
              ) : (
                <Upload className="h-7 w-7 text-emerald-300" />
              )}
            </div>

            <div className="text-lg font-bold text-white sm:text-xl">
              {isParsing
                ? "Analyzing your timeline locally..."
                : dragging
                  ? "Release to open your Timeline"
                  : "Drag & drop your Timeline JSON"}
            </div>
            <div className="mt-1.5 text-sm text-slate-400">
              or <span className="font-semibold text-emerald-300 underline decoration-emerald-400/50 underline-offset-4">choose a file</span> from your computer
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-slate-400">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2.5 py-1 ring-1 ring-white/10">
                <FileJson className="h-3 w-3 text-cyan-300" />
                Timeline.json
              </span>
              <span className="rounded-full bg-white/[0.05] px-2.5 py-1 ring-1 ring-white/10">
                Semantic History
              </span>
              <span className="rounded-full bg-white/[0.05] px-2.5 py-1 ring-1 ring-white/10">
                Records.json
              </span>
              <span className="rounded-full bg-white/[0.05] px-2.5 py-1 ring-1 ring-white/10">
                Saved Project JSON
              </span>
            </div>
          </div>
        </div>

        {/* Error banner */}
        {parseError && (
          <div className="mt-4 flex w-full max-w-2xl items-start gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-left text-sm text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div className="flex-1">{parseError}</div>
            <button onClick={onClearError} className="text-rose-300 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Secondary Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onTryDemo}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110 active:scale-[0.98]"
          >
            <Play className="h-4 w-4 fill-current" />
            Demo
          </button>
          <button
            onClick={onStartBlank}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-white/25 hover:bg-white/10"
          >
            <Plus className="h-4 w-4 text-emerald-300" />
            Start Blank Timeline
          </button>
        </div>

        {/* Compact Capability Strip */}
        <div className="mt-14 grid w-full max-w-4xl grid-cols-1 gap-4 text-left sm:grid-cols-3">
          <div className="rounded-2xl border border-white/8 bg-white/[0.025] p-5 backdrop-blur">
            <ShieldCheck className="mb-3 h-5 w-5 text-emerald-400" />
            <div className="text-sm font-bold text-white">Privacy First</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Parsed and rendered purely in browser memory. Auto-detects Home &amp; Work clusters and
              masks them behind an adjustable privacy radius.
            </p>
          </div>
          <div className="rounded-2xl border border-white/8 bg-white/[0.025] p-5 backdrop-blur">
            <MapIcon className="mb-3 h-5 w-5 text-cyan-400" />
            <div className="text-sm font-bold text-white">Free 3D Satellite Maps</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Esri World Imagery blended with hillshade relief, Dark Noir, and Editorial Light
              styles — with zero API keys and zero subscription fees.
            </p>
          </div>
          <div className="rounded-2xl border border-white/8 bg-white/[0.025] p-5 backdrop-blur">
            <Film className="mb-3 h-5 w-5 text-violet-400" />
            <div className="text-sm font-bold text-white">Full Studio &amp; MP4 Export</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Simple &amp; Advanced tabs, full trip &amp; label editor, 9:16 / 16:9 / 1:1 / 4:5
              ratios, and deterministic WebCodecs H.264 MP4 export.
            </p>
          </div>
        </div>

        {/* Below-the-fold SEO & GEO Content (mirrors JSON-LD HowTo + FAQPage 1:1) */}
        <section id="how-it-works" className="mt-24 w-full max-w-5xl text-left">
          <div className="text-center">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-300">
              How It Works
            </div>
            <h2 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
              Turn Google Maps Timeline JSON into a travel recap MP4 in 2 minutes
            </h2>
            <p className="mx-auto mt-2.5 max-w-2xl text-sm text-slate-400">
              AtlasTrace works directly in your browser with zero server uploads, making it the
              fastest private way to join the 2026 travel timeline animation trend for Instagram
              Reels, TikTok, and YouTube Shorts.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                n: "01",
                title: "Export Timeline data from Google Maps",
                body: "Android: Settings → Location → Location services → Timeline → Export Timeline data. iPhone: Google Maps → Profile → Your Timeline → Menu (⋯) → Location & privacy settings → Export Timeline data.",
              },
              {
                n: "02",
                title: "Drop your Timeline.json file into AtlasTrace",
                body: "Drag and drop the exported JSON file onto the box above. Everything is parsed locally in browser memory with automatic Home and Work privacy masking.",
              },
              {
                n: "03",
                title: "Customize style, length, and timeline stops",
                body: "Pick 9:16 Reels/Shorts, 16:9 YouTube, 4:5, or 1:1, choose Satellite 3D, Dark Noir, or Editorial Light, adjust video length, and edit trips or labels in the Timeline tab.",
              },
              {
                n: "04",
                title: "Export watermark-free MP4",
                body: "Click Export MP4 to prefetch HD satellite tiles and encode a crisp H.264 MP4 directly on your device — ready to post with your favourite trending audio.",
              },
            ].map((step) => (
              <div
                key={step.n}
                className="rounded-2xl border border-white/8 bg-slate-900/45 p-5 backdrop-blur"
              >
                <div className="font-mono text-xs font-bold text-emerald-400">{step.n}</div>
                <h3 className="mt-2 text-sm font-bold text-white">{step.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{step.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Feature Comparison Matrix (Answer-First GEO Block) */}
        <section id="why-atlastrace" className="mt-20 w-full max-w-4xl text-left">
          <div className="text-center">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-300">
              Built for Privacy &amp; Quality
            </div>
            <h2 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
              Why creators choose AtlasTrace
            </h2>
          </div>

          <div className="mt-7 overflow-hidden rounded-2xl border border-white/10 bg-slate-900/50 backdrop-blur">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-white/10 bg-white/[0.03] text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3.5 font-bold">Feature</th>
                    <th className="px-4 py-3.5 font-bold text-emerald-300">AtlasTrace</th>
                    <th className="px-4 py-3.5 font-bold">Generic Video Editors / Cloud Tools</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6 text-slate-300">
                  <tr>
                    <td className="px-4 py-3 font-medium text-white">Price &amp; Watermark</td>
                    <td className="px-4 py-3 text-emerald-300">Free ($0) · No watermark</td>
                    <td className="px-4 py-3 text-slate-400">Paid plans or watermarked exports</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-white">Location Data Privacy</td>
                    <td className="px-4 py-3 text-emerald-300">100% in-browser · Zero upload</td>
                    <td className="px-4 py-3 text-slate-400">Often uploads raw GPS history to servers</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-white">Hide Home &amp; Work</td>
                    <td className="px-4 py-3 text-emerald-300">Automatic detection + radius mask</td>
                    <td className="px-4 py-3 text-slate-400">Manual trimming or exposed addresses</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-white">Satellite Map Quality</td>
                    <td className="px-4 py-3 text-emerald-300">Esri Imagery + 3D Hillshade relief</td>
                    <td className="px-4 py-3 text-slate-400">Blurry Blue Marble or flat vectors</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-white">India &amp; World Place Names</td>
                    <td className="px-4 py-3 text-emerald-300">2,885 India + 1,600 world offline</td>
                    <td className="px-4 py-3 text-slate-400">Missing towns or API rate limits</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-white">Direct MP4 Export</td>
                    <td className="px-4 py-3 text-emerald-300">WebCodecs H.264 1080p (9:16–16:9)</td>
                    <td className="px-4 py-3 text-slate-400">Screen-record glitches or server queues</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* FAQ Accordion (1:1 mirror of FAQPage JSON-LD) */}
        <section id="faq" className="mt-20 w-full max-w-4xl text-left">
          <div className="text-center">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-300">
              FAQ
            </div>
            <h2 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="mt-7 space-y-3">
            {[
              {
                q: "Is AtlasTrace free and watermark-free?",
                a: "Yes. AtlasTrace is completely free with zero watermarks, no subscriptions, and no account required.",
              },
              {
                q: "Does AtlasTrace upload my Google Maps Timeline to a server?",
                a: "No. Parsing, Home & Work privacy masking, satellite map rendering, and MP4 video encoding all happen strictly inside your web browser memory. Your location history never leaves your device.",
              },
              {
                q: "How do I hide my home and work addresses in the travel video?",
                a: "AtlasTrace automatically detects HOME, INFERRED_HOME, WORK, and INFERRED_WORK clusters from your Google Maps Timeline and masks routes within an adjustable radius (default 3.0 km) to broad public area anchors without breaking the continuous animation.",
              },
              {
                q: "Which Google Maps Timeline formats are supported?",
                a: "AtlasTrace supports modern on-device Timeline.json and location-history.json exports (semanticSegments), legacy Google Takeout Semantic Location History (timelineObjects), Records.json (locations array), geo: URI strings, and saved AtlasTrace project JSON files.",
              },
              {
                q: "Does it show city names automatically for India and worldwide?",
                a: "Yes. AtlasTrace bundles an offline atlas of 2,885 Indian cities, towns, and hill stations, 36 Indian states/UTs, 589 districts, and 1,600 global cities plus borders so place names appear immediately without external lookups.",
              },
              {
                q: "Why is the exported MP4 video silent?",
                a: "Most Instagram Reels, TikTok, and YouTube Shorts travel recap videos pair map animations with trending in-app audio. Exporting a clean silent MP4 lets you add any trending track when posting.",
              },
              {
                q: "Which browsers support direct MP4 export?",
                a: "Chrome, Edge, Safari 16.4+, Arc, Brave, and Opera encode crisp H.264 MP4 files directly using WebCodecs. Other browsers automatically fall back to WebM recording via MediaRecorder.",
              },
              {
                q: "Can I edit trips, colours, or add custom locations?",
                a: "Yes. Use the Timeline tab to rename trips, adjust distances and modes, toggle milestone pills, add custom labels or privacy zones by clicking directly on the map, and save your project JSON for later.",
              },
            ].map((item) => (
              <details
                key={item.q}
                className="group rounded-2xl border border-white/8 bg-slate-900/45 px-5 py-4 backdrop-blur transition open:border-emerald-400/30 open:bg-slate-900/70"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-bold text-white">
                  <span>{item.q}</span>
                  <span className="shrink-0 text-emerald-300 transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-2.5 text-xs leading-relaxed text-slate-300 sm:text-sm">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Clean SEO Footer */}
        <footer className="mt-20 flex w-full max-w-5xl flex-col items-center justify-between gap-4 border-t border-white/8 pt-8 text-xs text-slate-400 sm:flex-row">
          <div>
            Built by{" "}
            <a
              href="https://codewithshamil.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-emerald-300 hover:underline"
            >
              codewithshamil.com
            </a>{" "}
            · 100% browser-based &amp; private
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a href="/how-to-export-google-maps-timeline/" className="hover:text-white">
              Export Guide
            </a>
            <a href="/travel-wrapped-2026/" className="hover:text-white">
              Travel Wrapped 2026
            </a>
            <a href="/india-travel-timeline/" className="hover:text-white">
              India &amp; Kerala
            </a>
            <a href="/compare/" className="hover:text-white">
              Compare
            </a>
            <a
              href="https://github.com/ShamilPP/AtlasTrace-TimelineCreator"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white"
            >
              GitHub
            </a>
            <a href="/llms.txt" className="hover:text-white">
              llms.txt
            </a>
            <a href="/sitemap.xml" className="hover:text-white">
              sitemap.xml
            </a>
          </div>
        </footer>
      </main>

      {/* Export Guide Modal */}
      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-white/12 bg-slate-900 p-6 text-left shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Smartphone className="h-5 w-5 text-emerald-400" />
                <h2 className="text-lg font-bold text-white">How to export Google Maps Timeline</h2>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-slate-300">
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                <div className="font-bold text-emerald-300">Android (Recommended)</div>
                <ol className="mt-2 list-inside list-decimal space-y-1 text-xs leading-relaxed text-slate-300">
                  <li>Open device <strong>Settings → Location → Location services → Timeline</strong></li>
                  <li>Tap <strong>Export Timeline data</strong></li>
                  <li>Save the <code className="rounded bg-black/40 px-1.5 py-0.5 text-cyan-300">Timeline.json</code> / <code className="rounded bg-black/40 px-1.5 py-0.5 text-cyan-300">location-history.json</code> file and drop it here</li>
                </ol>
              </div>
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                <div className="font-bold text-cyan-300">iPhone / iPad (iOS)</div>
                <ol className="mt-2 list-inside list-decimal space-y-1 text-xs leading-relaxed text-slate-300">
                  <li>Open <strong>Google Maps → Profile icon → Your Timeline</strong></li>
                  <li>Tap <strong>⋯ Menu → Location &amp; privacy settings</strong></li>
                  <li>Tap <strong>Export Timeline data</strong> and save to Files</li>
                </ol>
              </div>
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                <div className="font-bold text-violet-300">Older Google Takeout Files</div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  Legacy <code className="rounded bg-black/40 px-1.5 py-0.5">Records.json</code> and
                  monthly <code className="rounded bg-black/40 px-1.5 py-0.5">YYYY_MONTH.json</code>{" "}
                  Semantic Location History files are also supported automatically.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Everything stays strictly on your computer — nothing is sent to any server.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
