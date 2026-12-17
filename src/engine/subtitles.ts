import { TimelineClip } from '../types/studio';

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.floor(n)).padStart(3, '0');
}

export function formatSRTTime(sec: number): string {
  const safe = Math.max(0, sec);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000) % 1000;
  return `${pad2(hours)}:${pad2(mins)}:${pad2(secs)},${pad3(ms)}`;
}

export function formatVTTTime(sec: number): string {
  const safe = Math.max(0, sec);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000) % 1000;
  return `${pad2(hours)}:${pad2(mins)}:${pad2(secs)}.${pad3(ms)}`;
}

export function extractSubtitleClips(clips: TimelineClip[]): TimelineClip[] {
  return clips
    .filter((c) => c.type === 'text' && c.textConfig?.text?.trim())
    .sort((a, b) => a.startSec - b.startSec);
}

export function generateSRT(clips: TimelineClip[]): string {
  const subs = extractSubtitleClips(clips);
  if (subs.length === 0) return '';
  return subs
    .map((clip, idx) => {
      const start = formatSRTTime(clip.startSec);
      const end = formatSRTTime(clip.startSec + Math.max(0.2, clip.durationSec));
      const text = clip.textConfig!.subtitle?.trim()
        ? `${clip.textConfig!.text.trim()}\n${clip.textConfig!.subtitle.trim()}`
        : clip.textConfig!.text.trim();
      return `${idx + 1}\n${start} --> ${end}\n${text}`;
    })
    .join('\n\n') + '\n';
}

export function generateVTT(clips: TimelineClip[]): string {
  const subs = extractSubtitleClips(clips);
  if (subs.length === 0) return 'WEBVTT\n\n';
  const body = subs
    .map((clip, idx) => {
      const start = formatVTTTime(clip.startSec);
      const end = formatVTTTime(clip.startSec + Math.max(0.2, clip.durationSec));
      const text = clip.textConfig!.subtitle?.trim()
        ? `${clip.textConfig!.text.trim()}\n${clip.textConfig!.subtitle.trim()}`
        : clip.textConfig!.text.trim();
      return `${idx + 1}\n${start} --> ${end}\n${text}`;
    })
    .join('\n\n');
  return `WEBVTT\n\n${body}\n`;
}
