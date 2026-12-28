<p align="center">
  <img src="public/icon-512.png" alt="AtlasTrace icon" width="88" height="88" />
</p>

<h1 align="center">AtlasTrace</h1>

<p align="center">
  <strong>Turn your exported Google Maps Timeline (<code>Timeline.json</code> / <code>location-history.json</code>) into a cinematic 3D satellite travel video MP4 — 100% locally in your browser.</strong>
</p>

<p align="center">
  <a href="https://atlastrace.codewithshamil.com/"><strong>Live App →</strong></a> ·
  <a href="https://atlastrace.codewithshamil.com/how-to-export-google-maps-timeline/">Export Guide</a> ·
  <a href="https://atlastrace.codewithshamil.com/travel-wrapped-2026/">Travel Wrapped 2026</a> ·
  <a href="https://atlastrace.codewithshamil.com/compare/">Compare Tools</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/price-100%25%20free-10b981?style=flat-square" alt="100% Free" />
  <img src="https://img.shields.io/badge/uploads-zero%20(client--side)-38bdf8?style=flat-square" alt="Zero Upload" />
  <img src="https://img.shields.io/badge/watermark-none-a78bfa?style=flat-square" alt="No Watermark" />
  <img src="https://img.shields.io/badge/export-WebCodecs%20H.264%20MP4-fbbf24?style=flat-square" alt="WebCodecs MP4" />
  <img src="https://img.shields.io/badge/license-MIT-slate?style=flat-square" alt="MIT License" />
</p>

<p align="center">
  <img src="public/og-image.jpg" alt="AtlasTrace preview showing a 2026 Kerala satellite travel timeline video" width="100%" />
</p>

---

## Why AtlasTrace?

Most map animation tools either charge monthly subscriptions, stamp watermarks on exports, ask you to upload raw GPS location history to a cloud server, or leave smaller towns blank.

**AtlasTrace runs entirely inside your browser memory.** Drop your file, inspect your privacy shield rings, customize every trip and colour theme, and render a crisp watermark-free `1080p` H.264 `.mp4` directly on your device — zero backend, zero API keys, zero sign-up.

### Key Features
- **Zero Upload & 100% Local:** Parsing, route smoothing, privacy masking, Canvas2D rendering, and MP4 encoding (`WebCodecs VideoEncoder` + `mp4-muxer`) happen exclusively on your machine.
- **Automatic Home & Work Privacy Shield:** Detects `HOME`, `INFERRED_HOME`, `WORK`, and `INFERRED_WORK` clusters and masks routes within an adjustable radius (default `3.0 km`) to public area anchors — without breaking continuous animation.
- **All Google Maps Formats Supported:**
  - Modern on-device **`Timeline.json`** / **`location-history.json`** (`semanticSegments`)
  - Legacy Google Takeout **Semantic Location History** (`YYYY_MONTH.json` / `timelineObjects`)
  - Legacy **`Records.json`** (`locations` array)
  - Saved AtlasTrace **project `.json`** files
- **Free 3D Satellite & Vector Styles:** CORS-clean Esri `World_Imagery` + `World_Hillshade` 3D relief, CARTO `Dark Noir`, and `Editorial Light` — no API key required.
- **Offline India & World Atlas (`< 1 MB`):** Built-in place names & simplified borders for **2,885 Indian cities/towns/hill stations**, **36 states/UTs**, **589 districts**, and **1,600 global cities**.
- **Full Editing Studio:**
  - **Simple tab:** Title/subtitle, duration (`8–120s`), aspect ratio (`9:16`, `16:9`, `4:5`, `1:1`), date range, map style, route palette, privacy radius, and overlay toggles.
  - **Advanced tab:** Camera smoothing, zoom-out reveal, glowing route ribbon/dot tuning, typography, `alwaysShowLocations`, custom hex swatches, and bitrate/encoding controls.
  - **Timeline tab:** Add/edit/reorder/hide trips, edit place labels & tiers, click directly on the map to add labels or extra privacy zones, and save/reload project JSON.
- **Live Pre-Masked Demo:** Click **Demo** on the homepage to explore a real 13,379 km Kerala 2026 sample immediately (pre-masked & audited `>= 4.7 km` from any real Home/Work cluster).

---

## Comparison

| Feature | **AtlasTrace** | Timeline Visualizer | MapAnim | AnimateMyTravel |
| --- | --- | --- | --- | --- |
| Price | **Free ($0)** | Free | Freemium / Paid | Freemium / Paid |
| Watermark | **None** | None | Free tier limits | Free tier limits |
| Zero server upload | **Yes (100% browser)** | Yes | Browser / upload options | Web itinerary input |
| Real Google Timeline JSON | **Yes (all formats)** | Yes | Yes | Manual cities / photos |
| Auto Home & Work masking | **Yes (adjustable 3 km)** | No built-in auto mask | Manual | N/A |
| Offline India + World labels | **2,885 India + 1,600 world** | Basemap labels | Online labels | City search |
| Full trip & label editor | **Yes + save project JSON** | Basic filters | Route customization | Itinerary editor |

---

## How to Export Your Google Maps Timeline JSON

### Android (Recommended)
1. Open device **Settings → Location → Location services → Timeline**
2. Tap **Export Timeline data → Continue**
3. Save `Timeline.json` or `location-history.json`

### iPhone / iPad (iOS)
1. Open **Google Maps → Profile picture → Settings → Personal content** *(or **Your Timeline → ⋯ Menu → Location & privacy settings**)*
2. Tap **Export Timeline data**
3. Choose **Save to Files**

Drop the exported `.json` file into **[atlastrace.codewithshamil.com](https://atlastrace.codewithshamil.com/)**, customize, and hit **Export MP4**. *(For troubleshooting and Takeout details, see the [Export Guide](https://atlastrace.codewithshamil.com/how-to-export-google-maps-timeline/).)*

---

## Privacy Guarantee
- Your exported `.json` file is **never** uploaded, stored, or sent to analytics.
- External requests are limited to public CORS-enabled map tiles (Esri World Imagery / Hillshade, CARTO basemaps) and an **optional** manual OSM Nominatim lookup button that rounds coordinates to `0.1°` (~11 km) and skips privacy zones.
- This repository includes **zero** personal exports; `.gitignore` blocks `*Timeline*.json`, `Records.json`, `semanticSegments*.json`, and `.env*` files.

---

## Local Development

```bash
npm install
npm run dev      # http://localhost:5173
```

### Type-Check & Production Build

```bash
npx tsc --noEmit && npm run build   # outputs dist/
```

### Deploy on Vercel
`vercel.json` is pre-configured with Vite SPA rewrites (excluding `/assets/`, `/.well-known/`, SEO files, and static guide pages), immutable asset caching, and strict security headers (HSTS, CSP, `X-Frame-Options`, COOP).

---

## Tech Stack
- **UI:** React 19, TypeScript, Vite 8, Tailwind CSS v4, `lucide-react`
- **Rendering:** Shared WYSIWYG Canvas2D engine for both live preview and deterministic frame-by-frame export
- **Encoding:** `WebCodecs VideoEncoder` + `mp4-muxer` (`fastStart: "in-memory"`), with automatic `MediaRecorder` WebM fallback
- **Geospatial Assets:** `topojson-client`, GeoNames cleaned place datasets, simplified India state/district & world country boundaries

---

## Contributing & License
Issues and pull requests are welcome!
Licensed under the **[MIT License](LICENSE)**.

Built by **Shamil** — [codewithshamil.com](https://codewithshamil.com/)
