import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Crosshair,
  LayoutGrid,
  Maximize2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  SplitSquareHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AspectRatio, MediaItem, ProjectData, TimelineClip } from '../types/studio';
import {
  getAspectDimensions,
  renderProjectFrame,
  syncVideoElementsAtTime,
} from '../engine/compositor';
import { getBuiltInAudioBuffer } from '../data/audioLibrary';
import { connectAudioWithEQ } from '../engine/timelineMath';

export type SafeZoneGuide = 'none' | 'social_9_16' | 'title_16_9';

interface VideoPreviewCanvasProps {
  project: ProjectData;
  mediaMap: Map<string, MediaItem>;
  currentTime: number;
  isPlaying: boolean;
  onTimeChange: (t: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onAspectChange?: (aspect: AspectRatio) => void;
  selectedClip?: TimelineClip | null;
  onMoveSelectedOverlay?: (nx: number, ny: number) => void;
  onSnapshotFrame?: () => void;
  compact?: boolean;
}

export function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function formatHMS(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const VideoPreviewCanvas: React.FC<VideoPreviewCanvasProps> = ({
  project,
  mediaMap,
  currentTime,
  isPlaying,
  onTimeChange,
  onPlayingChange,
  onAspectChange,
  selectedClip,
  onMoveSelectedOverlay,
  onSnapshotFrame,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [loop, setLoop] = useState(true);
  const [muted, setMuted] = useState(false);
  const [previewQuality, setPreviewQuality] = useState<'auto' | '720p' | '480p'>('720p');
  const [safeZone, setSafeZone] = useState<SafeZoneGuide>('none');
  const [isDraggingOverlay, setIsDraggingOverlay] = useState(false);
  const [splitCompareEnabled, setSplitCompareEnabled] = useState(false);
  const [splitCompareX, setSplitCompareX] = useState(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);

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
            previewQuality === '480p',
            splitCompareEnabled ? splitCompareX : undefined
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
  }, [project, mediaMap, isPlaying, loop, previewQuality, muted, splitCompareEnabled, splitCompareX]);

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
      className="flex flex-col bg-[#0B1427] border border-[#1E3158] rounded-xl overflow-hidden select-none shadow-lg shadow-black/25"
    >
      {/* Top Preview Bar */}
      <div className="px-3 py-1.5 bg-[#0B1427] border-b border-[#1A2949] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] text-slate-400 min-w-0">
          <span className="font-medium text-slate-200 truncate max-w-[160px]">{project.name}</span>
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
            aria-label="Safe Zone Guides"
            value={safeZone}
            onChange={(e) => setSafeZone(e.target.value as SafeZoneGuide)}
            title="Social Safe-Zone Guides"
            className="hidden sm:block bg-[#1A1E28] border border-[#2A3040] text-slate-300 text-xs rounded-md px-2 py-1 focus:outline-none focus:border-emerald-500"
          >
            <option value="none">Guides: Off</option>
            <option value="social_9_16">Reels / TikTok Safe</option>
            <option value="title_16_9">Title Safe 16:9</option>
          </select>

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
            onClick={() => setSplitCompareEnabled((v) => !v)}
            title="Before / After Grading Split"
            className={`hidden sm:flex items-center gap-1 px-2 py-1 text-xs rounded-md border transition-colors ${
              splitCompareEnabled
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                : 'bg-[#1A1E28] border-[#2A3040] text-slate-300 hover:text-white'
            }`}
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5" />
            <span>A/B</span>
          </button>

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
        className={`relative flex items-center justify-center bg-[#040812] overflow-hidden ${
          compact ? 'h-[260px] sm:h-[310px] xl:h-[345px]' : 'h-[280px] sm:h-[360px] lg:h-[400px]'
        }`}
      >
        <div ref={stageRef} className="relative inline-flex items-center justify-center max-w-full max-h-full">
          <canvas
            ref={canvasRef}
            onClick={() => {
              if (!isDraggingOverlay && !isDraggingSplit) onPlayingChange(!isPlaying);
            }}
            className="max-w-full max-h-full object-contain cursor-pointer shadow-2xl"
          />

          {/* Before/After Color Grading Split Handle */}
          {splitCompareEnabled && (
            <div
              className="absolute inset-y-0 z-20 flex items-center justify-center"
              style={{ left: `${splitCompareX}%`, transform: 'translateX(-50%)' }}
            >
              <div className="absolute -top-0.5 -translate-y-0 flex gap-2 pointer-events-none select-none">
                <span className="px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-semibold text-slate-300 -translate-x-10 whitespace-nowrap">
                  ORIGINAL
                </span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/80 text-[9px] font-semibold text-slate-950 translate-x-10 whitespace-nowrap">
                  GRADED
                </span>
              </div>
              <button
                type="button"
                aria-label="Drag Before After Split Divider"
                title="Drag to compare original vs graded"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setIsDraggingSplit(true);
                }}
                onPointerMove={(e) => {
                  if (!isDraggingSplit) return;
                  e.stopPropagation();
                  const canvas = canvasRef.current;
                  if (!canvas) return;
                  const rect = canvas.getBoundingClientRect();
                  if (rect.width <= 0) return;
                  const nextX = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
                  setSplitCompareX(Math.round(nextX));
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setIsDraggingSplit(false);
                }}
                className="relative w-6 h-12 rounded-full bg-white/95 border border-slate-900 shadow-lg flex items-center justify-center cursor-ew-resize"
              >
                <SplitSquareHorizontal className="w-3.5 h-3.5 text-slate-900" />
              </button>
            </div>
          )}

          {/* Social Safe-Zone Guides Overlay */}
          {safeZone !== 'none' && (
            <div className="pointer-events-none absolute inset-0">
              {safeZone === 'social_9_16' ? (
                <>
                  {/* Top & Bottom UI chrome zones */}
                  <div className="absolute inset-x-0 top-0 h-[12%] border-b border-dashed border-amber-400/70 bg-amber-400/5" />
                  <div className="absolute inset-x-0 bottom-0 h-[22%] border-t border-dashed border-amber-400/70 bg-amber-400/5" />
                  {/* Right action icons zone */}
                  <div className="absolute right-0 top-[24%] bottom-[22%] w-[16%] border-l border-dashed border-rose-400/70 bg-rose-400/5" />
                  <div className="absolute top-1.5 left-2 flex items-center gap-1 text-[10px] font-medium text-amber-300 drop-shadow">
                    <LayoutGrid className="w-3 h-3" />
                    <span>Reels / TikTok / Shorts Safe</span>
                  </div>
                </>
              ) : (
                <>
                  {/* Broadcast Action Safe (90%) & Title Safe (80%) */}
                  <div className="absolute inset-[5%] border border-dashed border-sky-400/60" />
                  <div className="absolute inset-[10%] border border-dashed border-emerald-400/75" />
                  <div className="absolute top-[11%] left-[11%] text-[10px] font-medium text-emerald-300 drop-shadow">
                    Title Safe (80%)
                  </div>
                </>
              )}
            </div>
          )}

          {/* Direct On-Canvas Drag Handle for Selected Text, Sticker, or Subject Focus */}
          {(() => {
            if (!onMoveSelectedOverlay || !selectedClip) return null;
            const isText = selectedClip.type === 'text' && Boolean(selectedClip.textConfig);
            const isSticker = selectedClip.type === 'overlay' && Boolean(selectedClip.stickerEmoji);
            const isVisual = selectedClip.type === 'image' || selectedClip.type === 'video';
            if (!isText && !isSticker && !isVisual) return null;

            const handleX = isText
              ? selectedClip.textConfig!.x
              : isSticker
              ? 50 + selectedClip.transform.x
              : selectedClip.effects.subjectFocusX ?? 50;
            const handleY = isText
              ? selectedClip.textConfig!.y
              : isSticker
              ? 50 + selectedClip.transform.y
              : selectedClip.effects.subjectFocusY ?? 45;
            const label = isText
              ? 'Drag Text'
              : isSticker
              ? 'Drag Sticker'
              : 'Focus';

            const updateFromPointer = (clientX: number, clientY: number) => {
              const canvas = canvasRef.current;
              if (!canvas) return;
              const rect = canvas.getBoundingClientRect();
              if (rect.width <= 0 || rect.height <= 0) return;
              const nx = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
              const ny = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
              onMoveSelectedOverlay(Math.round(nx), Math.round(ny));
            };

            return (
              <button
                type="button"
                aria-label={`${label} Handle`}
                title={`Drag to reposition ${label.toLowerCase()}`}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setIsDraggingOverlay(true);
                  updateFromPointer(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (!isDraggingOverlay) return;
                  e.stopPropagation();
                  updateFromPointer(e.clientX, e.clientY);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setIsDraggingOverlay(false);
                }}
                style={{ left: `${handleX}%`, top: `${handleY}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full border-2 border-emerald-400 bg-slate-950/70 text-emerald-300 shadow-lg flex items-center justify-center cursor-grab active:cursor-grabbing hover:scale-110 transition-transform"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span className="sr-only">{label}</span>
              </button>
            );
          })()}
        </div>
      </div>

      {/* Reference-Matched Scrubbing & Transport Controls */}
      <div className="px-3 py-2 bg-[#0B1427] border-t border-[#1A2949] flex flex-col gap-1.5">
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
          className="w-full accent-[#1A7BFF] h-1.5 bg-[#1B2C4E] rounded-lg cursor-pointer"
        />

        <div className="flex items-center justify-between gap-2 pt-0.5">
          {/* Left: HH:MM:SS Timecode */}
          <div className="font-mono-tabular text-[11px] shrink-0">
            <span className="text-white font-medium">{formatHMS(currentTime)}</span>
            <span className="text-slate-500"> / {formatHMS(project.durationSec)}</span>
          </div>

          {/* Center: Skip Back, Circular Blue Play, Skip Forward */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onTimeChange(0);
                if (isPlaying) startPreviewAudioFrom(0);
              }}
              title="Jump to Start"
              className="w-7 h-7 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#17284A] rounded-full transition-colors"
            >
              <SkipBack className="w-3.5 h-3.5 fill-current" />
            </button>

            <button
              type="button"
              onClick={() => onPlayingChange(!isPlaying)}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              className="w-9 h-9 rounded-full bg-gradient-to-b from-[#2A94FF] to-[#0B66FF] hover:brightness-110 shadow-lg shadow-blue-600/35 text-white flex items-center justify-center transition-all shrink-0"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-white" />
              ) : (
                <Play className="w-4 h-4 fill-white ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = Math.min(project.durationSec, currentTime + 1);
                onTimeChange(next);
              }}
              title="Step Forward 1s"
              className="w-7 h-7 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#17284A] rounded-full transition-colors"
            >
              <SkipForward className="w-3.5 h-3.5 fill-current" />
            </button>
          </div>

          {/* Right: Mute, Loop, Snapshot, Fullscreen, Aspect */}
          <div className="flex items-center gap-1 shrink-0">
            <div
              title="Live Audio Output Level"
              className="hidden xl:flex items-center gap-1 pr-1"
            >
              <div className="w-10 h-1 bg-[#1A2A4A] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${
                    vuLevel > 0.85 ? 'bg-rose-500' : vuLevel > 0.6 ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.round(vuLevel * 100)}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMuted((v) => !v)}
              title={muted ? 'Unmute Preview' : 'Mute Preview'}
              className="w-7 h-7 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#17284A] rounded transition-colors"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setLoop((v) => !v)}
              title="Toggle Loop Playback"
              className={`w-7 h-7 hidden sm:flex items-center justify-center rounded transition-colors ${
                loop ? 'text-[#2CA0FF] bg-[#14274E]' : 'text-slate-400 hover:text-white hover:bg-[#17284A]'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>

            {onSnapshotFrame && (
              <button
                type="button"
                onClick={onSnapshotFrame}
                title="Capture Freeze Frame Snapshot at Playhead"
                className="w-7 h-7 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#17284A] rounded transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              title="Fullscreen Preview"
              className="w-7 h-7 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#17284A] rounded transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            {onAspectChange && (
              <select
                aria-label="Preview Aspect Ratio"
                value={project.aspectRatio}
                onChange={(e) => onAspectChange(e.target.value as AspectRatio)}
                className="hidden sm:block ml-0.5 h-6 bg-[#11203E] border border-[#243963] text-slate-200 text-[10px] font-mono-tabular rounded px-1.5 focus:outline-none focus:border-[#2CA0FF]"
              >
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
                <option value="4:5">4:5</option>
                <option value="4:3">4:3</option>
              </select>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
