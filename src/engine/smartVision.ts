import { VisualEffectConfig } from '../types/studio';

export interface DetectedSubjectFocus {
  focusX: number; // 0..100
  focusY: number; // 0..100
  confidence: number; // 0..1
  method: 'saliency-skin' | 'center-fallback';
}

export interface BorderColorRGB {
  r: number; // 0..1
  g: number; // 0..1
  b: number; // 0..1
}

let samplerCanvas: HTMLCanvasElement | null = null;

function getSamplerCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  if (!samplerCanvas) {
    samplerCanvas = document.createElement('canvas');
  }
  if (samplerCanvas.width !== size || samplerCanvas.height !== size) {
    samplerCanvas.width = size;
    samplerCanvas.height = size;
  }
  const ctx = samplerCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  return { canvas: samplerCanvas, ctx };
}

/**
 * Computes average normalized RGB color along the outer border/corners of a frame
 * for dynamic WebGL2 background cutout without hardcoded color assumptions.
 */
export function sampleBorderBackgroundColorFromPixels(
  data: Uint8ClampedArray | number[],
  w: number,
  h: number
): BorderColorRGB {
  if (w <= 0 || h <= 0 || data.length < 4) {
    return { r: 0.12, g: 0.14, b: 0.18 };
  }
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  const sampleAt = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    if (idx + 2 >= data.length) return;
    sumR += data[idx];
    sumG += data[idx + 1];
    sumB += data[idx + 2];
    count += 1;
  };

  for (let x = 0; x < w; x++) {
    sampleAt(x, 0);
    if (h > 1) sampleAt(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    sampleAt(0, y);
    if (w > 1) sampleAt(w - 1, y);
  }

  if (count === 0) return { r: 0.12, g: 0.14, b: 0.18 };
  return {
    r: Math.max(0, Math.min(1, sumR / count / 255)),
    g: Math.max(0, Math.min(1, sumG / count / 255)),
    b: Math.max(0, Math.min(1, sumB / count / 255)),
  };
}

export function sampleBorderBackgroundColor(source: CanvasImageSource): BorderColorRGB {
  const s = getSamplerCanvas(16);
  if (!s) return { r: 0.12, g: 0.14, b: 0.18 };
  try {
    s.ctx.clearRect(0, 0, 16, 16);
    s.ctx.drawImage(source, 0, 0, 16, 16);
    const img = s.ctx.getImageData(0, 0, 16, 16);
    return sampleBorderBackgroundColorFromPixels(img.data, 16, 16);
  } catch {
    return { r: 0.12, g: 0.14, b: 0.18 };
  }
}

/**
 * Pure offline pixel-buffer saliency & skin-tone centroid detector for free on-device Smart Auto-Reframe.
 * Works identically in Node unit tests and browser/Android/Electron canvases.
 */
export function detectSubjectFocusFromPixels(
  data: Uint8ClampedArray | number[],
  w: number,
  h: number
): DetectedSubjectFocus {
  if (w < 4 || h < 4 || data.length < w * h * 4) {
    return { focusX: 50, focusY: 45, confidence: 0, method: 'center-fallback' };
  }

  const lumaAt = (x: number, y: number): number => {
    const idx = (y * w + x) * 4;
    return 0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2];
  };

  let weightedX = 0;
  let weightedY = 0;
  let totalWeight = 0;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      // Sobel-like gradient energy
      const gx = Math.abs(lumaAt(x + 1, y) - lumaAt(x - 1, y));
      const gy = Math.abs(lumaAt(x, y + 1) - lumaAt(x, y - 1));
      const edgeEnergy = Math.min(1, (gx + gy) / 140);

      // Simple YCbCr skin-tone prior for portraits / speakers
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const isSkin = cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173 && r > 60 && g > 35;
      const skinBoost = isSkin ? 0.95 : 0;

      // Subtle center-upper composition bias
      const nx = x / (w - 1) - 0.5;
      const ny = y / (h - 1) - 0.42;
      const centerWeight = Math.max(0.25, 1 - Math.sqrt(nx * nx + ny * ny) * 1.15);

      const weight = (edgeEnergy * 0.7 + skinBoost) * centerWeight;
      if (weight > 0.08) {
        weightedX += (x / (w - 1)) * 100 * weight;
        weightedY += (y / (h - 1)) * 100 * weight;
        totalWeight += weight;
      }
    }
  }

  if (totalWeight < 1.2) {
    return { focusX: 50, focusY: 45, confidence: 0.1, method: 'center-fallback' };
  }

  const focusX = Math.max(10, Math.min(90, Math.round(weightedX / totalWeight)));
  const focusY = Math.max(10, Math.min(90, Math.round(weightedY / totalWeight)));
  const confidence = Math.max(0.2, Math.min(1, Number((totalWeight / (w * h * 0.18)).toFixed(2))));

  return { focusX, focusY, confidence, method: 'saliency-skin' };
}

export function detectSubjectFocusFromSource(source: CanvasImageSource): DetectedSubjectFocus {
  const s = getSamplerCanvas(48);
  if (!s) return { focusX: 50, focusY: 45, confidence: 0, method: 'center-fallback' };
  try {
    s.ctx.clearRect(0, 0, 48, 48);
    s.ctx.drawImage(source, 0, 0, 48, 48);
    const img = s.ctx.getImageData(0, 0, 48, 48);
    return detectSubjectFocusFromPixels(img.data, 48, 48);
  } catch {
    return { focusX: 50, focusY: 45, confidence: 0, method: 'center-fallback' };
  }
}

export function applyAutoFocusToEffects(
  effects: VisualEffectConfig,
  focus: DetectedSubjectFocus
): VisualEffectConfig {
  return {
    ...effects,
    subjectFocusX: focus.focusX,
    subjectFocusY: focus.focusY,
  };
}
