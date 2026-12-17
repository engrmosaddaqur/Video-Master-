import { TimelineClip, VisualEffectConfig } from '../types/studio';

export interface ParsedCubeLUT {
  title: string;
  size: number;
  data: number[]; // flattened RGB floats (size^3 * 3)
}

export function parseCubeLUT(content: string): ParsedCubeLUT {
  const lines = content.split(/\r?\n/);
  let title = 'Custom LUT';
  let size = 0;
  const data: number[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('TITLE')) {
      const match = line.match(/^TITLE\s+"?([^"]+)"?/i);
      if (match?.[1]) title = match[1].trim();
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      const parts = line.split(/\s+/);
      const parsedSize = Number(parts[1]);
      if (Number.isFinite(parsedSize) && parsedSize >= 2 && parsedSize <= 65) {
        size = parsedSize;
      }
      continue;
    }
    if (line.startsWith('DOMAIN_MIN') || line.startsWith('DOMAIN_MAX') || line.startsWith('LUT_1D_SIZE')) {
      continue;
    }

    const cols = line.split(/\s+/);
    if (cols.length >= 3) {
      const r = Number(cols[0]);
      const g = Number(cols[1]);
      const b = Number(cols[2]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        data.push(
          Math.max(0, Math.min(1, r)),
          Math.max(0, Math.min(1, g)),
          Math.max(0, Math.min(1, b))
        );
      }
    }
  }

  if (size < 2) {
    const inferred = Math.round(Math.cbrt(data.length / 3));
    if (inferred >= 2 && inferred * inferred * inferred * 3 === data.length) {
      size = inferred;
    }
  }

  if (size < 2 || data.length < size * size * size * 3) {
    throw new Error('Invalid .cube 3D LUT file: missing LUT_3D_SIZE or RGB table.');
  }

  return {
    title,
    size,
    data: data.slice(0, size * size * size * 3),
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) || 0;
    const g = parseInt(clean[1] + clean[1], 16) || 255;
    const b = parseInt(clean[2] + clean[2], 16) || 0;
    return [r, g, b];
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 200,
    Number.isFinite(b) ? b : 80,
  ];
}

export function applyChromaAndLutToImageData(
  imgData: ImageData,
  effects: VisualEffectConfig
): ImageData {
  const pixels = imgData.data;
  const w = imgData.width;
  const h = imgData.height;
  const useChroma = Boolean(effects.chromaKeyEnabled);
  const useBgRemove = Boolean(effects.aiBackgroundRemove);
  const useLut = Boolean(effects.lutData && effects.lutSize && effects.lutData.length >= effects.lutSize ** 3 * 3);

  if (!useChroma && !useBgRemove && !useLut) return imgData;

  const [kr, kg, kb] = hexToRgb(effects.chromaKeyColor || '#00B140');
  const tol = Math.max(8, Math.min(180, Number(effects.chromaKeyTolerance ?? 58)));
  const softEdge = Math.max(12, tol * 0.35);

  // Sample border background color for AI Subject Cutout fallback
  let bgR = pixels[0] ?? 0;
  let bgG = pixels[1] ?? 0;
  let bgB = pixels[2] ?? 0;
  if (useBgRemove && w > 4 && h > 4) {
    const corners = [
      0,
      (w - 1) * 4,
      ((h - 1) * w) * 4,
      ((h - 1) * w + (w - 1)) * 4,
    ];
    bgR = Math.round(corners.reduce((acc, idx) => acc + pixels[idx], 0) / 4);
    bgG = Math.round(corners.reduce((acc, idx) => acc + pixels[idx + 1], 0) / 4);
    bgB = Math.round(corners.reduce((acc, idx) => acc + pixels[idx + 2], 0) / 4);
  }

  const lut = effects.lutData || [];
  const lutSize = effects.lutSize || 0;
  const lutMax = lutSize - 1;
  const lutBlend = Math.max(0, Math.min(1, (effects.lutIntensity ?? 100) / 100));

  for (let i = 0; i < pixels.length; i += 4) {
    let r = pixels[i];
    let g = pixels[i + 1];
    let b = pixels[i + 2];

    if (useChroma) {
      const dr = r - kr;
      const dg = g - kg;
      const db = b - kb;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist < tol) {
        pixels[i + 3] = 0;
        continue;
      } else if (dist < tol + softEdge) {
        const factor = (dist - tol) / softEdge;
        pixels[i + 3] = Math.round(pixels[i + 3] * factor);
      }
    }

    if (useBgRemove) {
      const pxIdx = i / 4;
      const nx = (pxIdx % w) / Math.max(1, w) - 0.5;
      const ny = Math.floor(pxIdx / w) / Math.max(1, h) - 0.45;
      const centerDist = Math.sqrt(nx * nx * 1.4 + ny * ny);
      const colorDist = Math.sqrt((r - bgR) ** 2 + (g - bgG) ** 2 + (b - bgB) ** 2);
      if (centerDist > 0.34 && colorDist < 58) {
        const fade = Math.max(0, (colorDist - 26) / 32) * Math.max(0, (0.48 - centerDist) / 0.14);
        pixels[i + 3] = Math.round(pixels[i + 3] * Math.min(1, fade));
        if (pixels[i + 3] === 0) continue;
      }
    }

    if (useLut && lutSize >= 2 && lutBlend > 0) {
      const ir = Math.min(lutMax, Math.max(0, Math.round((r / 255) * lutMax)));
      const ig = Math.min(lutMax, Math.max(0, Math.round((g / 255) * lutMax)));
      const ib = Math.min(lutMax, Math.max(0, Math.round((b / 255) * lutMax)));
      const idx = (ib * lutSize * lutSize + ig * lutSize + ir) * 3;
      const lr = lut[idx] * 255;
      const lg = lut[idx + 1] * 255;
      const lb = lut[idx + 2] * 255;
      r = Math.round(r + (lr - r) * lutBlend);
      g = Math.round(g + (lg - g) * lutBlend);
      b = Math.round(b + (lb - b) * lutBlend);
      pixels[i] = r;
      pixels[i + 1] = g;
      pixels[i + 2] = b;
    }
  }

  return imgData;
}

export interface DuckingWindow {
  startSec: number;
  endSec: number;
}

export function computeDuckingIntervals(clips: TimelineClip[]): DuckingWindow[] {
  const voiceClips = clips
    .filter(
      (c) =>
        c.type === 'audio' &&
        !c.muted &&
        c.trackId === 'track_audio_sfx' &&
        c.durationSec > 0.1
    )
    .sort((a, b) => a.startSec - b.startSec);

  const merged: DuckingWindow[] = [];
  for (const vc of voiceClips) {
    const startSec = Math.max(0, vc.startSec - 0.15);
    const endSec = vc.startSec + vc.durationSec + 0.25;
    const prev = merged[merged.length - 1];
    if (prev && startSec <= prev.endSec) {
      prev.endSec = Math.max(prev.endSec, endSec);
    } else {
      merged.push({ startSec, endSec });
    }
  }
  return merged;
}
