import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { ExportProfile, MediaItem, ProjectData } from '../types/studio';
import { getBuiltInAudioBuffer } from '../data/audioLibrary';
import { getAspectDimensions, renderProjectFrame, syncVideoFramesForExport } from './compositor';
import { computeDuckingIntervals } from './lut';
import { connectAudioWithEQ } from './timelineMath';
import { ExportProgress } from './exporter';

export function isWebCodecsSupported(): boolean {
  return typeof window !== 'undefined' && 'VideoEncoder' in window && 'VideoFrame' in window;
}

/**
 * Hardware-accelerated browser-native MP4 encoder using WebCodecs + mp4-muxer (100% offline capable).
 */
export async function exportProjectWebCodecs(
  project: ProjectData,
  mediaMap: Map<string, MediaItem>,
  profile: ExportProfile,
  onProgress: (p: ExportProgress) => void,
  signal?: AbortSignal
): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
  if (!isWebCodecsSupported()) {
    throw new Error('WebCodecs VideoEncoder is not available in this browser.');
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
  const dims = getAspectDimensions(profile.aspectRatio, targetH, project.customWidth, project.customHeight);

  onProgress({
    phase: 'preparing',
    percent: 4,
    message: `WebCodecs Hardware MP4: preloading media (${dims.width}×${dims.height})...`,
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
  const sampleRate = 48000;

  // Mix offline audio buffer + EQ + auto-ducking
  const trackMuteMap = new Map<string, boolean>();
  project.tracks.forEach((tr) => trackMuteMap.set(tr.id, tr.muted));
  const audioClips = project.clips.filter(
    (c) => c.type === 'audio' && !c.muted && !trackMuteMap.get(c.trackId)
  );
  const duckingWindows =
    project.autoConfig?.autoDuckMusic !== false ? computeDuckingIntervals(project.clips) : [];

  let mixedAudio: AudioBuffer | null = null;
  const audioEncoderSupported =
    'AudioEncoder' in window &&
    (await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate,
      bitrate: profile.audioBitrateKbps * 1000,
    })
      .then((s) => s.supported)
      .catch(() => false));

  if (audioClips.length > 0 && audioEncoderSupported) {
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
            audioBuffer = await offlineCtx.decodeAudioData(await resp.arrayBuffer());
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
    mixedAudio = await offlineCtx.startRendering();
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: dims.width,
      height: dims.height,
    },
    audio: mixedAudio
      ? {
          codec: 'aac',
          numberOfChannels: 2,
          sampleRate,
        }
      : undefined,
    fastStart: 'in-memory',
  });

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      throw err;
    },
  });

  videoEncoder.configure({
    codec: 'avc1.420028',
    width: dims.width,
    height: dims.height,
    bitrate: profile.videoBitrateMbps * 1_000_000,
    framerate: profile.fps,
  });

  let audioEncoder: AudioEncoder | null = null;
  if (mixedAudio && 'AudioEncoder' in window) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        throw err;
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate,
      bitrate: profile.audioBitrateKbps * 1000,
    });
  }

  const canvas = document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize canvas for WebCodecs.');

  const totalFrames = Math.max(1, Math.round(totalSec * profile.fps));
  const frameDurationUs = Math.round(1_000_000 / profile.fps);

  for (let i = 0; i < totalFrames; i++) {
    if (signal?.aborted) {
      videoEncoder.close();
      audioEncoder?.close();
      throw new DOMException('Export cancelled', 'AbortError');
    }

    const t = i / profile.fps;
    await syncVideoFramesForExport(project, mediaMap, t);
    renderProjectFrame(ctx, dims.width, dims.height, project, mediaMap, t, false);
    const frame = new VideoFrame(canvas, {
      timestamp: i * frameDurationUs,
      duration: frameDurationUs,
    });
    videoEncoder.encode(frame, { keyFrame: i % (profile.fps * 2) === 0 });
    frame.close();

    if (i % 5 === 0) {
      onProgress({
        phase: 'rendering',
        percent: Math.round(8 + (i / totalFrames) * 76),
        message: `WebCodecs Encoding frame ${i + 1} / ${totalFrames} (H.264)...`,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  if (mixedAudio && audioEncoder) {
    onProgress({
      phase: 'transcoding',
      percent: 88,
      message: 'Encoding AAC audio stream...',
    });
    const chunkSamples = 1024;
    const ch0 = mixedAudio.getChannelData(0);
    const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;

    for (let offset = 0; offset < mixedAudio.length; offset += chunkSamples) {
      const len = Math.min(chunkSamples, mixedAudio.length - offset);
      const planar = new Float32Array(len * 2);
      planar.set(ch0.subarray(offset, offset + len), 0);
      planar.set(ch1.subarray(offset, offset + len), len);

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: len,
        numberOfChannels: 2,
        timestamp: Math.round((offset / sampleRate) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
    }
    await audioEncoder.flush();
    audioEncoder.close();
  }

  await videoEncoder.flush();
  videoEncoder.close();
  muxer.finalize();

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  const safeBase =
    (profile.fileName || project.name || 'VIDEO_MASTER_export')
      .replace(/[^a-zA-Z0-9_\-\u0980-\u09FF ]+/g, '')
      .trim()
      .replace(/\s+/g, '_') || 'VIDEO_MASTER_export';

  onProgress({
    phase: 'done',
    percent: 100,
    message: 'Client Hardware MP4 export complete!',
  });

  return {
    blob,
    fileName: `${safeBase}.mp4`,
    mimeType: 'video/mp4',
  };
}
