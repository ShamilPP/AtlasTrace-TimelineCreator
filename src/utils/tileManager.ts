import { CompiledTimeline, MapStyleId } from "../types";
import { clamp, mercatorWorldPx } from "./geo";
import { MAP_STYLES } from "./presets";

interface CachedTile {
  img: HTMLImageElement;
  ok: boolean;
  lastUsed: number;
}

function buildUrl(tpl: string, z: number, x: number, y: number): string {
  return tpl.replace("{z}", String(z)).replace("{y}", String(y)).replace("{x}", String(x));
}

export class TileManager {
  private cache = new Map<string, CachedTile>();
  private inflight = new Map<string, Promise<boolean>>();
  private tick = 0;
  private maxTiles = 600;
  private onLoadCb: (() => void) | null = null;

  setOnLoad(cb: (() => void) | null) {
    this.onLoadCb = cb;
  }

  private evictIfNeeded() {
    if (this.cache.size <= this.maxTiles) return;
    const entries = Array.from(this.cache.entries()).sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    const removeCount = this.cache.size - Math.floor(this.maxTiles * 0.78);
    for (let i = 0; i < removeCount; i++) {
      this.cache.delete(entries[i][0]);
    }
  }

  getTile(url: string, request = true): HTMLImageElement | null {
    const hit = this.cache.get(url);
    if (hit) {
      hit.lastUsed = ++this.tick;
      return hit.ok ? hit.img : null;
    }
    if (request && !this.inflight.has(url)) {
      this.loadUrl(url);
    }
    return null;
  }

  private loadUrl(url: string): Promise<boolean> {
    const existing = this.inflight.get(url);
    if (existing) return existing;

    const p = new Promise<boolean>((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      const done = (ok: boolean) => {
        this.cache.set(url, { img, ok, lastUsed: ++this.tick });
        this.inflight.delete(url);
        this.evictIfNeeded();
        if (ok) this.onLoadCb?.();
        resolve(ok);
      };
      img.onload = () => done(true);
      img.onerror = () => done(false);
      img.src = url;
    });
    this.inflight.set(url, p);
    return p;
  }

  /** Draw a CORS-clean tile layer covering the exact canvas viewport (with lower-zoom fallback!) */
  drawLayer(
    ctx: CanvasRenderingContext2D,
    urlTpl: string,
    camLat: number,
    camLng: number,
    camZ: number,
    width: number,
    height: number,
    zoomBoost = 0,
    maxZ = 14
  ) {
    const z = clamp(Math.round(camZ + zoomBoost), 1, maxZ);
    const n = Math.pow(2, z);
    const [camWx, camWy] = mercatorWorldPx(camLat, camLng, camZ);
    const scale = Math.pow(2, camZ - z);
    const tileScreen = 256 * scale;

    const worldLeft = camWx / scale - width / (2 * scale);
    const worldRight = camWx / scale + width / (2 * scale);
    const worldTop = camWy / scale - height / (2 * scale);
    const worldBot = camWy / scale + height / (2 * scale);

    const x0 = Math.floor(worldLeft / 256);
    const x1 = Math.floor(worldRight / 256);
    const y0 = Math.max(0, Math.floor(worldTop / 256));
    const y1 = Math.min(n - 1, Math.floor(worldBot / 256));

    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const wtx = ((tx % n) + n) % n;
        const url = buildUrl(urlTpl, z, wtx, ty);
        const dx = Math.floor(width / 2 + (tx * 256 - camWx / scale) * scale);
        const dy = Math.floor(height / 2 + (ty * 256 - camWy / scale) * scale);
        const dw = Math.ceil(tileScreen) + 1;
        const dh = Math.ceil(tileScreen) + 1;

        const tile = this.getTile(url, true);
        if (tile) {
          ctx.drawImage(tile, dx, dy, dw, dh);
        } else {
          // Graceful fallback: draw cached parent tile crop while target tile streams in
          for (let pz = z - 1; pz >= Math.max(1, z - 4); pz--) {
            const diff = z - pz;
            const factor = Math.pow(2, diff);
            const ptx = Math.floor(wtx / factor);
            const pty = Math.floor(ty / factor);
            const pUrl = buildUrl(urlTpl, pz, ptx, pty);
            const pTile = this.getTile(pUrl, false);
            if (pTile) {
              const sw = 256 / factor;
              const sx = (wtx - ptx * factor) * sw;
              const sy = (ty - pty * factor) * sw;
              ctx.drawImage(pTile, sx, sy, sw, sw, dx, dy, dw, dh);
              break;
            }
          }
        }
      }
    }
  }

  /**
   * Deterministic pre-flight downloader before MP4 export:
   * computes EVERY tile seen across the entire camera path so exported frames have zero blurry pop-in!
   */
  async prefetchForTimeline(
    compiled: CompiledTimeline,
    styleId: MapStyleId,
    width: number,
    height: number,
    zoomBoost: number,
    onProgress?: (loaded: number, total: number) => void,
    signal?: AbortSignal
  ): Promise<void> {
    const spec = MAP_STYLES[styleId];
    const urls = new Set<string>();
    const addViewport = (camLat: number, camLng: number, camZ: number, tpl: string, boost: number) => {
      const z = clamp(Math.round(camZ + boost), 1, 13);
      const n = Math.pow(2, z);
      const [camWx, camWy] = mercatorWorldPx(camLat, camLng, camZ);
      const scale = Math.pow(2, camZ - z);
      const x0 = Math.floor((camWx / scale - width / (2 * scale)) / 256);
      const x1 = Math.floor((camWx / scale + width / (2 * scale)) / 256);
      const y0 = Math.max(0, Math.floor((camWy / scale - height / (2 * scale)) / 256));
      const y1 = Math.min(n - 1, Math.floor((camWy / scale + height / (2 * scale)) / 256));
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          const wtx = ((tx % n) + n) % n;
          urls.add(buildUrl(tpl, z, wtx, ty));
        }
      }
    };

    const refW = width > height ? 1920 : 1080;
    const resOffset = Math.log2(width / refW);
    // Sample camera every 0.35s across full timeline (plus start/end)
    const step = Math.max(1, Math.round(compiled.camFps * 0.35));
    for (let i = 0; i < compiled.cam.length; i += step) {
      const [lat, lng, rawZ] = compiled.cam[i];
      const z = rawZ + resOffset;
      addViewport(lat, lng, z, spec.tileUrl, zoomBoost);
      if (spec.hillshadeUrl) {
        addViewport(lat, lng, z, spec.hillshadeUrl, Math.max(-1, zoomBoost));
      }
    }
    if (compiled.cam.length > 0) {
      const [lat, lng, rawZ] = compiled.cam[compiled.cam.length - 1];
      const z = rawZ + resOffset;
      addViewport(lat, lng, z, spec.tileUrl, zoomBoost);
      if (spec.hillshadeUrl) addViewport(lat, lng, z, spec.hillshadeUrl, zoomBoost);
    }

    const list = Array.from(urls);
    const pending = list.filter((u) => !this.cache.has(u));
    // Bump cache cap temporarily so export never evicts tiles it just fetched!
    this.maxTiles = Math.max(this.maxTiles, list.length + 120);

    let done = list.length - pending.length;
    onProgress?.(done, list.length);
    if (pending.length === 0) return;

    const concurrency = 10;
    let cursor = 0;
    const workers = Array.from({ length: Math.min(concurrency, pending.length) }, async () => {
      while (cursor < pending.length && !signal?.aborted) {
        const idx = cursor++;
        await this.loadUrl(pending[idx]);
        done++;
        onProgress?.(done, list.length);
      }
    });
    await Promise.all(workers);
  }
}
