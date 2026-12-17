import { ExportProfile, MediaItem, ProjectData } from '../types/studio';
import { getBuiltInAudioBuffer } from '../data/audioLibrary';
import { getAspectDimensions, getCachedVideo, renderProjectFrame, syncVideoElementsAtTime } from './compositor';
import { computeDuckingIntervals } from './lut';
import { connectAudioWithEQ } from './timelineMath';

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

  const duckingWindows =
    project.autoConfig?.autoDuckMusic !== false ? computeDuckingIntervals(project.clips) : [];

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
      if (clip.trackId === 'track_audio_music' && duckingWindows.length > 0) {
        for (const win of duckingWindows) {
          if (win.endSec > clip.startSec && win.startSec < clip.startSec + clip.durationSec) {
            const ds = audioCtx.currentTime + Math.max(clip.startSec, win.startSec);
            const de = audioCtx.currentTime + Math.min(clip.startSec + clip.durationSec, win.endSec);
            gain.gain.setValueAtTime(baseVol, Math.max(startAt, ds - 0.12));
            gain.gain.linearRampToValueAtTime(baseVol * 0.35, ds);
            gain.gain.setValueAtTime(baseVol * 0.35, Math.max(ds, de - 0.15));
            gain.gain.linearRampToValueAtTime(baseVol, de);
          }
        }
      }
      gain.gain.setValueAtTime(baseVol, Math.max(startAt, endAt - Math.min(clip.fadeOutSec || 0.3, clip.durationSec * 0.4)));
      gain.gain.linearRampToValueAtTime(0.001, endAt);

      connectAudioWithEQ(audioCtx, src, gain, clip);
      gain.connect(dest);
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

  const formatArg =
    profile.format === 'mov' ? 'mov' : profile.format === 'gif' ? 'gif' : 'mp4';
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
      mimeType:
        formatArg === 'gif'
          ? 'image/gif'
          : formatArg === 'mov'
            ? 'video/quicktime'
            : 'video/mp4',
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

function encodeAudioBufferToWav(buffer: AudioBuffer): Uint8Array<ArrayBuffer> {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const dataBytes = numSamples * numChannels * 2;
  const out = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(out);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  const ch0 = buffer.getChannelData(0);
  const ch1 = numChannels > 1 ? buffer.getChannelData(1) : ch0;
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s0 = Math.max(-1, Math.min(1, ch0[i]));
    view.setInt16(offset, s0 < 0 ? s0 * 0x8000 : s0 * 0x7fff, true);
    offset += 2;
    if (numChannels > 1) {
      const s1 = Math.max(-1, Math.min(1, ch1[i]));
      view.setInt16(offset, s1 < 0 ? s1 * 0x8000 : s1 * 0x7fff, true);
      offset += 2;
    }
  }

  return new Uint8Array(out);
}

/**
 * Faster-Than-Real-Time Offline Exporter for Photo Slideshows, Motion Graphics, and Mixed Audio.
 */
export async function exportProjectTurbo(
  project: ProjectData,
  mediaMap: Map<string, MediaItem>,
  profile: ExportProfile,
  onProgress: (p: ExportProgress) => void,
  signal?: AbortSignal
): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
  const hasLiveVideoClip = project.clips.some((c) => c.type === 'video' && c.mediaId);
  if (hasLiveVideoClip || profile.format === 'webm') {
    return exportProjectVideo(project, mediaMap, profile, onProgress, signal);
  }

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
    percent: 5,
    message: `Turbo Render: preloading assets & mixing offline audio...`,
  });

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

  const totalSec = Math.max(1, project.durationSec);
  const sampleRate = 44100;
  const trackMuteMap = new Map<string, boolean>();
  project.tracks.forEach((tr) => trackMuteMap.set(tr.id, tr.muted));

  const audioClips = project.clips.filter(
    (c) => c.type === 'audio' && !c.muted && !trackMuteMap.get(c.trackId)
  );

  const duckingWindows =
    project.autoConfig?.autoDuckMusic !== false ? computeDuckingIntervals(project.clips) : [];

  let wavBytes: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(0));
  if (audioClips.length > 0 && profile.format !== 'gif') {
    const offlineCtx = new OfflineAudioContext(2, Math.ceil(totalSec * sampleRate), sampleRate);
    for (const clip of audioClips) {
      let audioBuffer: AudioBuffer | null = null;
      if (clip.audioTrackId) {
        audioBuffer = await getBuiltInAudioBuffer(clip.audioTrackId, sampleRate);
      } else if (clip.mediaId) {
        const media = mediaMap.get(clip.mediaId);
        if (media) {
          try {
            const resp = await fetch(media.url);
            const arr = await resp.arrayBuffer();
            audioBuffer = await offlineCtx.decodeAudioData(arr);
          } catch {
            audioBuffer = null;
          }
        }
      }
      if (audioBuffer) {
        const src = offlineCtx.createBufferSource();
        src.buffer = audioBuffer;
        src.loop = clip.durationSec > audioBuffer.duration;
        const gain = offlineCtx.createGain();
        const baseVol = Math.max(0, Math.min(1.5, clip.volume));
        const startAt = Math.max(0, clip.startSec);
        const endAt = Math.min(totalSec, startAt + clip.durationSec);

        gain.gain.setValueAtTime(0.001, startAt);
        gain.gain.linearRampToValueAtTime(baseVol, startAt + Math.min(clip.fadeInSec || 0.2, clip.durationSec * 0.4));
        if (clip.trackId === 'track_audio_music' && duckingWindows.length > 0) {
          for (const win of duckingWindows) {
            if (win.endSec > startAt && win.startSec < endAt) {
              const ds = Math.max(startAt, win.startSec);
              const de = Math.min(endAt, win.endSec);
              gain.gain.setValueAtTime(baseVol, Math.max(startAt, ds - 0.12));
              gain.gain.linearRampToValueAtTime(baseVol * 0.35, ds);
              gain.gain.setValueAtTime(baseVol * 0.35, Math.max(ds, de - 0.15));
              gain.gain.linearRampToValueAtTime(baseVol, de);
            }
          }
        }
        gain.gain.setValueAtTime(baseVol, Math.max(startAt, endAt - Math.min(clip.fadeOutSec || 0.3, clip.durationSec * 0.4)));
        gain.gain.linearRampToValueAtTime(0.001, endAt);

        connectAudioWithEQ(offlineCtx, src, gain, clip);
        gain.connect(offlineCtx.destination);
        src.start(startAt, clip.trimStartSec % audioBuffer.duration, Math.max(0.1, endAt - startAt));
      }
    }
    const mixed = await offlineCtx.startRendering();
    wavBytes = encodeAudioBufferToWav(mixed);
  }

  const canvas = document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D rendering context.');

  const totalFrames = Math.max(1, Math.round(totalSec * profile.fps));
  const frameChunks: Uint8Array<ArrayBuffer>[] = [];

  for (let i = 0; i < totalFrames; i++) {
    if (signal?.aborted) {
      throw new DOMException('Export cancelled by user', 'AbortError');
    }
    const t = i / profile.fps;
    renderProjectFrame(ctx, dims.width, dims.height, project, mediaMap, t, false);
    const jpegBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
    );
    if (jpegBlob) {
      frameChunks.push(new Uint8Array(await jpegBlob.arrayBuffer()));
    }

    if (i % 4 === 0) {
      const pct = Math.round(10 + (i / totalFrames) * 70);
      onProgress({
        phase: 'rendering',
        percent: pct,
        message: `Turbo Render: frame ${i + 1} / ${totalFrames} (${profile.fps} FPS)...`,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress({
    phase: 'transcoding',
    percent: 85,
    message: `Encoding ${profile.format.toUpperCase()} via server FFmpeg...`,
  });

  const formatArg =
    profile.format === 'mov' ? 'mov' : profile.format === 'gif' ? 'gif' : 'mp4';
  const codecArg = profile.format === 'mp4-h265' ? 'h265' : 'h264';
  const crfMap: Record<ExportProfile['quality'], string> = {
    draft: '28',
    standard: '24',
    high: '21',
    master: '18',
  };

  const headerBytes = new TextEncoder().encode(
    JSON.stringify({
      fps: profile.fps,
      width: dims.width,
      height: dims.height,
      format: formatArg,
      codec: codecArg,
      crf: crfMap[profile.quality] || '21',
      audioBitrate: `${profile.audioBitrateKbps}k`,
      audioBytesLen: wavBytes.byteLength,
    })
  );
  const lenPrefix = new Uint8Array(4);
  new DataView(lenPrefix.buffer).setUint32(0, headerBytes.byteLength, true);

  const payloadParts: BlobPart[] = [
    lenPrefix.buffer as ArrayBuffer,
    headerBytes.buffer as ArrayBuffer,
    wavBytes.buffer as ArrayBuffer,
    ...frameChunks.map((f) => f.buffer as ArrayBuffer),
  ];
  const packedBlob = new Blob(payloadParts, { type: 'application/octet-stream' });

  const resp = await fetch('/api/export/turbo-render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: packedBlob,
    signal,
  });

  if (!resp.ok) {
    throw new Error(`Turbo render HTTP ${resp.status}`);
  }

  const outBlob = await resp.blob();
  const safeBase = (profile.fileName || project.name || 'VIDEO_MASTER_export')
    .replace(/[^a-zA-Z0-9_\-\u0980-\u09FF ]+/g, '')
    .trim()
    .replace(/\s+/g, '_') || 'VIDEO_MASTER_export';

  onProgress({ phase: 'done', percent: 100, message: 'Turbo video export complete!' });
  return {
    blob: outBlob,
    fileName: `${safeBase}.${formatArg}`,
    mimeType:
      formatArg === 'gif'
        ? 'image/gif'
        : formatArg === 'mov'
          ? 'video/quicktime'
          : 'video/mp4',
  };
}

export function estimateFileSizeMB(
  durationSec: number,
  videoMbps: number,
  audioKbps: number
): number {
  const totalBitsPerSec = videoMbps * 1_000_000 + audioKbps * 1000;
  return Number(((totalBitsPerSec * durationSec) / 8 / (1024 * 1024)).toFixed(1));
}
