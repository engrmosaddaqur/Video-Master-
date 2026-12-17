import {
  AudioEQPreset,
  KeyframeEasing,
  SpeedCurveMode,
  TimelineClip,
} from '../types/studio';

export function evaluateEasing(t: number, easing: KeyframeEasing = 'linear'): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'ease-in':
      return x * x * x;
    case 'ease-out':
      return 1 - Math.pow(1 - x, 3);
    case 'ease-in-out':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'linear':
    default:
      return x;
  }
}

export function interpolateKeyframes(
  clip: TimelineClip,
  localT: number
): { x: number; y: number; scale: number; rotation: number; opacity: number } {
  if (!clip.keyframes || clip.keyframes.length === 0) {
    return {
      x: clip.transform.x,
      y: clip.transform.y,
      scale: clip.transform.scale,
      rotation: clip.transform.rotation,
      opacity: clip.opacity,
    };
  }

  const sorted = [...clip.keyframes].sort((a, b) => a.timeOffsetSec - b.timeOffsetSec);
  if (sorted.length === 1 || localT <= sorted[0].timeOffsetSec) {
    const k = sorted[0];
    return { x: k.x, y: k.y, scale: k.scale, rotation: k.rotation, opacity: k.opacity };
  }
  const last = sorted[sorted.length - 1];
  if (localT >= last.timeOffsetSec) {
    return { x: last.x, y: last.y, scale: last.scale, rotation: last.rotation, opacity: last.opacity };
  }

  let prev = sorted[0];
  let next = last;
  for (let i = 0; i < sorted.length - 1; i++) {
    if (localT >= sorted[i].timeOffsetSec && localT <= sorted[i + 1].timeOffsetSec) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }

  const span = Math.max(0.001, next.timeOffsetSec - prev.timeOffsetSec);
  const linearAlpha = Math.min(1, Math.max(0, (localT - prev.timeOffsetSec) / span));
  const alpha = evaluateEasing(linearAlpha, next.easing || prev.easing || 'linear');

  return {
    x: prev.x + (next.x - prev.x) * alpha,
    y: prev.y + (next.y - prev.y) * alpha,
    scale: prev.scale + (next.scale - prev.scale) * alpha,
    rotation: prev.rotation + (next.rotation - prev.rotation) * alpha,
    opacity: prev.opacity + (next.opacity - prev.opacity) * alpha,
  };
}

/**
 * Evaluates normalized progress and instantaneous speed multiplier for a speed curve.
 */
export function evaluateSpeedCurve(
  durationSec: number,
  localT: number,
  baseSpeed: number,
  curve: SpeedCurveMode = 'constant'
): { progress: number; instantRate: number } {
  const safeDur = Math.max(0.01, durationSec);
  const u = Math.max(0, Math.min(1, localT / safeDur));

  switch (curve) {
    case 'ramp_in': {
      // Slow ease in -> accelerate fast toward end (integral normalized to 1)
      const progress = Math.pow(u, 1.85);
      const instantRate = baseSpeed * (0.45 + 1.55 * u);
      return { progress, instantRate };
    }
    case 'ramp_out': {
      // Fast burst in -> slow motion settle out
      const progress = 1 - Math.pow(1 - u, 1.85);
      const instantRate = baseSpeed * (2.0 - 1.55 * u);
      return { progress, instantRate };
    }
    case 'pulse': {
      const wave = 0.5 - 0.5 * Math.cos(u * Math.PI * 2);
      const progress = Math.max(0, Math.min(1, u + Math.sin(u * Math.PI * 2) * 0.08));
      const instantRate = baseSpeed * (0.65 + wave * 1.15);
      return { progress, instantRate };
    }
    case 'constant':
    default:
      return { progress: u, instantRate: baseSpeed };
  }
}

/**
 * Smart Auto-Reframe focal pan offset so wide landscape sources keep subject centered in vertical frames.
 */
export function computeAutoReframeOffset(
  drawW: number,
  drawH: number,
  boxW: number,
  boxH: number,
  focusXPercent = 50,
  focusYPercent = 45
): { offsetX: number; offsetY: number } {
  const fx = Math.max(0, Math.min(100, focusXPercent)) / 100;
  const fy = Math.max(0, Math.min(100, focusYPercent)) / 100;
  const overflowX = Math.max(0, drawW - boxW);
  const overflowY = Math.max(0, drawH - boxH);
  return {
    offsetX: (0.5 - fx) * overflowX,
    offsetY: (0.5 - fy) * overflowY,
  };
}

export function getEQPresetGains(
  preset: AudioEQPreset = 'flat'
): { low: number; mid: number; high: number } {
  switch (preset) {
    case 'voice_clarity':
      return { low: -5, mid: 6, high: 4 };
    case 'bass_boost':
      return { low: 8, mid: -1, high: 2 };
    case 'cinema_warm':
      return { low: 4, mid: 2, high: -2 };
    case 'flat':
    default:
      return { low: 0, mid: 0, high: 0 };
  }
}

/**
 * Connects a Web Audio 3-band parametric EQ chain (lowshelf 120Hz -> peaking 2.4kHz -> highshelf 8kHz).
 */
export function connectAudioWithEQ(
  audioCtx: BaseAudioContext,
  sourceNode: AudioNode,
  destNode: AudioNode,
  clip: Pick<TimelineClip, 'eqPreset' | 'eqGainLow' | 'eqGainMid' | 'eqGainHigh'>
) {
  const presetGains = getEQPresetGains(clip.eqPreset);
  const lowGain = clip.eqGainLow ?? presetGains.low;
  const midGain = clip.eqGainMid ?? presetGains.mid;
  const highGain = clip.eqGainHigh ?? presetGains.high;

  if (lowGain === 0 && midGain === 0 && highGain === 0) {
    sourceNode.connect(destNode);
    return;
  }

  const lowFilter = audioCtx.createBiquadFilter();
  lowFilter.type = 'lowshelf';
  lowFilter.frequency.value = 120;
  lowFilter.gain.value = Math.max(-12, Math.min(12, lowGain));

  const midFilter = audioCtx.createBiquadFilter();
  midFilter.type = 'peaking';
  midFilter.frequency.value = 2400;
  midFilter.Q.value = 1.1;
  midFilter.gain.value = Math.max(-12, Math.min(12, midGain));

  const highFilter = audioCtx.createBiquadFilter();
  highFilter.type = 'highshelf';
  highFilter.frequency.value = 8000;
  highFilter.gain.value = Math.max(-12, Math.min(12, highGain));

  sourceNode.connect(lowFilter);
  lowFilter.connect(midFilter);
  midFilter.connect(highFilter);
  highFilter.connect(destNode);
}
