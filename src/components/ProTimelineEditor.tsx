import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Copy,
  Eye,
  EyeOff,
  Film,
  Layers,
  Lock,
  Magnet,
  Music,
  Palette,
  PanelLeft,
  PanelRight,
  Plus,
  Redo2,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  AspectRatio,
  AudioEQPreset as EQPresetType,
  ColorPresetName,
  KeyframeEasing,
  MediaItem,
  MotionPreset,
  OverlayKind,
  ProjectData,
  SpeedCurveMode,
  TextAnimation,
  TimelineClip,
  TrackType,
  TransitionType,
  VideoTemplate,
} from '../types/studio';
import { TEMPLATE_LIBRARY } from '../data/templates';
import { BUILTIN_MUSIC_TRACKS, BUILTIN_SFX_TRACKS } from '../data/audioLibrary';
import { createDefaultEffects, splitClipAtTime } from '../engine/compositor';
import { parseCubeLUT } from '../engine/lut';
import { getEQPresetGains } from '../engine/timelineMath';
import { isWebGL2FxSupported } from '../engine/webglFx';
import { formatTimecode, VideoPreviewCanvas } from './VideoPreviewCanvas';

const STICKER_PRESETS = [
  { emoji: '🔥', label: 'Trending Fire' },
  { emoji: '✨', label: 'Sparkle Star' },
  { emoji: '🚀', label: 'Launch Rocket' },
  { emoji: '🎬', label: 'Cinema Clap' },
  { emoji: '❤️', label: 'Love Heart' },
  { emoji: '⚡', label: 'Energy Bolt' },
  { emoji: '🎉', label: 'Celebration' },
  { emoji: '💯', label: '100 Score' },
];

interface ProTimelineEditorProps {
  project: ProjectData;
  mediaLibrary: MediaItem[];
  mediaMap: Map<string, MediaItem>;
  currentTime: number;
  isPlaying: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onTimeChange: (t: number) => void;
  onPlayingChange: (p: boolean) => void;
  onUpdateProject: (updater: (prev: ProjectData) => ProjectData, recordHistory?: boolean) => void;
  onImportFiles: (files: FileList | File[]) => Promise<MediaItem[]>;
  onApplyTemplate: (tpl: VideoTemplate) => void;
  onBeatSyncTimeline?: () => Promise<{ bpm: number; cuts: number }>;
  onOpenExport: () => void;
}

type LeftTab = 'media' | 'templates' | 'effects' | 'transitions' | 'text' | 'audio' | 'overlays';
type RightTab = 'transform' | 'color' | 'keyframes' | 'text' | 'audio';

export const ProTimelineEditor: React.FC<ProTimelineEditorProps> = ({
  project,
  mediaLibrary,
  mediaMap,
  currentTime,
  isPlaying,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onTimeChange,
  onPlayingChange,
  onUpdateProject,
  onImportFiles,
  onApplyTemplate,
  onBeatSyncTimeline,
  onOpenExport,
}) => {
  const [leftTab, setLeftTab] = useState<LeftTab>('media');
  const [rightTab, setRightTab] = useState<RightTab>('transform');
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    project.clips[0]?.id ?? null
  );
  const [selectedClipIds, setSelectedClipIds] = useState<string[]>(
    project.clips[0]?.id ? [project.clips[0].id] : []
  );
  const [clipboardClips, setClipboardClips] = useState<TimelineClip[]>([]);
  const [newKeyframeEasing, setNewKeyframeEasing] = useState<KeyframeEasing>('ease-out');
  const [pxPerSec, setPxPerSec] = useState(48);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [beatLabel, setBeatLabel] = useState<string | null>(null);
  const [lutError, setLutError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lutInputRef = useRef<HTMLInputElement | null>(null);

  const selectSingleClip = (id: string | null) => {
    setSelectedClipId(id);
    setSelectedClipIds(id ? [id] : []);
  };

  const toggleClipSelection = (id: string, additive: boolean) => {
    if (!additive) {
      selectSingleClip(id);
      return;
    }
    setSelectedClipId(id);
    setSelectedClipIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const dragRef = useRef<{
    mode: 'move' | 'trim_left' | 'trim_right';
    clipId: string;
    trackId: string;
    startClientX: number;
    origStartSec: number;
    origDurationSec: number;
    origTrimStartSec: number;
    recordedUndo: boolean;
  } | null>(null);

  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) ?? null,
    [project.clips, selectedClipId]
  );

  // Desktop NLE Keyboard Shortcuts (Space, J/K/L, S, Ctrl+C/V, Delete, Undo/Redo)
  const latestRef = useRef({
    currentTime,
    isPlaying,
    durationSec: project.durationSec,
    clips: project.clips,
    selectedClip,
    selectedClipIds,
    clipboardClips,
    onPlayingChange,
    onTimeChange,
    onUndo,
    onRedo,
  });
  latestRef.current = {
    currentTime,
    isPlaying,
    durationSec: project.durationSec,
    clips: project.clips,
    selectedClip,
    selectedClipIds,
    clipboardClips,
    onPlayingChange,
    onTimeChange,
    onUndo,
    onRedo,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      const s = latestRef.current;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) s.onRedo();
        else s.onUndo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
        const idsToCopy =
          s.selectedClipIds.length > 0
            ? s.selectedClipIds
            : s.selectedClip
              ? [s.selectedClip.id]
              : [];
        if (idsToCopy.length > 0) {
          e.preventDefault();
          const copied = s.clips.filter((c) => idsToCopy.includes(c.id));
          setClipboardClips(copied);
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && s.clipboardClips.length > 0) {
        e.preventDefault();
        const minStart = s.clipboardClips.reduce((m, c) => Math.min(m, c.startSec), Infinity);
        const pasted: TimelineClip[] = s.clipboardClips.map((c) => ({
          ...c,
          id: `clip_${crypto.randomUUID()}`,
          startSec: Number(Math.max(0, s.currentTime + (c.startSec - minStart)).toFixed(2)),
        }));
        onUpdateProject((prev) => {
          const nextClips = [...prev.clips, ...pasted];
          const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
          return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
        });
        setSelectedClipId(pasted[0].id);
        setSelectedClipIds(pasted.map((c) => c.id));
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        s.onPlayingChange(!s.isPlaying);
      } else if (e.code === 'KeyK') {
        e.preventDefault();
        s.onPlayingChange(false);
      } else if (e.code === 'KeyJ') {
        e.preventDefault();
        s.onTimeChange(Math.max(0, Number((s.currentTime - 2).toFixed(2))));
      } else if (e.code === 'KeyL') {
        e.preventDefault();
        s.onTimeChange(Math.min(s.durationSec, Number((s.currentTime + 2).toFixed(2))));
      } else if (e.code === 'KeyS' && s.selectedClip && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        onUpdateProject((prev) => {
          const result = splitClipAtTime(prev.clips, s.selectedClip!.id, s.currentTime);
          if (!result.newClipId) return prev;
          selectSingleClip(result.newClipId);
          return { ...prev, clips: result.clips, updatedAt: Date.now() };
        });
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        (s.selectedClipIds.length > 0 || s.selectedClip)
      ) {
        e.preventDefault();
        const delSet = new Set(
          s.selectedClipIds.length > 0 ? s.selectedClipIds : s.selectedClip ? [s.selectedClip.id] : []
        );
        onUpdateProject((prev) => {
          const nextClips = prev.clips.filter((c) => !delSet.has(c.id));
          const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
          return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
        });
        selectSingleClip(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Drag-to-move & Edge-trim pointer listeners
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const deltaSec = (e.clientX - drag.startClientX) / pxPerSec;
      const recordNow = !drag.recordedUndo;
      drag.recordedUndo = true;

      onUpdateProject((prev) => {
        const snapPoints = snapEnabled
          ? [
              currentTime,
              ...prev.clips
                .filter((c) => c.id !== drag.clipId)
                .flatMap((c) => [c.startSec, c.startSec + c.durationSec]),
            ]
          : [];

        const nextClips = prev.clips.map((c) => {
          if (c.id !== drag.clipId) return c;
          if (drag.mode === 'move') {
            let nextStart = Math.max(0, drag.origStartSec + deltaSec);
            if (snapEnabled) {
              for (const sp of snapPoints) {
                if (Math.abs(nextStart - sp) < 0.22) {
                  nextStart = sp;
                  break;
                }
                if (Math.abs(nextStart + drag.origDurationSec - sp) < 0.22) {
                  nextStart = Math.max(0, sp - drag.origDurationSec);
                  break;
                }
              }
            }
            return { ...c, startSec: Number(nextStart.toFixed(2)) };
          }
          if (drag.mode === 'trim_left') {
            const maxShift = drag.origDurationSec - 0.4;
            const minShift = -drag.origStartSec;
            const clampedDelta = Math.max(minShift, Math.min(maxShift, deltaSec));
            return {
              ...c,
              startSec: Number((drag.origStartSec + clampedDelta).toFixed(2)),
              durationSec: Number((drag.origDurationSec - clampedDelta).toFixed(2)),
              trimStartSec: Math.max(0, Number((drag.origTrimStartSec + clampedDelta).toFixed(2))),
            };
          }
          const nextDur = Math.max(0.4, drag.origDurationSec + deltaSec);
          return { ...c, durationSec: Number(nextDur.toFixed(2)) };
        });

        const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
        return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
      }, recordNow);
    };

    const onPointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [pxPerSec, snapEnabled, currentTime]);

  const updateSelectedClip = (
    updater: (clip: TimelineClip) => TimelineClip,
    recordHistory = true
  ) => {
    if (!selectedClipId) return;
    onUpdateProject((prev) => {
      const nextClips = prev.clips.map((c) => (c.id === selectedClipId ? updater(c) : c));
      const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
      return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
    }, recordHistory);
  };

  const addMediaClipToTimeline = (media: MediaItem) => {
    const trackId = media.type === 'audio' ? 'track_audio_sfx' : 'track_video_main';
    const existingOnTrack = project.clips.filter((c) => c.trackId === trackId);
    const appendStart = existingOnTrack.reduce(
      (max, c) => Math.max(max, c.startSec + c.durationSec),
      0
    );
    const dur = media.durationSec ? Math.min(15, Math.max(2, media.durationSec)) : 4;
    const newClip: TimelineClip = {
      id: `clip_${crypto.randomUUID()}`,
      trackId,
      mediaId: media.id,
      type: media.type === 'audio' ? 'audio' : media.type === 'video' ? 'video' : 'image',
      label: media.name,
      startSec: Number(appendStart.toFixed(2)),
      durationSec: Number(dur.toFixed(2)),
      trimStartSec: 0,
      speed: 1,
      opacity: 1,
      volume: media.type === 'image' ? 0 : 0.85,
      fadeInSec: 0.2,
      fadeOutSec: 0.2,
      muted: false,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      flipH: false,
      flipV: false,
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      transitionIn: 'crossfade',
      transitionDurationSec: 0.5,
      motionPreset: media.type === 'image' ? 'ken_burns_in' : 'static',
      effects: createDefaultEffects(project.autoConfig.colorPreset),
      keyframes: [],
    };
    onUpdateProject((prev) => {
      const nextClips = [...prev.clips, newClip];
      const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
      return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
    });
    setSelectedClipId(newClip.id);
  };

  const addTextPresetToTimeline = (
    role: 'title' | 'subtitle' | 'lower_third' | 'caption' | 'credits',
    sampleText: string,
    fontFamily = 'Plus Jakarta Sans',
    karaoke = false
  ) => {
    const newClip: TimelineClip = {
      id: `clip_txt_${crypto.randomUUID()}`,
      trackId: 'track_text',
      type: 'text',
      label: sampleText,
      startSec: Number(currentTime.toFixed(2)),
      durationSec: 4,
      trimStartSec: 0,
      speed: 1,
      opacity: 1,
      volume: 0,
      fadeInSec: 0.3,
      fadeOutSec: 0.3,
      muted: false,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      flipH: false,
      flipV: false,
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      transitionIn: 'crossfade',
      transitionDurationSec: 0.3,
      motionPreset: 'static',
      effects: createDefaultEffects('natural'),
      textConfig: {
        text: sampleText,
        subtitle: role === 'title' ? 'VIDEO MASTER Studio' : '',
        fontFamily,
        fontSize: role === 'title' ? 46 : role === 'caption' ? 28 : 34,
        color: '#FFFFFF',
        gradientEnabled: false,
        gradientEndColor: '#10B981',
        outlineColor: '#000000',
        outlineWidth: role === 'caption' ? 2.5 : 0,
        shadowBlur: 14,
        glowColor: '#10B981',
        letterSpacing: 1.5,
        align: role === 'lower_third' ? 'left' : 'center',
        x: role === 'lower_third' ? 10 : 50,
        y: role === 'lower_third' || role === 'caption' ? 82 : 50,
        animation: role === 'lower_third' ? 'lower_third' : 'fade_up',
        role,
        karaoke,
        highlightColor: '#10B981',
      },
      keyframes: [],
    };
    onUpdateProject((prev) => {
      const nextClips = [...prev.clips, newClip];
      const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
      return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
    });
    selectSingleClip(newClip.id);
    setRightTab('text');
  };

  const addBuiltInAudioToTimeline = (trackId: string, audioId: string, label: string, durationSec: number) => {
    const newClip: TimelineClip = {
      id: `clip_aud_${crypto.randomUUID()}`,
      trackId,
      audioTrackId: audioId,
      type: 'audio',
      label,
      startSec: Number(currentTime.toFixed(2)),
      durationSec: Math.min(durationSec, Math.max(2, project.durationSec - currentTime || durationSec)),
      trimStartSec: 0,
      speed: 1,
      opacity: 1,
      volume: trackId === 'track_audio_sfx' ? 0.65 : 0.75,
      fadeInSec: 0.2,
      fadeOutSec: 0.4,
      muted: false,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      flipH: false,
      flipV: false,
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      transitionIn: 'crossfade',
      transitionDurationSec: 0,
      motionPreset: 'static',
      effects: createDefaultEffects('natural'),
      keyframes: [],
    };
    onUpdateProject((prev) => {
      const nextClips = [...prev.clips, newClip];
      const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
      return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
    });
    setSelectedClipId(newClip.id);
    setRightTab('audio');
  };

  const addOverlayToTimeline = (kind: OverlayKind, label: string, stickerEmoji?: string) => {
    const newClip: TimelineClip = {
      id: `clip_ov_${crypto.randomUUID()}`,
      trackId: 'track_overlay',
      type: 'overlay',
      label,
      startSec: Number(currentTime.toFixed(2)),
      durationSec: Math.min(8, Math.max(3, project.durationSec - currentTime)),
      trimStartSec: 0,
      speed: 1,
      opacity: stickerEmoji ? 1 : 0.8,
      volume: 0,
      fadeInSec: 0.3,
      fadeOutSec: 0.3,
      muted: false,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      flipH: false,
      flipV: false,
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      transitionIn: 'crossfade',
      transitionDurationSec: 0.3,
      motionPreset: 'static',
      effects: createDefaultEffects('natural'),
      overlayKind: kind,
      stickerEmoji,
      keyframes: [],
    };
    onUpdateProject((prev) => ({
      ...prev,
      clips: [...prev.clips, newClip],
      updatedAt: Date.now(),
    }));
    setSelectedClipId(newClip.id);
  };

  // Timeline Clip Actions
  const handleSplitAtPlayhead = () => {
    if (!selectedClip) return;
    let createdId: string | null = null;
    onUpdateProject((prev) => {
      const result = splitClipAtTime(prev.clips, selectedClip.id, currentTime);
      createdId = result.newClipId;
      if (!createdId) return prev;
      return {
        ...prev,
        clips: result.clips,
        updatedAt: Date.now(),
      };
    });
    if (createdId) setSelectedClipId(createdId);
  };

  const handleDuplicateClip = () => {
    if (!selectedClip) return;
    const copy: TimelineClip = {
      ...selectedClip,
      id: `clip_${crypto.randomUUID()}`,
      startSec: Number((selectedClip.startSec + selectedClip.durationSec).toFixed(2)),
    };
    onUpdateProject((prev) => {
      const nextClips = [...prev.clips, copy];
      const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
      return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
    });
    setSelectedClipId(copy.id);
  };

  const handleDeleteClip = () => {
    const delSet = new Set(
      selectedClipIds.length > 0 ? selectedClipIds : selectedClip ? [selectedClip.id] : []
    );
    if (delSet.size === 0) return;
    onUpdateProject((prev) => {
      const nextClips = prev.clips.filter((c) => !delSet.has(c.id));
      const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
      return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
    });
    selectSingleClip(null);
  };

  const toggleTrackProp = (trackId: string, prop: 'muted' | 'locked' | 'visible') => {
    onUpdateProject((prev) => ({
      ...prev,
      tracks: prev.tracks.map((tr) => (tr.id === trackId ? { ...tr, [prop]: !tr[prop] } : tr)),
    }));
  };

  const handleAddTrack = (type: TrackType) => {
    const count = project.tracks.filter((t) => t.type === type).length + 1;
    const prefix = type === 'video' ? 'V' : type === 'audio' ? 'A' : type === 'text' ? 'T' : 'FX';
    const labelMap: Record<TrackType, string> = {
      video: 'Video Layer',
      image: 'Photo Layer',
      overlay: 'Overlay FX',
      text: 'Captions / Titles',
      audio: 'Audio Stem',
    };
    onUpdateProject((prev) => ({
      ...prev,
      tracks: [
        ...prev.tracks,
        {
          id: `track_${type}_${Date.now()}`,
          name: `${prefix}${count} · ${labelMap[type]}`,
          type,
          muted: false,
          locked: false,
          visible: true,
        },
      ],
      updatedAt: Date.now(),
    }));
  };

  const handleMoveTrack = (trackId: string, dir: -1 | 1) => {
    onUpdateProject((prev) => {
      const idx = prev.tracks.findIndex((t) => t.id === trackId);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.tracks.length) return prev;
      const copy = [...prev.tracks];
      [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
      return { ...prev, tracks: copy, updatedAt: Date.now() };
    });
  };

  const timelineWidthPx = Math.max(800, Math.ceil((project.durationSec + 6) * pxPerSec));

  return (
    <div className="flex flex-col gap-3">
      {/* Desktop Editor Action Toolbar */}
      <div className="bg-[#13161D] border border-[#222734] rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowLeftPanel((v) => !v)}
            title="Toggle Asset Panel"
            className={`p-2 rounded-lg text-xs transition-colors ${
              showLeftPanel ? 'bg-[#1E2430] text-emerald-400' : 'text-slate-400 hover:text-white'
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <div className="h-4 w-px bg-[#252B3B] mx-1" />

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#1E2430] disabled:opacity-30"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#1E2430] disabled:opacity-30"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <div className="h-4 w-px bg-[#252B3B] mx-1" />

          <button
            type="button"
            onClick={handleSplitAtPlayhead}
            disabled={!selectedClip}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-[#1E2430] disabled:opacity-35 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Scissors className="w-3.5 h-3.5 text-emerald-400" />
            <span>Split</span>
          </button>
          <button
            type="button"
            onClick={handleDuplicateClip}
            disabled={!selectedClip}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-[#1E2430] disabled:opacity-35 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Duplicate</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteClip}
            disabled={!selectedClip}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-400 hover:bg-rose-500/10 disabled:opacity-35 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Delete</span>
          </button>

          {onBeatSyncTimeline && (
            <>
              <div className="h-4 w-px bg-[#252B3B] mx-1" />
              <button
                type="button"
                onClick={async () => {
                  const res = await onBeatSyncTimeline();
                  setBeatLabel(`Synced · ${res.bpm} BPM`);
                  window.setTimeout(() => setBeatLabel(null), 3500);
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-amber-300 hover:bg-amber-500/10 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                title="Align visual cuts to active music track beats"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>{beatLabel || 'Beat-Sync'}</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRightPanel((v) => !v)}
            title="Toggle Inspector Panel"
            className={`p-2 rounded-lg text-xs transition-colors ${
              showRightPanel ? 'bg-[#1E2430] text-emerald-400' : 'text-slate-400 hover:text-white'
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            className="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg whitespace-nowrap shrink-0"
          >
            Export Video
          </button>
        </div>
      </div>

      {/* Main 3-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        {/* Left Panel: Assets / Templates / FX / Text / Audio */}
        {showLeftPanel && (
          <div className="lg:col-span-3 bg-[#13161D] border border-[#222734] rounded-xl flex flex-col overflow-hidden max-h-[460px]">
            <div className="flex items-center gap-1 p-1.5 bg-[#0E1117] border-b border-[#222734] overflow-x-auto">
              {(
                [
                  { id: 'media', icon: Film, label: 'Media' },
                  { id: 'templates', icon: Sparkles, label: 'Templates' },
                  { id: 'effects', icon: Palette, label: 'FX' },
                  { id: 'transitions', icon: Sliders, label: 'Trans' },
                  { id: 'text', icon: Type, label: 'Text' },
                  { id: 'audio', icon: Music, label: 'Audio' },
                  { id: 'overlays', icon: Layers, label: 'Overlays' },
                ] as Array<{ id: LeftTab; icon: React.FC<{ className?: string }>; label: string }>
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setLeftTab(t.id)}
                    className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 ${
                      leftTab === t.id
                        ? 'bg-[#1D2330] text-emerald-400'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-3 overflow-y-auto flex-1">
              {leftTab === 'media' && (
                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2 bg-[#1B212E] hover:bg-[#232B3B] text-emerald-400 text-xs font-semibold rounded-lg border border-[#2B3346] flex items-center justify-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import Media</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,video/*,audio/*"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) onImportFiles(e.target.files);
                    }}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    {mediaLibrary.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => addMediaClipToTimeline(m)}
                        className="group relative aspect-video bg-[#0B0D11] border border-[#222734] hover:border-emerald-500 rounded-lg overflow-hidden text-left"
                      >
                        {m.thumbnailUrl ? (
                          <img src={m.thumbnailUrl} alt={m.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-500">
                            {m.type === 'audio' ? <Music className="w-4 h-4" /> : <Film className="w-4 h-4" />}
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-black/75 px-1.5 py-0.5 text-[10px] text-white truncate">
                          {m.name}
                        </div>
                        <span className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 bg-emerald-500 text-slate-950 rounded p-0.5 transition-opacity">
                          <Plus className="w-3 h-3" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {leftTab === 'templates' && (
                <div className="flex flex-col gap-2">
                  {TEMPLATE_LIBRARY.slice(0, 24).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onApplyTemplate(tpl)}
                      className="p-2 rounded-lg bg-[#0B0D11] border border-[#1E2430] hover:border-emerald-500 flex items-center gap-2.5 text-left"
                    >
                      <img src={tpl.previewImage} alt={tpl.name} className="w-14 h-9 object-cover rounded" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">{tpl.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono-tabular">
                          {tpl.defaultAspectRatio} · {tpl.defaultDurationSec}s
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {leftTab === 'effects' && (
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'natural', label: 'Natural' },
                      { id: 'teal_orange', label: 'Teal & Orange' },
                      { id: 'warm_vintage', label: 'Warm Vintage' },
                      { id: 'vibrant_social', label: 'Vibrant Pop' },
                      { id: 'moody_dark', label: 'Moody Dark' },
                      { id: 'monochrome', label: 'B&W Cinema' },
                    ] as Array<{ id: ColorPresetName; label: string }>
                  ).map((fx) => (
                    <button
                      key={fx.id}
                      type="button"
                      disabled={!selectedClip}
                      onClick={() =>
                        updateSelectedClip((c) => ({
                          ...c,
                          effects: { ...c.effects, preset: fx.id },
                        }))
                      }
                      className="p-2.5 rounded-lg bg-[#0B0D11] border border-[#222734] hover:border-emerald-500 text-xs text-slate-200 text-left disabled:opacity-40"
                    >
                      {fx.label}
                    </button>
                  ))}
                </div>
              )}

              {leftTab === 'transitions' && (
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'crossfade', label: 'Crossfade' },
                      { id: 'slide_left', label: 'Slide Left' },
                      { id: 'slide_up', label: 'Slide Up' },
                      { id: 'zoom_in', label: 'Zoom In' },
                      { id: 'wipe_right', label: 'Mask Wipe' },
                      { id: 'split_reveal', label: 'Split Reveal' },
                      { id: 'film_burn', label: 'Film Burn' },
                      { id: 'glitch', label: 'RGB Glitch' },
                    ] as Array<{ id: TransitionType; label: string }>
                  ).map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      disabled={!selectedClip}
                      onClick={() =>
                        updateSelectedClip((c) => ({ ...c, transitionIn: tr.id }))
                      }
                      className="p-2.5 rounded-lg bg-[#0B0D11] border border-[#222734] hover:border-emerald-500 text-xs text-slate-200 text-left disabled:opacity-40"
                    >
                      {tr.label}
                    </button>
                  ))}
                </div>
              )}

              {leftTab === 'text' && (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => addTextPresetToTimeline('title', 'CINEMATIC TITLE')}
                    className="p-2.5 rounded-lg bg-[#0B0D11] border border-[#222734] hover:border-emerald-500 text-left"
                  >
                    <div className="text-xs font-semibold text-white">Animated Title</div>
                    <div className="text-[11px] text-slate-400">Centered hero title + subtitle</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => addTextPresetToTimeline('lower_third', 'Presenter Name · Role')}
                    className="p-2.5 rounded-lg bg-[#0B0D11] border border-[#222734] hover:border-emerald-500 text-left"
                  >
                    <div className="text-xs font-semibold text-white">Lower Third</div>
                    <div className="text-[11px] text-slate-400">Accent bar nameplate</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => addTextPresetToTimeline('caption', 'Animated Subtitle Caption')}
                    className="p-2.5 rounded-lg bg-[#0B0D11] border border-[#222734] hover:border-emerald-500 text-left"
                  >
                    <div className="text-xs font-semibold text-white">Subtitle / Caption</div>
                    <div className="text-[11px] text-slate-400">Bottom-aligned crisp caption</div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      addTextPresetToTimeline(
                        'caption',
                        'Word by word live karaoke captions',
                        'Plus Jakarta Sans',
                        true
                      )
                    }
                    className="p-2.5 rounded-lg bg-[#0B0D11] border border-emerald-500/35 hover:border-emerald-400 text-left"
                  >
                    <div className="text-xs font-semibold text-emerald-400">
                      Word-by-Word Karaoke Caption
                    </div>
                    <div className="text-[11px] text-slate-400">Timed pill word highlight</div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      addTextPresetToTimeline('title', 'নতুন গল্পের সূচনা', 'Noto Sans Bengali')
                    }
                    className="p-2.5 rounded-lg bg-[#0B0D11] border border-[#222734] hover:border-emerald-500 text-left"
                  >
                    <div className="text-xs font-semibold text-emerald-400">
                      Bengali Title (বাংলা টাইটেল)
                    </div>
                    <div className="text-[11px] text-slate-400">Noto Sans Bengali & Hind Siliguri</div>
                  </button>
                </div>
              )}

              {leftTab === 'audio' && (
                <div className="flex flex-col gap-2">
                  <div className="text-[11px] font-medium text-slate-400">Music</div>
                  {BUILTIN_MUSIC_TRACKS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        addBuiltInAudioToTimeline('track_audio_music', m.id, m.title, m.durationSec)
                      }
                      className="p-2 rounded-lg bg-[#0B0D11] border border-[#1E2430] hover:border-emerald-500 flex items-center justify-between text-left"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">{m.title}</div>
                        <div className="text-[10px] text-slate-400">{m.mood}</div>
                      </div>
                      <Plus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    </button>
                  ))}
                  <div className="text-[11px] font-medium text-slate-400 mt-2">Sound Effects</div>
                  {BUILTIN_SFX_TRACKS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        addBuiltInAudioToTimeline('track_audio_sfx', s.id, s.title, s.durationSec)
                      }
                      className="p-2 rounded-lg bg-[#0B0D11] border border-[#1E2430] hover:border-emerald-500 flex items-center justify-between text-left"
                    >
                      <div className="text-xs font-medium text-white truncate">{s.title}</div>
                      <Plus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {leftTab === 'overlays' && (
                <div className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'particles', label: 'Particles' },
                        { id: 'light_leak', label: 'Light Leak' },
                        { id: 'film_grain', label: 'Film Grain' },
                        { id: 'bokeh', label: 'Golden Bokeh' },
                        { id: 'scanlines', label: 'Scanlines' },
                        { id: 'vignette_frame', label: 'Letterbox' },
                        { id: 'neon_border', label: 'Neon Border' },
                      ] as Array<{ id: OverlayKind; label: string }>
                    ).map((ov) => (
                      <button
                        key={ov.id}
                        type="button"
                        onClick={() => addOverlayToTimeline(ov.id, ov.label)}
                        className="p-2.5 rounded-lg bg-[#0B0D11] border border-[#222734] hover:border-emerald-500 text-xs text-slate-200 text-left"
                      >
                        + {ov.label}
                      </button>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-[#222734]">
                    <div className="text-[11px] font-medium text-slate-400 mb-2">
                      Animated Stickers
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {STICKER_PRESETS.map((st) => (
                        <button
                          key={st.label}
                          type="button"
                          onClick={() => addOverlayToTimeline('none', `${st.emoji} ${st.label}`, st.emoji)}
                          title={st.label}
                          className="py-2 rounded-lg bg-[#0B0D11] border border-[#222734] hover:border-emerald-500 text-base flex items-center justify-center"
                        >
                          {st.emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Center Panel: Video Preview */}
        <div
          className={`${
            showLeftPanel && showRightPanel
              ? 'lg:col-span-6'
              : showLeftPanel || showRightPanel
                ? 'lg:col-span-9'
                : 'lg:col-span-12'
          }`}
        >
          <VideoPreviewCanvas
            project={project}
            mediaMap={mediaMap}
            currentTime={currentTime}
            isPlaying={isPlaying}
            onTimeChange={onTimeChange}
            onPlayingChange={onPlayingChange}
            onAspectChange={(aspect: AspectRatio) =>
              onUpdateProject((prev) => ({
                ...prev,
                aspectRatio: aspect,
                autoConfig: { ...prev.autoConfig, aspectRatio: aspect },
              }))
            }
            compact
          />
        </div>

        {/* Right Panel: Properties Inspector */}
        {showRightPanel && (
          <div className="lg:col-span-3 bg-[#13161D] border border-[#222734] rounded-xl flex flex-col overflow-hidden max-h-[460px]">
            <div className="flex items-center gap-1 p-1.5 bg-[#0E1117] border-b border-[#222734] overflow-x-auto">
              {(['transform', 'color', 'keyframes', 'text', 'audio'] as RightTab[]).map((rt) => (
                <button
                  key={rt}
                  type="button"
                  onClick={() => setRightTab(rt)}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium capitalize whitespace-nowrap shrink-0 ${
                    rightTab === rt
                      ? 'bg-[#1D2330] text-emerald-400'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {rt}
                </button>
              ))}
            </div>

            <div className="p-3 overflow-y-auto flex-1 text-xs">
              {!selectedClip ? (
                <div className="py-12 text-center text-slate-400">
                  Select any clip on the timeline below to inspect Transform, Color, Keyframes, Text, or Audio properties.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="pb-2 border-b border-[#222734]">
                    <div className="font-semibold text-white truncate">{selectedClip.label}</div>
                    <div className="text-[11px] text-slate-400 font-mono-tabular mt-0.5">
                      Start {selectedClip.startSec.toFixed(1)}s · Dur {selectedClip.durationSec.toFixed(1)}s
                    </div>
                  </div>

                  {rightTab === 'transform' && (
                    <div className="flex flex-col gap-2.5">
                      <div>
                        <div className="flex justify-between text-slate-400 mb-1">
                          <span>Scale</span>
                          <span className="font-mono-tabular">{selectedClip.transform.scale.toFixed(2)}x</span>
                        </div>
                        <input
                          type="range"
                          min={0.3}
                          max={2.5}
                          step={0.05}
                          value={selectedClip.transform.scale}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({
                              ...c,
                              transform: { ...c.transform, scale: Number(e.target.value) },
                            }))
                          }
                          className="w-full accent-emerald-500"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-slate-400 mb-1">
                          <span>Position X</span>
                          <span className="font-mono-tabular">{selectedClip.transform.x}%</span>
                        </div>
                        <input
                          type="range"
                          min={-50}
                          max={50}
                          step={1}
                          value={selectedClip.transform.x}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({
                              ...c,
                              transform: { ...c.transform, x: Number(e.target.value) },
                            }))
                          }
                          className="w-full accent-emerald-500"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-slate-400 mb-1">
                          <span>Position Y</span>
                          <span className="font-mono-tabular">{selectedClip.transform.y}%</span>
                        </div>
                        <input
                          type="range"
                          min={-50}
                          max={50}
                          step={1}
                          value={selectedClip.transform.y}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({
                              ...c,
                              transform: { ...c.transform, y: Number(e.target.value) },
                            }))
                          }
                          className="w-full accent-emerald-500"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-slate-400 mb-1">
                          <span>Rotation</span>
                          <span className="font-mono-tabular">{selectedClip.transform.rotation}°</span>
                        </div>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={1}
                          value={selectedClip.transform.rotation}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({
                              ...c,
                              transform: { ...c.transform, rotation: Number(e.target.value) },
                            }))
                          }
                          className="w-full accent-emerald-500"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-slate-400 mb-1">
                          <span>Opacity</span>
                          <span className="font-mono-tabular">{Math.round(selectedClip.opacity * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={selectedClip.opacity}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({ ...c, opacity: Number(e.target.value) }))
                          }
                          className="w-full accent-emerald-500"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-slate-400 mb-1">
                          <span>Speed</span>
                          <span className="font-mono-tabular">{selectedClip.speed}x</span>
                        </div>
                        <input
                          type="range"
                          min={0.25}
                          max={3}
                          step={0.25}
                          value={selectedClip.speed}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({ ...c, speed: Number(e.target.value) }))
                          }
                          className="w-full accent-emerald-500"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-400 mb-1">Speed Curve</label>
                        <select
                          value={selectedClip.speedCurve || 'constant'}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({
                              ...c,
                              speedCurve: e.target.value as SpeedCurveMode,
                            }))
                          }
                          className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-1.5 text-white"
                        >
                          <option value="constant">Constant Speed</option>
                          <option value="ramp_in">Ramp In (Slow → Fast)</option>
                          <option value="ramp_out">Ramp Out (Fast → Slow)</option>
                          <option value="pulse">Beat Pulse Curve</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-slate-400 mb-1">Motion Preset</label>
                        <select
                          value={selectedClip.motionPreset}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({
                              ...c,
                              motionPreset: e.target.value as MotionPreset,
                            }))
                          }
                          className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-1.5 text-white"
                        >
                          <option value="ken_burns_in">Ken Burns In</option>
                          <option value="ken_burns_out">Ken Burns Out</option>
                          <option value="pan_left">Pan Left</option>
                          <option value="pan_right">Pan Right</option>
                          <option value="tilt_up">Tilt Up</option>
                          <option value="orbit_3d">3D Orbit</option>
                          <option value="pulse_beat">Pulse Beat</option>
                          <option value="static">Static</option>
                        </select>
                      </div>

                      <div className="pt-2 border-t border-[#222734]">
                        <div className="text-[11px] font-medium text-emerald-400 mb-1.5">
                          Smart Reframe Focus (9:16 / 1:1)
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <div className="flex justify-between text-[11px] text-slate-400">
                              <span>Focus X</span>
                              <span className="font-mono-tabular">{selectedClip.effects.subjectFocusX ?? 50}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={selectedClip.effects.subjectFocusX ?? 50}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({
                                  ...c,
                                  effects: { ...c.effects, subjectFocusX: Number(e.target.value) },
                                }))
                              }
                              className="w-full accent-emerald-500"
                            />
                          </div>
                          <div>
                            <div className="flex justify-between text-[11px] text-slate-400">
                              <span>Focus Y</span>
                              <span className="font-mono-tabular">{selectedClip.effects.subjectFocusY ?? 45}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={selectedClip.effects.subjectFocusY ?? 45}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({
                                  ...c,
                                  effects: { ...c.effects, subjectFocusY: Number(e.target.value) },
                                }))
                              }
                              className="w-full accent-emerald-500"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => updateSelectedClip((c) => ({ ...c, flipH: !c.flipH }))}
                          className={`flex-1 py-1.5 rounded-lg border ${
                            selectedClip.flipH
                              ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                              : 'bg-[#0B0D11] border-[#252B3B] text-slate-300'
                          }`}
                        >
                          Flip H
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSelectedClip((c) => ({ ...c, flipV: !c.flipV }))}
                          className={`flex-1 py-1.5 rounded-lg border ${
                            selectedClip.flipV
                              ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                              : 'bg-[#0B0D11] border-[#252B3B] text-slate-300'
                          }`}
                        >
                          Flip V
                        </button>
                      </div>
                    </div>
                  )}

                  {rightTab === 'color' && (
                    <div className="flex flex-col gap-3">
                      {(
                        [
                          { key: 'brightness', label: 'Brightness', min: -50, max: 50 },
                          { key: 'contrast', label: 'Contrast', min: -50, max: 50 },
                          { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
                          { key: 'temperature', label: 'Temperature', min: -50, max: 50 },
                          { key: 'vignette', label: 'Vignette', min: 0, max: 100 },
                          { key: 'blur', label: 'Blur', min: 0, max: 20 },
                        ] as const
                      ).map((ctrl) => (
                        <div key={ctrl.key}>
                          <div className="flex justify-between text-slate-400 mb-1">
                            <span>{ctrl.label}</span>
                            <span className="font-mono-tabular">{selectedClip.effects[ctrl.key]}</span>
                          </div>
                          <input
                            type="range"
                            min={ctrl.min}
                            max={ctrl.max}
                            step={1}
                            value={selectedClip.effects[ctrl.key]}
                            onChange={(e) =>
                              updateSelectedClip((c) => ({
                                ...c,
                                effects: { ...c.effects, [ctrl.key]: Number(e.target.value) },
                              }))
                            }
                            className="w-full accent-emerald-500"
                          />
                        </div>
                      ))}

                      {/* Chroma Key Green/Blue Screen */}
                      <div className="pt-2.5 border-t border-[#222734] flex flex-col gap-2">
                        <label className="flex items-center justify-between text-slate-200 cursor-pointer">
                          <span className="font-medium">Chroma Key (Keyout)</span>
                          <input
                            type="checkbox"
                            checked={Boolean(selectedClip.effects.chromaKeyEnabled)}
                            onChange={(e) =>
                              updateSelectedClip((c) => ({
                                ...c,
                                effects: {
                                  ...c.effects,
                                  chromaKeyEnabled: e.target.checked,
                                  chromaKeyColor: c.effects.chromaKeyColor || '#00B140',
                                  chromaKeyTolerance: c.effects.chromaKeyTolerance ?? 58,
                                },
                              }))
                            }
                            className="accent-emerald-500"
                          />
                        </label>
                        {selectedClip.effects.chromaKeyEnabled && (
                          <div className="flex flex-col gap-2 bg-[#0B0D11] p-2 rounded-lg border border-[#222734]">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400">Key Color</span>
                              <input
                                type="color"
                                value={selectedClip.effects.chromaKeyColor || '#00B140'}
                                onChange={(e) =>
                                  updateSelectedClip((c) => ({
                                    ...c,
                                    effects: { ...c.effects, chromaKeyColor: e.target.value },
                                  }))
                                }
                                className="w-10 h-6 bg-transparent border border-[#252B3B] rounded"
                              />
                            </div>
                            <div>
                              <div className="flex justify-between text-slate-400 mb-0.5">
                                <span>Tolerance</span>
                                <span className="font-mono-tabular">
                                  {selectedClip.effects.chromaKeyTolerance ?? 58}
                                </span>
                              </div>
                              <input
                                type="range"
                                min={15}
                                max={140}
                                value={selectedClip.effects.chromaKeyTolerance ?? 58}
                                onChange={(e) =>
                                  updateSelectedClip((c) => ({
                                    ...c,
                                    effects: { ...c.effects, chromaKeyTolerance: Number(e.target.value) },
                                  }))
                                }
                                className="w-full accent-emerald-500"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Custom .cube 3D LUT Importer */}
                      <div className="pt-2.5 border-t border-[#222734] flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-200">3D LUT (.cube)</span>
                          {selectedClip.effects.lutName && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedClip((c) => ({
                                  ...c,
                                  effects: {
                                    ...c.effects,
                                    lutName: undefined,
                                    lutSize: undefined,
                                    lutData: undefined,
                                  },
                                }))
                              }
                              className="text-[11px] text-rose-400 hover:text-rose-300"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => lutInputRef.current?.click()}
                          className="py-1.5 px-2.5 rounded-lg bg-[#0B0D11] border border-[#252B3B] hover:border-emerald-500 text-emerald-400 font-medium text-left truncate"
                        >
                          {selectedClip.effects.lutName
                            ? `LUT: ${selectedClip.effects.lutName}`
                            : '+ Load .cube LUT File'}
                        </button>
                        <input
                          ref={lutInputRef}
                          type="file"
                          accept=".cube"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            setLutError(null);
                            try {
                              const parsed = parseCubeLUT(await f.text());
                              updateSelectedClip((c) => ({
                                ...c,
                                effects: {
                                  ...c.effects,
                                  lutName: parsed.title || f.name,
                                  lutSize: parsed.size,
                                  lutData: parsed.data,
                                  lutIntensity: 100,
                                },
                              }));
                            } catch (err: unknown) {
                              setLutError(err instanceof Error ? err.message : 'Invalid LUT file.');
                            }
                          }}
                        />
                        {lutError && <div className="text-[11px] text-rose-400">{lutError}</div>}
                        {selectedClip.effects.lutData && (
                          <div>
                            <div className="flex justify-between text-slate-400 mb-0.5">
                              <span>LUT Intensity</span>
                              <span className="font-mono-tabular">
                                {selectedClip.effects.lutIntensity ?? 100}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={selectedClip.effects.lutIntensity ?? 100}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({
                                  ...c,
                                  effects: { ...c.effects, lutIntensity: Number(e.target.value) },
                                }))
                              }
                              className="w-full accent-emerald-500"
                            />
                          </div>
                        )}
                      </div>

                      {/* AI Subject Cutout + WebGL2 Engine Status */}
                      <div className="pt-2.5 border-t border-[#222734] flex flex-col gap-2">
                        <label className="flex items-center justify-between text-slate-200 cursor-pointer">
                          <span className="font-medium">AI Subject Background Cutout</span>
                          <input
                            type="checkbox"
                            checked={Boolean(selectedClip.effects.aiBackgroundRemove)}
                            onChange={(e) =>
                              updateSelectedClip((c) => ({
                                ...c,
                                effects: { ...c.effects, aiBackgroundRemove: e.target.checked },
                              }))
                            }
                            className="accent-emerald-500"
                          />
                        </label>
                        <div className="text-[11px] text-slate-500">
                          Pipeline: {isWebGL2FxSupported() ? 'WebGL2 GPU Shader' : 'Canvas 2D Pixel Fallback'}
                        </div>
                      </div>
                    </div>
                  )}

                  {rightTab === 'keyframes' && (
                    <div className="flex flex-col gap-3">
                      <p className="text-slate-400 leading-relaxed">
                        Set animation keyframes with cubic-bezier easing at the current playhead offset.
                      </p>

                      <div>
                        <label className="block text-slate-400 mb-1">Easing Curve</label>
                        <select
                          value={newKeyframeEasing}
                          onChange={(e) => setNewKeyframeEasing(e.target.value as KeyframeEasing)}
                          className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-1.5 text-white"
                        >
                          <option value="linear">Linear</option>
                          <option value="ease-in">Ease In (Cubic)</option>
                          <option value="ease-out">Ease Out (Cubic)</option>
                          <option value="ease-in-out">Ease In-Out (Smooth)</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const offset = Math.max(
                            0,
                            Math.min(selectedClip.durationSec, currentTime - selectedClip.startSec)
                          );
                          updateSelectedClip((c) => ({
                            ...c,
                            keyframes: [
                              ...c.keyframes,
                              {
                                id: `kf_${Date.now()}`,
                                timeOffsetSec: Number(offset.toFixed(2)),
                                x: c.transform.x,
                                y: c.transform.y,
                                scale: c.transform.scale,
                                rotation: c.transform.rotation,
                                opacity: c.opacity,
                                easing: newKeyframeEasing,
                              },
                            ],
                          }));
                        }}
                        className="py-2 px-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg"
                      >
                        + Add Keyframe at Playhead
                      </button>

                      {selectedClip.keyframes.length > 0 && (
                        <div className="divide-y divide-[#222734] border border-[#222734] rounded-lg">
                          {selectedClip.keyframes.map((kf) => (
                            <div key={kf.id} className="p-2 flex items-center justify-between gap-2">
                              <span className="font-mono-tabular text-slate-300">
                                @{kf.timeOffsetSec}s · {kf.scale}x · {kf.easing || 'linear'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateSelectedClip((c) => ({
                                    ...c,
                                    keyframes: c.keyframes.filter((x) => x.id !== kf.id),
                                  }))
                                }
                                className="text-rose-400 hover:text-rose-300"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {rightTab === 'text' && (
                    <div className="flex flex-col gap-2.5">
                      {!selectedClip.textConfig ? (
                        <div className="text-slate-400">
                          Select a Text clip on Track T1 or add one from the Left Panel.
                        </div>
                      ) : (
                        <>
                          <div>
                            <label className="block text-slate-400 mb-1">Text Content</label>
                            <input
                              type="text"
                              value={selectedClip.textConfig.text}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({
                                  ...c,
                                  label: e.target.value,
                                  textConfig: { ...c.textConfig!, text: e.target.value },
                                }))
                              }
                              className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-1.5 text-white"
                            />
                          </div>

                          <div>
                            <label className="block text-slate-400 mb-1">Font (EN / বাংলা)</label>
                            <select
                              value={selectedClip.textConfig.fontFamily}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({
                                  ...c,
                                  textConfig: { ...c.textConfig!, fontFamily: e.target.value },
                                }))
                              }
                              className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-1.5 text-white"
                            >
                              <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                              <option value="DM Sans">DM Sans</option>
                              <option value="Noto Sans Bengali">Noto Sans Bengali (বাংলা)</option>
                              <option value="Hind Siliguri">Hind Siliguri (বাংলা)</option>
                              <option value="JetBrains Mono">JetBrains Mono</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-slate-400 mb-1">Animation</label>
                            <select
                              value={selectedClip.textConfig.animation}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({
                                  ...c,
                                  textConfig: {
                                    ...c.textConfig!,
                                    animation: e.target.value as TextAnimation,
                                  },
                                }))
                              }
                              className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-1.5 text-white"
                            >
                              <option value="fade_up">Fade Up</option>
                              <option value="cinematic_tracking">Cinematic Tracking</option>
                              <option value="scale_pop">Scale Pop</option>
                              <option value="slide_in">Slide In</option>
                              <option value="typewriter">Typewriter</option>
                              <option value="neon_glow">Neon Glow</option>
                              <option value="lower_third">Lower Third</option>
                            </select>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-slate-400 mb-1">Color</label>
                              <input
                                type="color"
                                value={selectedClip.textConfig.color}
                                onChange={(e) =>
                                  updateSelectedClip((c) => ({
                                    ...c,
                                    textConfig: { ...c.textConfig!, color: e.target.value },
                                  }))
                                }
                                className="w-full h-8 rounded bg-[#0B0D11] border border-[#252B3B]"
                              />
                            </div>
                            <div>
                              <label className="block text-slate-400 mb-1">Size</label>
                              <input
                                type="number"
                                min={16}
                                max={120}
                                value={selectedClip.textConfig.fontSize}
                                onChange={(e) =>
                                  updateSelectedClip((c) => ({
                                    ...c,
                                    textConfig: {
                                      ...c.textConfig!,
                                      fontSize: Number(e.target.value),
                                    },
                                  }))
                                }
                                className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2 py-1.5 text-white"
                              />
                            </div>
                          </div>

                          <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedClip.textConfig.gradientEnabled}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({
                                  ...c,
                                  textConfig: {
                                    ...c.textConfig!,
                                    gradientEnabled: e.target.checked,
                                  },
                                }))
                              }
                              className="accent-emerald-500"
                            />
                            <span>Gradient Text Fill</span>
                          </label>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <label className="flex items-center gap-2 text-emerald-400 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedClip.textConfig.karaoke)}
                                onChange={(e) =>
                                  updateSelectedClip((c) => ({
                                    ...c,
                                    textConfig: {
                                      ...c.textConfig!,
                                      karaoke: e.target.checked,
                                      highlightColor: c.textConfig?.highlightColor || '#10B981',
                                    },
                                  }))
                                }
                                className="accent-emerald-500"
                              />
                              <span>Word-by-Word Karaoke</span>
                            </label>
                            {selectedClip.textConfig.karaoke && (
                              <input
                                type="color"
                                value={selectedClip.textConfig.highlightColor || '#10B981'}
                                onChange={(e) =>
                                  updateSelectedClip((c) => ({
                                    ...c,
                                    textConfig: { ...c.textConfig!, highlightColor: e.target.value },
                                  }))
                                }
                                className="w-8 h-6 rounded bg-[#0B0D11] border border-[#252B3B]"
                              />
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {rightTab === 'audio' && (
                    <div className="flex flex-col gap-2.5">
                      <div>
                        <div className="flex justify-between text-slate-400 mb-1">
                          <span>Clip Volume</span>
                          <span className="font-mono-tabular">{Math.round(selectedClip.volume * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1.5}
                          step={0.05}
                          value={selectedClip.volume}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({ ...c, volume: Number(e.target.value) }))
                          }
                          className="w-full accent-emerald-500"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-slate-400 mb-1">
                          <span>Fade In</span>
                          <span className="font-mono-tabular">{selectedClip.fadeInSec}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.1}
                          value={selectedClip.fadeInSec}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({ ...c, fadeInSec: Number(e.target.value) }))
                          }
                          className="w-full accent-emerald-500"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-slate-400 mb-1">
                          <span>Fade Out</span>
                          <span className="font-mono-tabular">{selectedClip.fadeOutSec}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.1}
                          value={selectedClip.fadeOutSec}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({ ...c, fadeOutSec: Number(e.target.value) }))
                          }
                          className="w-full accent-emerald-500"
                        />
                      </div>

                      {/* Parametric 3-Band EQ */}
                      <div className="pt-2 border-t border-[#222734] flex flex-col gap-2">
                        <label className="block text-slate-300 font-medium">Parametric 3-Band EQ</label>
                        <select
                          value={selectedClip.eqPreset || 'flat'}
                          onChange={(e) => {
                            const preset = e.target.value as EQPresetType;
                            const gains = getEQPresetGains(preset);
                            updateSelectedClip((c) => ({
                              ...c,
                              eqPreset: preset,
                              eqGainLow: gains.low,
                              eqGainMid: gains.mid,
                              eqGainHigh: gains.high,
                            }));
                          }}
                          className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-1.5 text-white"
                        >
                          <option value="flat">Flat (Default)</option>
                          <option value="voice_clarity">Voice Clarity (+Presence)</option>
                          <option value="bass_boost">Bass Boost (+Low Punch)</option>
                          <option value="cinema_warm">Cinema Warm (-Harsh Highs)</option>
                        </select>
                        <div className="grid grid-cols-3 gap-2 text-[11px]">
                          <div>
                            <div className="text-slate-400">Low {selectedClip.eqGainLow ?? 0}dB</div>
                            <input
                              type="range"
                              min={-12}
                              max={12}
                              step={1}
                              value={selectedClip.eqGainLow ?? 0}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({ ...c, eqGainLow: Number(e.target.value) }))
                              }
                              className="w-full accent-emerald-500"
                            />
                          </div>
                          <div>
                            <div className="text-slate-400">Mid {selectedClip.eqGainMid ?? 0}dB</div>
                            <input
                              type="range"
                              min={-12}
                              max={12}
                              step={1}
                              value={selectedClip.eqGainMid ?? 0}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({ ...c, eqGainMid: Number(e.target.value) }))
                              }
                              className="w-full accent-emerald-500"
                            />
                          </div>
                          <div>
                            <div className="text-slate-400">High {selectedClip.eqGainHigh ?? 0}dB</div>
                            <input
                              type="range"
                              min={-12}
                              max={12}
                              step={1}
                              value={selectedClip.eqGainHigh ?? 0}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({ ...c, eqGainHigh: Number(e.target.value) }))
                              }
                              className="w-full accent-emerald-500"
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => updateSelectedClip((c) => ({ ...c, muted: !c.muted }))}
                        className="py-2 rounded-lg bg-[#0B0D11] border border-[#252B3B] text-slate-200"
                      >
                        {selectedClip.muted ? 'Unmute Clip' : 'Mute Clip'}
                      </button>

                      <label className="flex items-center justify-between gap-2 pt-2 border-t border-[#222734] text-slate-300 cursor-pointer">
                        <span>Auto-Duck Music Under Voice/SFX</span>
                        <input
                          type="checkbox"
                          checked={project.autoConfig?.autoDuckMusic !== false}
                          onChange={(e) =>
                            onUpdateProject((prev) => ({
                              ...prev,
                              autoConfig: { ...prev.autoConfig, autoDuckMusic: e.target.checked },
                              updatedAt: Date.now(),
                            }))
                          }
                          className="accent-emerald-500"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Panel: Multi-Track NLE Timeline */}
      <div className="bg-[#13161D] border border-[#222734] rounded-xl overflow-hidden flex flex-col">
        {/* Timeline Header Bar */}
        <div className="px-3.5 py-2 bg-[#0E1117] border-b border-[#222734] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-white">Timeline</span>
            <span className="font-mono-tabular text-xs text-emerald-400">
              {formatTimecode(currentTime)}
            </span>
            <span className="hidden xl:inline text-[11px] text-slate-500">
              Space Play · S Split · Shift+Click Multi · Ctrl+C/V Copy/Paste · Del Remove
            </span>
          </div>

          {selectedClip && (
            <div className="hidden md:flex items-center gap-2 text-xs">
              <span className="text-slate-400">Trim:</span>
              <button
                type="button"
                onClick={() =>
                  updateSelectedClip((c) => ({
                    ...c,
                    durationSec: Math.max(0.5, Number((c.durationSec - 0.5).toFixed(2))),
                  }))
                }
                className="px-2 py-0.5 bg-[#1B202C] rounded text-slate-200 hover:bg-[#252D3D]"
              >
                -0.5s
              </button>
              <span className="font-mono-tabular text-white">
                {selectedClip.durationSec.toFixed(1)}s
              </span>
              <button
                type="button"
                onClick={() =>
                  updateSelectedClip((c) => ({
                    ...c,
                    durationSec: Number((c.durationSec + 0.5).toFixed(2)),
                  }))
                }
                className="px-2 py-0.5 bg-[#1B202C] rounded text-slate-200 hover:bg-[#252D3D]"
              >
                +0.5s
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSnapEnabled((v) => !v)}
              title="Toggle Magnetic Snap to Playhead & Clips"
              className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 ${
                snapEnabled
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Magnet className="w-3 h-3" />
              <span className="hidden sm:inline">Snap</span>
            </button>
            <button
              type="button"
              onClick={() => setPxPerSec((z) => Math.max(20, z - 12))}
              className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-[#1E2430]"
              title="Zoom Out Timeline"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              aria-label="Timeline Zoom"
              min={20}
              max={110}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              className="w-20 accent-emerald-500"
            />
            <button
              type="button"
              onClick={() => setPxPerSec((z) => Math.min(110, z + 12))}
              className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-[#1E2430]"
              title="Zoom In Timeline"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Tracks + Clips Grid */}
        <div className="flex overflow-x-auto">
          {/* Sticky Track Headers */}
          <div className="w-44 sm:w-52 shrink-0 bg-[#101319] border-r border-[#222734] z-10 sticky left-0">
            <div className="h-7 border-b border-[#222734] px-2.5 flex items-center justify-between text-[11px] text-slate-500">
              <span>Tracks</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleAddTrack('video')}
                  title="Add Video Track"
                  className="px-1.5 py-0.5 rounded bg-[#1B212E] hover:text-emerald-400 text-[10px] text-slate-300"
                >
                  +V
                </button>
                <button
                  type="button"
                  onClick={() => handleAddTrack('audio')}
                  title="Add Audio Track"
                  className="px-1.5 py-0.5 rounded bg-[#1B212E] hover:text-emerald-400 text-[10px] text-slate-300"
                >
                  +A
                </button>
                <button
                  type="button"
                  onClick={() => handleAddTrack('text')}
                  title="Add Text Track"
                  className="px-1.5 py-0.5 rounded bg-[#1B212E] hover:text-emerald-400 text-[10px] text-slate-300"
                >
                  +T
                </button>
              </div>
            </div>
            {project.tracks.map((tr, trIdx) => (
              <div
                key={tr.id}
                className="h-14 px-2 border-b border-[#1C212C] flex items-center justify-between gap-1"
              >
                <span className="text-[11px] font-medium text-slate-300 truncate">{tr.name}</span>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={trIdx === 0}
                    onClick={() => handleMoveTrack(tr.id, -1)}
                    className="p-0.5 text-slate-500 hover:text-white disabled:opacity-25"
                    title="Move Track Up"
                  >
                    <ChevronUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={trIdx === project.tracks.length - 1}
                    onClick={() => handleMoveTrack(tr.id, 1)}
                    className="p-0.5 text-slate-500 hover:text-white disabled:opacity-25"
                    title="Move Track Down"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleTrackProp(tr.id, 'visible')}
                    className="p-0.5 text-slate-400 hover:text-white"
                    title="Toggle Visibility"
                  >
                    {tr.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-rose-400" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleTrackProp(tr.id, 'muted')}
                    className="p-0.5 text-slate-400 hover:text-white"
                    title="Toggle Mute"
                  >
                    {tr.muted ? <VolumeX className="w-3 h-3 text-rose-400" /> : <Volume2 className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleTrackProp(tr.id, 'locked')}
                    className="p-0.5 text-slate-400 hover:text-white"
                    title="Toggle Lock"
                  >
                    {tr.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Scrollable Time Ruler + Track Lanes */}
          <div className="relative flex-1 bg-[#0B0D11]" style={{ minWidth: timelineWidthPx }}>
            {/* Time Ruler (clickable to scrub) */}
            <div
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = e.clientX - rect.left;
                onTimeChange(Math.max(0, Math.min(project.durationSec, x / pxPerSec)));
              }}
              className="h-7 border-b border-[#222734] relative cursor-pointer select-none"
            >
              {Array.from({ length: Math.ceil(project.durationSec + 6) }).map((_, sec) => (
                <div
                  key={sec}
                  style={{ left: sec * pxPerSec }}
                  className="absolute top-0 bottom-0 border-l border-[#222734] pl-1 text-[10px] font-mono-tabular text-slate-500 flex items-center"
                >
                  {sec % 2 === 0 ? `${sec}s` : ''}
                </div>
              ))}
            </div>

            {/* Track Lanes */}
            {project.tracks.map((tr) => {
              const laneClips = project.clips.filter((c) => c.trackId === tr.id);
              return (
                <div key={tr.id} className="h-14 border-b border-[#1A1F2A] relative">
                  {laneClips.map((clip) => {
                    const isSelected = clip.id === selectedClipId || selectedClipIds.includes(clip.id);
                    const leftPx = clip.startSec * pxPerSec;
                    const widthPx = Math.max(28, clip.durationSec * pxPerSec);
                    const colorClass =
                      clip.type === 'audio'
                        ? 'bg-emerald-950/75 border-emerald-500/50 text-emerald-200'
                        : clip.type === 'text'
                          ? 'bg-indigo-950/75 border-indigo-500/50 text-indigo-200'
                          : clip.type === 'overlay'
                            ? 'bg-amber-950/75 border-amber-500/50 text-amber-200'
                            : 'bg-[#1B2333] border-[#38445E] text-white';

                    const mediaItem = clip.mediaId ? mediaMap.get(clip.mediaId) : undefined;
                    const mediaThumb = mediaItem?.thumbnailUrl;
                    const audioBars =
                      clip.type === 'audio'
                        ? (clip.audioTrackId
                            ? [...BUILTIN_MUSIC_TRACKS, ...BUILTIN_SFX_TRACKS].find(
                                (t) => t.id === clip.audioTrackId
                              )?.waveform
                            : mediaItem?.waveform) || [
                            0.35, 0.72, 0.5, 0.9, 0.42, 0.68, 0.85, 0.3, 0.75, 0.58, 0.92, 0.45,
                            0.65, 0.8, 0.4, 0.7,
                          ]
                        : null;

                    return (
                      <div
                        key={clip.id}
                        role="button"
                        tabIndex={0}
                        onPointerDown={(e) => {
                          if (tr.locked) return;
                          e.stopPropagation();
                          toggleClipSelection(clip.id, e.shiftKey);
                          if (clip.type === 'text') setRightTab('text');
                          else if (clip.type === 'audio') setRightTab('audio');
                          dragRef.current = {
                            mode: 'move',
                            clipId: clip.id,
                            trackId: tr.id,
                            startClientX: e.clientX,
                            origStartSec: clip.startSec,
                            origDurationSec: clip.durationSec,
                            origTrimStartSec: clip.trimStartSec,
                            recordedUndo: false,
                          };
                        }}
                        style={{ left: leftPx, width: widthPx }}
                        className={`group absolute top-1.5 bottom-1.5 rounded-md border px-2 flex items-center gap-1.5 overflow-hidden text-left select-none ${
                          tr.locked ? 'cursor-not-allowed opacity-70' : 'cursor-grab active:cursor-grabbing'
                        } ${colorClass} ${
                          isSelected ? 'ring-2 ring-emerald-400 z-10' : 'hover:brightness-110'
                        }`}
                      >
                        {/* Left Edge Trim Handle */}
                        {!tr.locked && (
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              setSelectedClipId(clip.id);
                              dragRef.current = {
                                mode: 'trim_left',
                                clipId: clip.id,
                                trackId: tr.id,
                                startClientX: e.clientX,
                                origStartSec: clip.startSec,
                                origDurationSec: clip.durationSec,
                                origTrimStartSec: clip.trimStartSec,
                                recordedUndo: false,
                              };
                            }}
                            title="Drag to trim clip start"
                            className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-emerald-400/60 z-20"
                          />
                        )}

                        {/* Live Audio Waveform Bars */}
                        {audioBars && (
                          <div className="absolute inset-0 px-2 flex items-end gap-[2px] opacity-35 pointer-events-none">
                            {audioBars.map((amp, bi) => (
                              <span
                                key={bi}
                                style={{ height: `${Math.max(14, Math.round(amp * 82))}%` }}
                                className="flex-1 bg-emerald-400 rounded-t-[1px]"
                              />
                            ))}
                          </div>
                        )}

                        {mediaThumb && (
                          <img
                            src={mediaThumb}
                            alt=""
                            draggable={false}
                            className="w-7 h-7 rounded-sm object-cover shrink-0 relative z-10"
                          />
                        )}
                        <span className="text-[11px] font-medium truncate relative z-10">
                          {clip.label}
                        </span>

                        {/* Right Edge Trim Handle */}
                        {!tr.locked && (
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              setSelectedClipId(clip.id);
                              dragRef.current = {
                                mode: 'trim_right',
                                clipId: clip.id,
                                trackId: tr.id,
                                startClientX: e.clientX,
                                origStartSec: clip.startSec,
                                origDurationSec: clip.durationSec,
                                origTrimStartSec: clip.trimStartSec,
                                recordedUndo: false,
                              };
                            }}
                            title="Drag to trim clip end"
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-emerald-400/60 z-20"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Playhead Indicator */}
            <div
              style={{ left: currentTime * pxPerSec }}
              className="absolute top-0 bottom-0 w-0.5 bg-emerald-400 pointer-events-none z-20"
            >
              <div className="w-3 h-3 -ml-[5px] bg-emerald-400 rounded-b-sm" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
