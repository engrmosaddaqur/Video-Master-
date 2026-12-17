import { ProjectData, TimelineClip } from '../types/studio';

export interface BeatAnalysisResult {
  bpm: number;
  beatsSec: number[];
  waveformBars: number[];
}

/**
 * Analyzes an AudioBuffer to detect rhythmic energy peaks (beats) and compute BPM + waveform.
 */
export function analyzeAudioBeats(
  buffer: AudioBuffer,
  maxBars = 64
): BeatAnalysisResult {
  const channel = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  const durationSec = buffer.duration;

  // Build visual waveform bars
  const step = Math.max(1, Math.floor(channel.length / maxBars));
  const waveformBars: number[] = [];
  for (let i = 0; i < maxBars; i++) {
    let peak = 0;
    const start = i * step;
    const end = Math.min(channel.length, start + step);
    for (let j = start; j < end; j += 8) {
      const abs = Math.abs(channel[j]);
      if (abs > peak) peak = abs;
    }
    waveformBars.push(Math.max(0.12, Math.min(1, Number(peak.toFixed(2)))));
  }

  // Compute short-window RMS energy every 50ms
  const windowSec = 0.05;
  const windowSamples = Math.max(128, Math.floor(sampleRate * windowSec));
  const energies: number[] = [];
  for (let offset = 0; offset + windowSamples < channel.length; offset += windowSamples) {
    let sumSq = 0;
    for (let k = 0; k < windowSamples; k += 4) {
      const s = channel[offset + k];
      sumSq += s * s;
    }
    energies.push(Math.sqrt(sumSq / (windowSamples / 4)));
  }

  // Adaptive local threshold peak picking (min spacing 0.35s = ~171 BPM max)
  const beatsSec: number[] = [];
  const minBeatGapWindows = Math.round(0.35 / windowSec);
  let lastBeatIdx = -minBeatGapWindows;

  for (let i = 2; i < energies.length - 2; i++) {
    if (i - lastBeatIdx < minBeatGapWindows) continue;
    const localStart = Math.max(0, i - 10);
    const localEnd = Math.min(energies.length, i + 10);
    let localAvg = 0;
    for (let j = localStart; j < localEnd; j++) localAvg += energies[j];
    localAvg /= localEnd - localStart;

    if (
      energies[i] > localAvg * 1.32 &&
      energies[i] > energies[i - 1] &&
      energies[i] >= energies[i + 1]
    ) {
      beatsSec.push(Number((i * windowSec).toFixed(2)));
      lastBeatIdx = i;
    }
  }

  // Estimate BPM from median inter-beat interval, fallback to 110 BPM if ambient
  let bpm = 110;
  if (beatsSec.length >= 4) {
    const intervals: number[] = [];
    for (let i = 1; i < beatsSec.length; i++) {
      const diff = beatsSec[i] - beatsSec[i - 1];
      if (diff >= 0.35 && diff <= 1.2) intervals.push(diff);
    }
    if (intervals.length > 0) {
      intervals.sort((a, b) => a - b);
      const median = intervals[Math.floor(intervals.length / 2)];
      bpm = Math.round(60 / median);
      while (bpm < 70) bpm *= 2;
      while (bpm > 165) bpm = Math.round(bpm / 2);
    }
  }

  // Ensure steady grid beats if track is pure ambient pad
  if (beatsSec.length < 4 && durationSec > 2) {
    const gridInterval = 60 / bpm;
    for (let t = 0; t < durationSec; t += gridInterval * 2) {
      beatsSec.push(Number(t.toFixed(2)));
    }
  }

  return { bpm, beatsSec, waveformBars };
}

/**
 * Aligns visual clips on the main video track to rhythmic beat intervals.
 */
export function snapVisualClipsToBeats(
  project: ProjectData,
  beatsSec: number[],
  beatsPerCut = 2
): ProjectData {
  if (beatsSec.length < 2) return project;

  const mainVisuals = project.clips
    .filter((c) => c.trackId === 'track_video_main' && (c.type === 'image' || c.type === 'video'))
    .sort((a, b) => a.startSec - b.startSec);

  if (mainVisuals.length === 0) return project;

  const otherClips = project.clips.filter(
    (c) => !(c.trackId === 'track_video_main' && (c.type === 'image' || c.type === 'video'))
  );

  // Build evenly spaced cut boundaries from detected beats
  const step = Math.max(1, beatsPerCut);
  const cutPoints: number[] = [0];
  for (let i = step; i < beatsSec.length; i += step) {
    const pt = beatsSec[i];
    if (pt - cutPoints[cutPoints.length - 1] >= 0.8) {
      cutPoints.push(pt);
    }
  }

  // Extend cut points if there are more clips than detected beats
  const avgBeatGap =
    cutPoints.length > 1
      ? (cutPoints[cutPoints.length - 1] - cutPoints[0]) / (cutPoints.length - 1)
      : 2.0;

  while (cutPoints.length <= mainVisuals.length) {
    cutPoints.push(Number((cutPoints[cutPoints.length - 1] + avgBeatGap).toFixed(2)));
  }

  const snappedClips: TimelineClip[] = mainVisuals.map((clip, idx) => {
    const start = cutPoints[idx];
    const next = cutPoints[idx + 1] ?? start + avgBeatGap;
    const dur = Math.max(0.8, Number((next - start).toFixed(2)));
    return {
      ...clip,
      startSec: Number(start.toFixed(2)),
      durationSec: dur,
      transitionDurationSec: Math.min(dur * 0.35, clip.transitionDurationSec || 0.4),
    };
  });

  const allClips = [...snappedClips, ...otherClips];
  const maxEnd = allClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);

  return {
    ...project,
    clips: allClips,
    durationSec: Number(maxEnd.toFixed(2)),
    updatedAt: Date.now(),
  };
}
