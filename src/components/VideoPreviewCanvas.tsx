import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AspectRatio, MediaItem, ProjectData } from '../types/studio';
import {
  getAspectDimensions,
  renderProjectFrame,
  syncVideoElementsAtTime,
} from '../engine/compositor';
import { getBuiltInAudioBuffer } from '../data/audioLibrary';
import { connectAudioWithEQ } from '../engine/timelineMath';

interface VideoPreviewCanvasProps {
  project: ProjectData;
  mediaMap: Map<string, MediaItem>;
  currentTime: number;
  isPlaying: boolean;
  onTimeChange: (t: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onAspectChange?: (aspect: AspectRatio) => void;
  compact?: boolean;
}

export function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export const VideoPreviewCanvas: React.FC<VideoPreviewCanvasProps> = ({
  project,
  mediaMap,
  currentTime,
  isPlaying,
  onTimeChange,
  onPlayingChange,
  onAspectChange,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [loop, setLoop] = useState(true);
  const [muted, setMuted] = useState(false);
  const [previewQuality, setPreviewQuality] = useState<'auto' | '720p' | '480p'>('720p');

  // Web Audio playback manager + live VU AnalyserNode for preview sync
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioNodesRef = useRef<AudioBufferSourceNode[]>([]);
  const [vuLevel, setVuLevel] = useState(0);
  const timeRef = useRef(currentTime);
  timeRef.current = currentTime;

  const stopPreviewAudio = () => {
    audioNodesRef.current.forEach((n) => {
      try {
        n.stop();
      } catch {
        // ignore
      }
    });
    audioNodesRef.current = [];
  };

  const startPreviewAudioFrom = async (startOffsetSec: number) => {
    stopPreviewAudio();
    if (muted) return;

    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContext();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    if (!analyserRef.current) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      analyser.connect(ctx.destination);
      analyserRef.current = analyser;
    }
    const analyserDest = analyserRef.current;

    const trackMuteMap = new Map<string, boolean>();
    project.tracks.forEach((tr) => trackMuteMap.set(tr.id, tr.muted));

    const audioClips = project.clips.filter(
      (c) =>
        c.type === 'audio' &&
        !c.muted &&
        !trackMuteMap.get(c.trackId) &&
        c.startSec + c.durationSec > startOffsetSec
    );

    for (const clip of audioClips) {
      let buffer: AudioBuffer | null = null;
      if (clip.audioTrackId) {
        buffer = await getBuiltInAudioBuffer(clip.audioTrackId, ctx.sampleRate);
      } else if (clip.mediaId) {
        const media = mediaMap.get(clip.mediaId);
        if (media) {
          try {
            const resp = await fetch(media.url);
            const arr = await resp.arrayBuffer();
            buffer = await ctx.decodeAudioData(arr);
          } catch {
            buffer = null;
          }
        }
      }

      if (!buffer || !isPlaying) continue;

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = clip.durationSec > buffer.duration;
      const gain = ctx.createGain();
      const baseVol = Math.max(0, Math.min(1.5, clip.volume));
      gain.gain.setValueAtTime(baseVol, ctx.currentTime);

      if (
        clip.trackId === 'track_audio_music' &&
        project.autoConfig?.autoDuckMusic !== false
      ) {
        const voiceClips = project.clips.filter(
          (vc) => vc.type === 'audio' && !vc.muted && vc.trackId === 'track_audio_sfx'
        );
        for (const vc of voiceClips) {
          const vs = Math.max(startOffsetSec, vc.startSec);
          const ve = vc.startSec + vc.durationSec;
          if (ve > startOffsetSec) {
            const tStart = ctx.currentTime + Math.max(0, vs - startOffsetSec);
            const tEnd = ctx.currentTime + Math.max(0, ve - startOffsetSec);
            gain.gain.setValueAtTime(baseVol, Math.max(ctx.currentTime, tStart - 0.1));
            gain.gain.linearRampToValueAtTime(baseVol * 0.35, tStart);
            gain.gain.setValueAtTime(baseVol * 0.35, tEnd);
            gain.gain.linearRampToValueAtTime(baseVol, tEnd + 0.15);
          }
        }
      }

      connectAudioWithEQ(ctx, src, gain, clip);
      gain.connect(analyserDest);

      const delay = Math.max(0, clip.startSec - startOffsetSec);
      const offsetInClip = Math.max(0, startOffsetSec - clip.startSec);
      const remainingDur = Math.max(0.05, clip.durationSec - offsetInClip);
      const bufferOffset = (clip.trimStartSec + offsetInClip) % buffer.duration;

      src.start(ctx.currentTime + delay, bufferOffset, remainingDur);
      audioNodesRef.current.push(src);
    }
  };

  useEffect(() => {
    if (isPlaying) {
      startPreviewAudioFrom(timeRef.current);
    } else {
      stopPreviewAudio();
    }
    return () => {
      stopPreviewAudio();
    };
  }, [isPlaying, muted, project.id, project.clips.length]);

  // Animation loop for playback & continuous canvas redraw
  useEffect(() => {
    let rafId = 0;
    let lastPerf = performance.now();

    const baseH = previewQuality === '480p' ? 480 : 720;
    const dims = getAspectDimensions(
      project.aspectRatio,
      baseH,
      project.customWidth,
      project.customHeight
    );

    const draw = (now: number) => {
      const dt = (now - lastPerf) / 1000;
      lastPerf = now;

      let t = timeRef.current;
      if (isPlaying) {
        t += dt;
        if (t >= project.durationSec) {
          if (loop) {
            t = 0;
            startPreviewAudioFrom(0);
          } else {
            t = project.durationSec;
            onPlayingChange(false);
          }
        }
        timeRef.current = t;
        onTimeChange(t);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        if (canvas.width !== dims.width || canvas.height !== dims.height) {
          canvas.width = dims.width;
          canvas.height = dims.height;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          syncVideoElementsAtTime(project, mediaMap, t, isPlaying);
          renderProjectFrame(
            ctx,
            dims.width,
            dims.height,
            project,
            mediaMap,
            t,
            previewQuality === '480p'
          );
        }
      }

      if (isPlaying && !muted && analyserRef.current) {
        const buf = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = Math.abs(buf[i] - 128) / 128;
          if (v > peak) peak = v;
        }
        setVuLevel(Math.min(1, peak * 1.8));
      } else if (!isPlaying || muted) {
        setVuLevel((prev) => (prev > 0.01 ? 0 : prev));
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [project, mediaMap, isPlaying, loop, previewQuality, muted]);

  const dims = getAspectDimensions(
    project.aspectRatio,
    720,
    project.customWidth,
    project.customHeight
  );

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      containerRef.current.requestFullscreen?.().catch(() => {});
    }
  };

  return (
    <div
      ref={containerRef}
      className="flex flex-col bg-[#0E1117] border border-[#222734] rounded-xl overflow-hidden select-none"
    >
      {/* Top Preview Bar */}
      <div className="flex items-center justify-between gap-3 px-3.5 py-2 bg-[#13161D] border-b border-[#222734]">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="font-medium text-slate-200 truncate max-w-[180px]">{project.name}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">
            {dims.width}×{dims.height}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {onAspectChange && (
            <select
              aria-label="Aspect Ratio"
              value={project.aspectRatio}
              onChange={(e) => onAspectChange(e.target.value as AspectRatio)}
              className="bg-[#1A1E28] border border-[#2A3040] text-slate-200 text-xs rounded-md px-2 py-1 focus:outline-none focus:border-emerald-500"
            >
              <option value="16:9">16:9 Landscape</option>
              <option value="9:16">9:16 Reels / Shorts</option>
              <option value="1:1">1:1 Square</option>
              <option value="4:5">4:5 Portrait</option>
              <option value="4:3">4:3 Standard</option>
            </select>
          )}

          <select
            aria-label="Preview Quality"
            value={previewQuality}
            onChange={(e) => setPreviewQuality(e.target.value as 'auto' | '720p' | '480p')}
            className="hidden sm:block bg-[#1A1E28] border border-[#2A3040] text-slate-300 text-xs rounded-md px-2 py-1 focus:outline-none focus:border-emerald-500"
          >
            <option value="720p">Preview HD</option>
            <option value="480p">Preview Fast</option>
          </select>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Fullscreen Preview"
            className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-[#1E2430] transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        className={`relative flex items-center justify-center bg-[#07090C] overflow-hidden ${
          compact ? 'h-[260px] sm:h-[320px]' : 'h-[280px] sm:h-[360px] lg:h-[400px]'
        }`}
      >
        <canvas
          ref={canvasRef}
          onClick={() => onPlayingChange(!isPlaying)}
          className="max-w-full max-h-full object-contain cursor-pointer shadow-2xl"
        />
      </div>

      {/* Scrubbing & Transport Controls */}
      <div className="px-3.5 py-2.5 bg-[#13161D] border-t border-[#222734] flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <span className="font-mono-tabular text-xs text-emerald-400 w-14">
            {formatTimecode(currentTime)}
          </span>
          <input
            type="range"
            aria-label="Timeline Scrub"
            min={0}
            max={Math.max(1, project.durationSec)}
            step={0.05}
            value={Math.min(currentTime, project.durationSec)}
            onChange={(e) => {
              const next = Number(e.target.value);
              timeRef.current = next;
              onTimeChange(next);
              if (isPlaying) {
                startPreviewAudioFrom(next);
              }
            }}
            className="flex-1 accent-emerald-500 h-1.5 bg-[#242A38] rounded-lg cursor-pointer"
          />
          <span className="font-mono-tabular text-xs text-slate-400 w-14 text-right">
            {formatTimecode(project.durationSec)}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onTimeChange(0);
                if (isPlaying) startPreviewAudioFrom(0);
              }}
              title="Jump to Start"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#1E2430] rounded-lg transition-colors"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onPlayingChange(!isPlaying)}
              className="min-h-[36px] px-4 flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = Math.min(project.durationSec, currentTime + 1);
                onTimeChange(next);
              }}
              title="Step Forward 1s"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#1E2430] rounded-lg transition-colors"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Audio VU Meter */}
            <div
              title="Live Audio Output Level"
              className="hidden sm:flex items-center gap-1 px-2 py-1 rounded bg-[#0B0D11] border border-[#222734]"
            >
              <span className="text-[10px] font-mono-tabular text-slate-500">VU</span>
              <div className="w-16 h-1.5 bg-[#1D222E] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${
                    vuLevel > 0.85 ? 'bg-rose-500' : vuLevel > 0.6 ? 'bg-amber-400' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.round(vuLevel * 100)}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLoop((v) => !v)}
              title="Toggle Loop Playback"
              className={`min-h-[36px] px-2.5 flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                loop
                  ? 'bg-[#202736] text-emerald-400 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white hover:bg-[#1E2430]'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Loop</span>
            </button>

            <button
              type="button"
              onClick={() => setMuted((v) => !v)}
              title={muted ? 'Unmute Preview' : 'Mute Preview'}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#1E2430] rounded-lg transition-colors"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
