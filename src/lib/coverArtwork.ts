import { BRAND } from './brand';

const COVER_W = 720;
const COVER_H = 1000;

let cachedLeatherCanvas: HTMLCanvasElement | null = null;
const frontCoverCache = new Map<string, string>();
let backCoverCache: string | null = null;
let loadedLogoImage: HTMLImageElement | null = null;
let logoLoadPromise: Promise<HTMLImageElement | null> | null = null;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Loads the attached Rose X emblem image once for high-fidelity halftone dot-matrix sampling.
 */
export function loadBrandLogoImage(): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (loadedLogoImage) return Promise.resolve(loadedLogoImage);
  if (logoLoadPromise) return logoLoadPromise;

  logoLoadPromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedLogoImage = img;
      // Clear caches so next render upgrades to sampled bitmap emblem
      frontCoverCache.clear();
      backCoverCache = null;
      resolve(img);
    };
    img.onerror = () => {
      resolve(null);
    };
    img.src = BRAND.logoUrl;
  });

  return logoLoadPromise;
}

/**
 * Generates a high-relief Voronoi-like royal-indigo pebble-grain leather canvas texture (#22357a -> #142254).
 */
function getLeatherBaseCanvas(): HTMLCanvasElement {
  if (cachedLeatherCanvas) return cachedLeatherCanvas;

  const canvas = document.createElement('canvas');
  canvas.width = COVER_W;
  canvas.height = COVER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Base deep indigo leather gradient
  const baseGrad = ctx.createLinearGradient(0, 0, COVER_W, COVER_H);
  baseGrad.addColorStop(0, '#243984');
  baseGrad.addColorStop(0.42, '#1d3072');
  baseGrad.addColorStop(0.78, '#17275e');
  baseGrad.addColorStop(1, '#121f4d');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, COVER_W, COVER_H);

  // Build seamless Voronoi-like pebble grain on a 160x160 tile and stamp across cover
  const tileSize = 160;
  const tile = document.createElement('canvas');
  tile.width = tileSize;
  tile.height = tileSize;
  const tctx = tile.getContext('2d');

  if (tctx) {
    const grid = 14;
    const cellSize = tileSize / grid;
    const rand = mulberry32(20270519);
    const pts: Array<{ x: number; y: number }> = [];

    for (let gy = 0; gy < grid; gy++) {
      for (let gx = 0; gx < grid; gx++) {
        pts.push({
          x: (gx + 0.16 + rand() * 0.68) * cellSize,
          y: (gy + 0.16 + rand() * 0.68) * cellSize,
        });
      }
    }

    const imgData = tctx.createImageData(tileSize, tileSize);
    const data = imgData.data;

    for (let y = 0; y < tileSize; y++) {
      const gy = Math.floor(y / cellSize);
      for (let x = 0; x < tileSize; x++) {
        const gx = Math.floor(x / cellSize);
        let d1 = 1e9;
        let d2 = 1e9;
        let nearDx = 0;
        let nearDy = 0;

        for (let oy = -1; oy <= 1; oy++) {
          const ny = (gy + oy + grid) % grid;
          for (let ox = -1; ox <= 1; ox++) {
            const nx = (gx + ox + grid) % grid;
            const p = pts[ny * grid + nx];
            let dx = p.x - x;
            let dy = p.y - y;
            if (dx > tileSize / 2) dx -= tileSize;
            if (dx < -tileSize / 2) dx += tileSize;
            if (dy > tileSize / 2) dy -= tileSize;
            if (dy < -tileSize / 2) dy += tileSize;
            const dist = Math.hypot(dx, dy);
            if (dist < d1) {
              d2 = d1;
              d1 = dist;
              nearDx = dx;
              nearDy = dy;
            } else if (dist < d2) {
              d2 = dist;
            }
          }
        }

        const edge = Math.min(1, (d2 - d1) / (cellSize * 0.42));
        const dome = Math.pow(edge, 0.55);
        // Directional studio light from top-left (-0.7, -0.7)
        const dirLight = (-nearDx * 0.7 - nearDy * 0.7) / (cellSize * 0.65);
        const shade = dome * 0.75 + Math.max(-0.45, Math.min(0.45, dirLight)) * 0.28;

        const idx = (y * tileSize + x) * 4;
        const r = Math.max(12, Math.min(62, Math.round(18 + shade * 30)));
        const g = Math.max(22, Math.min(86, Math.round(31 + shade * 42)));
        const b = Math.max(54, Math.min(158, Math.round(74 + shade * 68)));
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 215;
      }
    }

    tctx.putImageData(imgData, 0, 0);
    const pattern = ctx.createPattern(tile, 'repeat');
    if (pattern) {
      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, COVER_W, COVER_H);
      ctx.restore();
    }
  }

  // Soft studio leather sheen & natural vignette
  const sheen = ctx.createRadialGradient(
    COVER_W * 0.28,
    COVER_H * 0.2,
    40,
    COVER_W * 0.5,
    COVER_H * 0.52,
    COVER_W * 0.95
  );
  sheen.addColorStop(0, 'rgba(130, 165, 255, 0.15)');
  sheen.addColorStop(0.55, 'rgba(20, 34, 84, 0.04)');
  sheen.addColorStop(1, 'rgba(8, 14, 38, 0.42)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, COVER_W, COVER_H);

  cachedLeatherCanvas = canvas;
  return canvas;
}

/**
 * Draws the exact continuous ribbon "R" Rose X mark as a clean mask shape (fallback if image isn't decoded yet).
 */
function drawRoseXMaskPath(ctx: CanvasRenderingContext2D, size: number): void {
  const s = size / 100;
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14.5 * s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  // Vertical left stem up to top-left corner, sweeping right into rounded upper loop,
  // returning left into middle bar, then curving gracefully down and right into lower tail.
  ctx.moveTo(22 * s, 77 * s);
  ctx.lineTo(22 * s, 28 * s);
  ctx.quadraticCurveTo(22 * s, 24 * s, 26 * s, 24 * s);
  ctx.lineTo(62 * s, 24 * s);
  ctx.bezierCurveTo(80 * s, 24 * s, 80 * s, 48 * s, 62 * s, 48 * s);
  ctx.lineTo(42 * s, 48 * s);
  ctx.bezierCurveTo(38 * s, 48 * s, 40 * s, 74 * s, 60 * s, 74 * s);
  ctx.lineTo(75 * s, 74 * s);
  ctx.stroke();
  ctx.restore();
}

/**
 * Samples the Rose X logo (from attached image if loaded, otherwise exact vector ribbon R)
 * into a grayscale intensity grid [0..1] for halftone dot-matrix and blind-deboss rendering.
 */
function sampleRoseXGrid(gridSize: number): Float32Array {
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = gridSize;
  sampleCanvas.height = gridSize;
  const sctx = sampleCanvas.getContext('2d');
  const out = new Float32Array(gridSize * gridSize);
  if (!sctx) return out;

  sctx.fillStyle = '#000000';
  sctx.fillRect(0, 0, gridSize, gridSize);

  if (loadedLogoImage && loadedLogoImage.complete && loadedLogoImage.naturalWidth > 0) {
    // Crop tightly around the center monogram of the attached dark-background image
    const pad = Math.round(gridSize * 0.02);
    sctx.drawImage(loadedLogoImage, pad, pad, gridSize - pad * 2, gridSize - pad * 2);
  } else {
    drawRoseXMaskPath(sctx, gridSize);
  }

  const pixels = sctx.getImageData(0, 0, gridSize, gridSize).data;
  for (let i = 0; i < gridSize * gridSize; i++) {
    const r = pixels[i * 4];
    const g = pixels[i * 4 + 1];
    const b = pixels[i * 4 + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    // Background of attached logo is dark (~0.08–0.14); threshold cleanly to isolate the bright ribbon R
    const normalized = Math.max(0, Math.min(1, (lum - 0.24) / 0.62));
    out[i] = normalized;
  }
  return out;
}

function drawSpineGroove(ctx: CanvasRenderingContext2D, side: 'left' | 'right'): void {
  const x = side === 'left' ? 42 : COVER_W - 42;
  const grad = ctx.createLinearGradient(x - 14, 0, x + 14, 0);
  grad.addColorStop(0, 'rgba(7, 13, 35, 0)');
  grad.addColorStop(0.32, 'rgba(6, 11, 32, 0.65)');
  grad.addColorStop(0.5, 'rgba(4, 9, 26, 0.85)');
  grad.addColorStop(0.68, 'rgba(130, 165, 255, 0.22)');
  grad.addColorStop(1, 'rgba(130, 165, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(x - 14, 0, 28, COVER_H);

  // Outer spine edge shading
  const edgeGrad =
    side === 'left'
      ? ctx.createLinearGradient(0, 0, 32, 0)
      : ctx.createLinearGradient(COVER_W - 32, 0, COVER_W, 0);
  if (side === 'left') {
    edgeGrad.addColorStop(0, 'rgba(6, 11, 30, 0.68)');
    edgeGrad.addColorStop(0.45, 'rgba(145, 175, 255, 0.14)');
    edgeGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, 32, COVER_H);
  } else {
    edgeGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    edgeGrad.addColorStop(0.55, 'rgba(145, 175, 255, 0.14)');
    edgeGrad.addColorStop(1, 'rgba(6, 11, 30, 0.68)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(COVER_W - 32, 0, 32, COVER_H);
  }
}

function drawStitchedPerimeter(ctx: CanvasRenderingContext2D, spineSide: 'left' | 'right'): void {
  const left = spineSide === 'left' ? 58 : 26;
  const right = spineSide === 'left' ? COVER_W - 26 : COVER_W - 58;
  const top = 26;
  const bottom = COVER_H - 26;
  const r = 18;

  ctx.save();
  ctx.strokeStyle = 'rgba(198, 214, 255, 0.26)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(left + r, top);
  ctx.lineTo(right - r, top);
  ctx.quadraticCurveTo(right, top, right, top + r);
  ctx.lineTo(right, bottom - r);
  ctx.quadraticCurveTo(right, bottom, right - r, bottom);
  ctx.lineTo(left + r, bottom);
  ctx.quadraticCurveTo(left, bottom, left, bottom - r);
  ctx.lineTo(left, top + r);
  ctx.quadraticCurveTo(left, top, left + r, top);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function createSilverFoilGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#eef3ff');
  g.addColorStop(0.28, '#cfd9ef');
  g.addColorStop(0.54, '#ffffff');
  g.addColorStop(0.82, '#b9c6e2');
  g.addColorStop(1, '#dce4f7');
  return g;
}

export function generateFrontCoverDataUrl(holderName?: string): string {
  if (typeof document === 'undefined') return '';
  const cleanHolder = (holderName?.trim() || BRAND.defaultHolderName).toUpperCase().slice(0, 34);
  const cacheKey = `${cleanHolder}|${loadedLogoImage ? 'img' : 'vec'}`;
  const hit = frontCoverCache.get(cacheKey);
  if (hit) return hit;

  const canvas = document.createElement('canvas');
  canvas.width = COVER_W;
  canvas.height = COVER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 1. Leather base + left spine groove + stitched border
  ctx.drawImage(getLeatherBaseCanvas(), 0, 0);
  drawSpineGroove(ctx, 'left');
  drawStitchedPerimeter(ctx, 'left');

  const contentCenterX = (58 + (COVER_W - 26)) / 2;

  // 2. Top bar: ROSE X (left) and 2027 (right)
  ctx.save();
  ctx.shadowColor = 'rgba(5, 10, 28, 0.72)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = createSilverFoilGradient(ctx, 84, 70, COVER_W - 54, 110);
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(BRAND.name, 92, 74);

  ctx.textAlign = 'right';
  ctx.fillText(BRAND.editionYear, COVER_W - 64, 74);
  ctx.restore();

  // Subtle foil hairline rule
  ctx.save();
  ctx.fillStyle = 'rgba(216, 228, 255, 0.25)';
  ctx.fillRect(92, 120, COVER_W - 156, 1.5);
  ctx.restore();

  // 3. Bold Silver-Foil REWARD PASSPORT title
  ctx.save();
  ctx.shadowColor = 'rgba(4, 9, 28, 0.78)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = createSilverFoilGradient(ctx, 110, 154, COVER_W - 80, 250);
  ctx.font = '800 66px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(BRAND.title, contentCenterX, 162);

  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(215, 227, 255, 0.72)';
  ctx.fillText('OFFICIAL DIGITAL COLLECTOR EDITION', contentCenterX, 240);
  ctx.restore();

  // 4. Large Centered Halftone Dot-Matrix Metallic Silver Rose X Emblem
  const grid = 27;
  const samples = sampleRoseXGrid(grid);
  const emblemBox = 368;
  const startX = contentCenterX - emblemBox / 2;
  const startY = 315;
  const step = emblemBox / grid;

  const dotGrad = createSilverFoilGradient(
    ctx,
    startX,
    startY,
    startX + emblemBox,
    startY + emblemBox
  );

  // Subtle recessed circular medallion ring around halftone emblem
  ctx.save();
  ctx.strokeStyle = 'rgba(195, 214, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(contentCenterX, startY + emblemBox / 2, emblemBox * 0.56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  for (let row = 0; row < grid; row++) {
    for (let col = 0; col < grid; col++) {
      const intensity = samples[row * grid + col];
      if (intensity < 0.08) continue;
      const cx = startX + (col + 0.5) * step;
      const cy = startY + (row + 0.5) * step;
      const radius = (0.19 + intensity * 0.27) * step;

      // Debossed shadow under silver dot
      ctx.fillStyle = 'rgba(5, 11, 32, 0.65)';
      ctx.beginPath();
      ctx.arc(cx + 0.8, cy + 1.3, radius, 0, Math.PI * 2);
      ctx.fill();

      // Metallic silver dot
      ctx.fillStyle = dotGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. Bottom Tracked Silver-Foil Holder Name
  ctx.save();
  ctx.fillStyle = 'rgba(216, 228, 255, 0.24)';
  ctx.fillRect(156, 782, COVER_W - 284, 1.5);

  ctx.shadowColor = 'rgba(4, 9, 28, 0.78)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = createSilverFoilGradient(ctx, 100, 815, COVER_W - 80, 875);
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  // Manual letter-spacing draw for tracked foil look
  const tracked = cleanHolder.split('').join(' ');
  ctx.fillText(tracked, contentCenterX, 820, COVER_W - 140);

  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(198, 214, 255, 0.58)';
  ctx.fillText(`PASSPORT HOLDER · ${BRAND.name} VAULT`, contentCenterX, 868);
  ctx.restore();

  const url = canvas.toDataURL('image/png');
  frontCoverCache.set(cacheKey, url);
  return url;
}

export function generateBackCoverDataUrl(): string {
  if (typeof document === 'undefined') return '';
  if (backCoverCache) return backCoverCache;

  const canvas = document.createElement('canvas');
  canvas.width = COVER_W;
  canvas.height = COVER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 1. Matching pebble leather + mirrored right spine crease + stitched border
  ctx.drawImage(getLeatherBaseCanvas(), 0, 0);
  drawSpineGroove(ctx, 'right');
  drawStitchedPerimeter(ctx, 'right');

  const contentCenterX = (26 + (COVER_W - 58)) / 2;

  // 2. Centered dark blind-debossed Rose X emblem
  const grid = 25;
  const samples = sampleRoseXGrid(grid);
  const emblemBox = 240;
  const startX = contentCenterX - emblemBox / 2;
  const startY = COVER_H * 0.36;
  const step = emblemBox / grid;

  // Outer blind-debossed crest circle
  ctx.save();
  ctx.strokeStyle = 'rgba(7, 13, 36, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(contentCenterX, startY + emblemBox / 2, emblemBox * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(140, 172, 255, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(contentCenterX + 1, startY + emblemBox / 2 + 1.5, emblemBox * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  for (let row = 0; row < grid; row++) {
    for (let col = 0; col < grid; col++) {
      const intensity = samples[row * grid + col];
      if (intensity < 0.12) continue;
      const cx = startX + (col + 0.5) * step;
      const cy = startY + (row + 0.5) * step;
      const radius = (0.2 + intensity * 0.24) * step;

      // Subtle lower-right rim highlight of debossed leather pit
      ctx.fillStyle = 'rgba(128, 158, 240, 0.16)';
      ctx.beginPath();
      ctx.arc(cx + 1.2, cy + 1.4, radius, 0, Math.PI * 2);
      ctx.fill();

      // Deep dark blind-debossed cavity
      ctx.fillStyle = 'rgba(8, 14, 38, 0.78)';
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Subtle bottom blind-debossed colophon
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(155, 180, 245, 0.2)';
  ctx.fillText(`${BRAND.name} ${BRAND.title}`, contentCenterX + 0.8, 845);
  ctx.fillStyle = 'rgba(8, 14, 38, 0.74)';
  ctx.fillText(`${BRAND.name} ${BRAND.title}`, contentCenterX, 844);

  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(170, 195, 255, 0.28)';
  ctx.fillText(`EDITION ${BRAND.editionYear} · ENCRYPTED VAULT`, contentCenterX, 876);
  ctx.restore();

  const url = canvas.toDataURL('image/png');
  backCoverCache = url;
  return url;
}
