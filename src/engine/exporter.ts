import { ExportProfile, MediaItem, ProjectData } from '../types/studio';
import { getBuiltInAudioBuffer } from '../data/audioLibrary';
import { getAspectDimensions, getCachedVideo, renderProjectFrame, syncVideoElementsAtTime } from './compositor';

export interface ExportProgress {
  phase: 'preparing' | 'rendering' | 'transcoding' | 'done';
  percent: number;
  message: string;
}

export async function exportProjectVideo(
  project: ProjectData,
  mediaMap: Map<string, MediaItem>,
  profile: ExportProfile,
  onProgress: (p: ExportProgress) => void,
  signal?: AbortSignal
): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
  if (signal?.aborted) {
    throw new DOMException('Export cancelled', 'AbortError');
  }

  const resHeightMap: Record<ExportProfile['resolution'], number> = {
    '480p': 480,
    '720p': 720,
    '1080p': 1080,
    '1440p': 1440,
    '2160p': 2160,
  };

  const targetH = resHeightMap[profile.resolution] || 720;
  const dims = getAspectDimensions(
    profile.aspectRatio,
    targetH,
    project.customWidth,
    project.customHeight
  );

  onProgress({
    phase: 'preparing',
    percent: 4,
    message: `Preparing ${dims.width}×${dims.height} canvas and mixing audio tracks...`,
  });

  // Preload all images in project so zero black frames occur during capture
  const imagePreloads = project.clips
    .filter((c) => c.type === 'image' && c.mediaId)
    .map((c) => {
      const m = mediaMap.get(c.mediaId!);
      if (!m) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve();
        img.onerror = () => resolve();
        img.src = m.url;
      });
    });
  await Promise.all(imagePreloads);

  // Offscreen Canvas
  const canvas = document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D rendering context.');
  }

  // AudioContext + MediaStreamDestination for real synchronized audio mixing
  const audioCtx = new AudioContext();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }
  const dest = audioCtx.createMediaStreamDestination();
  const activeAudioNodes: AudioBufferSourceNode[] = [];

  const trackMuteMap = new Map<string, boolean>();
  project.tracks.forEach((tr) => trackMuteMap.set(tr.id, tr.muted));

  // Decode & schedule all audio clips
  const audioClips = project.clips.filter(
    (c) => c.type === 'audio' && !c.muted && !trackMuteMap.get(c.trackId)
  );

  for (const clip of audioClips) {
    let audioBuffer: AudioBuffer | null = null;
    if (clip.audioTrackId) {
      audioBuffer = await getBuiltInAudioBuffer(clip.audioTrackId, audioCtx.sampleRate);
    } else if (clip.mediaId) {
      const media = mediaMap.get(clip.mediaId);
      if (media) {
        try {
          const resp = await fetch(media.url);
          const arr = await resp.arrayBuffer();
          audioBuffer = await audioCtx.decodeAudioData(arr);
        } catch {
          audioBuffer = null;
        }
      }
    }

    if (audioBuffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = audioBuffer;
      src.loop = clip.durationSec > audioBuffer.duration;
      const gain = audioCtx.createGain();
      const baseVol = Math.max(0, Math.min(1.5, clip.volume));
      const startAt = audioCtx.currentTime + clip.startSec;
      const endAt = startAt + clip.durationSec;

      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.linearRampToValueAtTime(baseVol, startAt + Math.min(clip.fadeInSec || 0.2, clip.durationSec * 0.4));
      gain.gain.setValueAtTime(baseVol, Math.max(startAt, endAt - Math.min(clip.fadeOutSec || 0.3, clip.durationSec * 0.4)));
      gain.gain.linearRampToValueAtTime(0.001, endAt);

      src.connect(gain).connect(dest);
      src.start(startAt, clip.trimStartSec % audioBuffer.duration, clip.durationSec);
      activeAudioNodes.push(src);
    }
  }

  // Combine Canvas Video Stream + Audio Stream
  const canvasStream = canvas.captureStream(profile.fps);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType: preferredMime,
    videoBitsPerSecond: profile.videoBitrateMbps * 1_000_000,
    audioBitsPerSecond: profile.audioBitrateKbps * 1000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: preferredMime }));
    };
    recorder.onerror = (ev) => {
      reject(new Error(`Recorder error: ${(ev as unknown as { error?: Error }).error?.message || 'Unknown'}`));
    };
  });

  // Reset video clip elements to t=0 before starting capture
  project.clips
    .filter((c) => c.type === 'video' && c.mediaId)
    .forEach((c) => {
      const m = mediaMap.get(c.mediaId!);
      if (m) {
        const vid = getCachedVideo(m.url);
        if (vid) {
          try {
            vid.pause();
            vid.currentTime = c.trimStartSec;
          } catch {
            // ignore
          }
        }
      }
    });

  recorder.start(250);
  const totalSec = Math.max(1, project.durationSec);
  const startPerf = performance.now();

  try {
    await new Promise<void>((resolve, reject) => {
      let rafId = 0;

      const onAbort = () => {
        cancelAnimationFrame(rafId);
        reject(new DOMException('Export cancelled by user', 'AbortError'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      const step = () => {
        if (signal?.aborted) {
          onAbort();
          return;
        }
        const elapsedSec = (performance.now() - startPerf) / 1000;
        const clamped = Math.min(totalSec, elapsedSec);

        syncVideoElementsAtTime(project, mediaMap, clamped, true);
        renderProjectFrame(ctx, dims.width, dims.height, project, mediaMap, clamped);

        const pct = Math.min(
          profile.format === 'webm' ? 98 : 78,
          Math.round(8 + (clamped / totalSec) * (profile.format === 'webm' ? 88 : 70))
        );
        onProgress({
          phase: 'rendering',
          percent: pct,
          message: `Rendering frames (${clamped.toFixed(1)}s / ${totalSec.toFixed(1)}s at ${profile.fps} FPS)...`,
        });

        if (elapsedSec >= totalSec) {
          signal?.removeEventListener('abort', onAbort);
          resolve();
        } else {
          rafId = requestAnimationFrame(step);
        }
      };

      rafId = requestAnimationFrame(step);
    });
  } finally {
    activeAudioNodes.forEach((node) => {
      try {
        node.stop();
      } catch {
        // already stopped
      }
    });
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    await audioCtx.close().catch(() => {});
  }

  const rawWebmBlob = await stopPromise;
  if (signal?.aborted) {
    throw new DOMException('Export cancelled', 'AbortError');
  }

  const safeBase = (profile.fileName || project.name || 'VIDEO_MASTER_export')
    .replace(/[^a-zA-Z0-9_\-\u0980-\u09FF ]+/g, '')
    .trim()
    .replace(/\s+/g, '_') || 'VIDEO_MASTER_export';

  // If WebM requested directly, return immediately
  if (profile.format === 'webm') {
    onProgress({ phase: 'done', percent: 100, message: 'Video export ready!' });
    return {
      blob: rawWebmBlob,
      fileName: `${safeBase}.webm`,
      mimeType: 'video/webm',
    };
  }

  // Otherwise transcode to true MP4 (H.264 / H.265) or MOV via server FFmpeg
  onProgress({
    phase: 'transcoding',
    percent: 84,
    message: `Encoding ${profile.format.toUpperCase()} (${dims.width}×${dims.height}) via FFmpeg...`,
  });

  const formatArg = profile.format === 'mov' ? 'mov' : 'mp4';
  const codecArg = profile.format === 'mp4-h265' ? 'h265' : 'h264';
  const crfMap: Record<ExportProfile['quality'], string> = {
    draft: '28',
    standard: '24',
    high: '21',
    master: '18',
  };

  try {
    const query = new URLSearchParams({
      format: formatArg,
      codec: codecArg,
      fps: String(profile.fps),
      width: String(dims.width),
      height: String(dims.height),
      audioBitrate: `${profile.audioBitrateKbps}k`,
      crf: crfMap[profile.quality] || '21',
    });

    const resp = await fetch(`/api/export/transcode?${query.toString()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'video/webm' },
      body: rawWebmBlob,
      signal,
    });

    if (!resp.ok) {
      throw new Error(`Transcode HTTP ${resp.status}`);
    }

    const transcodedBlob = await resp.blob();
    onProgress({ phase: 'done', percent: 100, message: 'Final video rendered & encoded!' });

    return {
      blob: transcodedBlob,
      fileName: `${safeBase}.${formatArg}`,
      mimeType: formatArg === 'mov' ? 'video/quicktime' : 'video/mp4',
    };
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    // Graceful fallback to real WebM if server FFmpeg transcoding is unavailable
    onProgress({
      phase: 'done',
      percent: 100,
      message: 'Exported as high-quality WebM video file.',
    });
    return {
      blob: rawWebmBlob,
      fileName: `${safeBase}.webm`,
      mimeType: 'video/webm',
    };
  }
}

export function estimateFileSizeMB(
  durationSec: number,
  videoMbps: number,
  audioKbps: number
): number {
  const totalBitsPerSec = videoMbps * 1_000_000 + audioKbps * 1000;
  return Number(((totalBitsPerSec * durationSec) / 8 / (1024 * 1024)).toFixed(1));
}
