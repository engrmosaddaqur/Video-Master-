import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Crop,
  Eye,
  EyeOff,
  Flag,
  Gauge,
  Layers,
  Lock,
  Music,
  Redo2,
  Scissors,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AspectRatio,
  MediaItem,
  OverlayKind,
  ProjectData,
  ProjectMarker,
  TextAnimation,
  TimelineClip,
  TransitionType,
  VideoTemplate,
} from '../../types/studio';
import { OVERLAY_FX_CATALOG, TEMPLATE_LIBRARY, TRANSITION_CATALOG } from '../../data/templates';
import { BUILTIN_MUSIC_TRACKS, BUILTIN_SFX_TRACKS } from '../../data/audioLibrary';
import {
  captureCanvasThumbnail,
  createDefaultEffects,
  getAspectDimensions,
  getCachedImage,
  getCachedVideo,
  splitClipAtTime,
} from '../../engine/compositor';
import {
  expandLinkedClipIds,
  formatYouTubeChapters,
  moveClipsWithLinkedGroup,
  rippleDeleteClips,
} from '../../engine/timelineMath';
import { applyAutoFocusToEffects, detectSubjectFocusFromSource } from '../../engine/smartVision';
import { isWebGL2FxSupported } from '../../engine/webglFx';
import { StudioLang } from '../../i18n/translations';
import { VideoPreviewCanvas } from '../VideoPreviewCanvas';
import { EditorStatusBar } from '../editor/EditorStatusBar';
import { EditorAudioMixerPalette, MixerPaletteTab } from '../editor/EditorAudioMixerPalette';
import { EditorLiveCommands, EditorLiveState, StudioSidebarTab } from './StudioMenuBar';
import { ReferenceStudioSidebar } from './ReferenceStudioSidebar';
import {
  BACKGROUND_PRESETS,
  ReferenceMediaHomePanel,
  ReferenceTemplatesGridPanel,
} from './ReferenceBrowserPanels';
import { ReferencePropertiesPalette } from './ReferencePropertiesPalette';
import { ReferenceExportPanel } from './ReferenceExportPanel';

const STICKER_EMOJIS = ['🔥', '✨', '🚀', '🎬', '❤️', '⚡', '🎉', '💯', '⭐', '🎵', '👑', '🌟'];

function formatRulerHMS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

interface ReferenceStudioWorkbenchProps {
  project: ProjectData;
  recentProjects: ProjectData[];
  mediaLibrary: MediaItem[];
  mediaMap: Map<string, MediaItem>;
  currentTime: number;
  isPlaying: boolean;
  canUndo: boolean;
  canRedo: boolean;
  ffmpegAvailable: boolean;
  beatMarkersSec?: number[];
  lang: StudioLang;
  initialSidebarTab?: StudioSidebarTab;
  requestedSidebarTab?: { tab: StudioSidebarTab; seq: number } | null;
  onUndo: () => void;
  onRedo: () => void;
  onTimeChange: (t: number) => void;
  onPlayingChange: (p: boolean) => void;
  onUpdateProject: (updater: (prev: ProjectData) => ProjectData, recordHistory?: boolean) => void;
  onImportFiles: (files: FileList | File[]) => Promise<MediaItem[]>;
  onApplyTemplate: (tpl: VideoTemplate) => void;
  onOpenProject: (proj: ProjectData) => void;
  onNewProject: () => void;
  onQuickCreate: (preset: 'slideshow' | 'montage' | 'social') => void;
  onOpenTemplatesPage: () => void;
  onOpenProjectsPage: () => void;
  onBeatSyncTimeline?: () => Promise<{ bpm: number; cuts: number }>;
  onRegisterCommands?: (cmds: EditorLiveCommands | null) => void;
  onLiveStateChange?: (state: EditorLiveState) => void;
  onOpenExport: () => void;
  onToast: (msg: string) => void;
}

export const ReferenceStudioWorkbench: React.FC<ReferenceStudioWorkbenchProps> = ({
  project,
  recentProjects,
  mediaLibrary,
  mediaMap,
  currentTime,
  isPlaying,
  canUndo,
  canRedo,
  ffmpegAvailable,
  beatMarkersSec = [],
  lang,
  initialSidebarTab = 'media',
  requestedSidebarTab,
  onUndo,
  onRedo,
  onTimeChange,
  onPlayingChange,
  onUpdateProject,
  onImportFiles,
  onApplyTemplate,
  onOpenProject,
  onNewProject,
  onQuickCreate,
  onOpenTemplatesPage,
  onOpenProjectsPage,
  onBeatSyncTimeline,
  onRegisterCommands,
  onLiveStateChange,
  onOpenExport,
  onToast,
}) => {
  const [sidebarTab, setSidebarTab] = useState<StudioSidebarTab>(initialSidebarTab);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    project.clips[0]?.id ?? null
  );
  const [clipboardClips, setClipboardClips] = useState<TimelineClip[]>([]);
  const [pxPerSec, setPxPerSec] = useState(46);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [razorMode, setRazorMode] = useState(false);
  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [showMixerPalette, setShowMixerPalette] = useState(false);
  const [mixerTab, setMixerTab] = useState<MixerPaletteTab>('mixer');
  const [showTimelinePanel, setShowTimelinePanel] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (requestedSidebarTab) {
      setSidebarTab(requestedSidebarTab.tab);
      setShowLeftPanel(true);
    }
  }, [requestedSidebarTab]);

  useEffect(() => {
    setSidebarTab(initialSidebarTab);
  }, [initialSidebarTab]);

  const dragRef = useRef<{
    mode: 'move' | 'trim_left' | 'trim_right';
    clipId: string;
    trackId: string;
    startClientX: number;
    startClientY: number;
    origStartSec: number;
    origDurationSec: number;
    origTrimStartSec: number;
    recordedUndo: boolean;
  } | null>(null);

  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) ?? null,
    [project.clips, selectedClipId]
  );

  const dims = useMemo(() => getAspectDimensions(project.aspectRatio, 720), [project.aspectRatio]);
  const webgl2Available = useMemo(() => isWebGL2FxSupported(), []);
  const webcodecsAvailable = useMemo(
    () => typeof window !== 'undefined' && 'VideoEncoder' in window,
    []
  );

  const updateSelectedClip = (updater: (c: TimelineClip) => TimelineClip) => {
    if (!selectedClipId) return;
    onUpdateProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => (c.id === selectedClipId ? updater(c) : c)),
      updatedAt: Date.now(),
    }));
  };

  // Drag-to-move & edge-trim pointer listeners
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const deltaSec = (e.clientX - drag.startClientX) / pxPerSec;
      const recordNow = !drag.recordedUndo;
      drag.recordedUndo = true;

      onUpdateProject(
        (prev) => {
          const snapPoints = snapEnabled
            ? [
                currentTime,
                ...beatMarkersSec,
                ...prev.clips
                  .filter((c) => c.id !== drag.clipId)
                  .flatMap((c) => [c.startSec, c.startSec + c.durationSec]),
              ]
            : [];

          if (drag.mode === 'move') {
            let nextStart = Math.max(0, drag.origStartSec + deltaSec);
            if (snapEnabled) {
              for (const sp of snapPoints) {
                if (Math.abs(nextStart - sp) < 0.2) {
                  nextStart = sp;
                  break;
                }
              }
            }
            const nextClips = moveClipsWithLinkedGroup(prev.clips, drag.clipId, nextStart, drag.trackId);
            const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
            return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
          }

          const nextClips = prev.clips.map((c) => {
            if (c.id !== drag.clipId) return c;
            if (drag.mode === 'trim_left') {
              const clamped = Math.max(-drag.origStartSec, Math.min(drag.origDurationSec - 0.4, deltaSec));
              return {
                ...c,
                startSec: Number((drag.origStartSec + clamped).toFixed(2)),
                durationSec: Number((drag.origDurationSec - clamped).toFixed(2)),
                trimStartSec: Math.max(0, Number((drag.origTrimStartSec + clamped).toFixed(2))),
              };
            }
            return {
              ...c,
              durationSec: Math.max(0.4, Number((drag.origDurationSec + deltaSec).toFixed(2))),
            };
          });
          const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
          return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
        },
        recordNow
      );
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
  }, [pxPerSec, snapEnabled, currentTime, beatMarkersSec, onUpdateProject]);

  // Core Editing Actions
  const handleSplitAtPlayhead = () => {
    const target = selectedClip || project.clips.find((c) => c.startSec < currentTime && c.startSec + c.durationSec > currentTime);
    if (!target) return;
    onUpdateProject((prev) => {
      const res = splitClipAtTime(prev.clips, target.id, currentTime);
      if (!res.newClipId) return prev;
      setSelectedClipId(res.newClipId);
      return { ...prev, clips: res.clips, updatedAt: Date.now() };
    });
    onToast('Clip split');
  };

  const handleDeleteClip = () => {
    if (!selectedClipId) return;
    onUpdateProject((prev) => {
      const delSet = new Set(expandLinkedClipIds(prev.clips, [selectedClipId]));
      const nextClips = prev.clips.filter((c) => !delSet.has(c.id));
      const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
      return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
    });
    setSelectedClipId(null);
  };

  const handleRippleDelete = () => {
    if (!selectedClipId) return;
    onUpdateProject((prev) => {
      const nextClips = rippleDeleteClips(prev.clips, [selectedClipId]);
      const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
      return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
    });
    setSelectedClipId(null);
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

  const handleFreezeFrame = () => {
    const snap = captureCanvasThumbnail(project, mediaMap, currentTime, 960, 540);
    if (!snap) {
      onToast('No visual frame at playhead');
      return;
    }
    const freezeClip: TimelineClip = {
      id: `clip_freeze_${crypto.randomUUID()}`,
      trackId: 'track_video_main',
      type: 'image',
      label: `Freeze ${formatRulerHMS(currentTime)}`,
      startSec: Number(currentTime.toFixed(2)),
      durationSec: 2,
      trimStartSec: 0,
      speed: 1,
      opacity: 1,
      volume: 0,
      fadeInSec: 0,
      fadeOutSec: 0.1,
      muted: false,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      flipH: false,
      flipV: false,
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      transitionIn: 'crossfade',
      transitionDurationSec: 0,
      motionPreset: 'static',
      effects: createDefaultEffects('natural'),
      freezeFrameUrl: snap,
      keyframes: [],
    };
    onUpdateProject((prev) => {
      const nextClips = [...prev.clips, freezeClip];
      const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
      return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
    });
    setSelectedClipId(freezeClip.id);
    onToast('Snapshot added (2s)');
  };

  const handleAddMarker = () => {
    const mk: ProjectMarker = {
      id: `mk_${crypto.randomUUID()}`,
      timeSec: Number(currentTime.toFixed(2)),
      label: `Marker ${(project.markers?.length || 0) + 1}`,
      color: '#F59E0B',
    };
    onUpdateProject((prev) => ({
      ...prev,
      markers: [...(prev.markers || []), mk].sort((a, b) => a.timeSec - b.timeSec),
      updatedAt: Date.now(),
    }));
    onToast(`Marker at ${formatRulerHMS(currentTime)}`);
  };

  const handleExportChapters = () => {
    const markers = project.markers || [];
    if (markers.length === 0) return;
    const blob = new Blob([formatYouTubeChapters(markers)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/\s+/g, '_')}_chapters.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Chapters exported');
  };

  const handleFitTimeline = () => {
    const w = timelineScrollRef.current?.clientWidth ?? 700;
    setPxPerSec(Math.max(18, Math.min(110, Math.floor((w - 180) / Math.max(4, project.durationSec + 2)))));
  };

  const handleAddTrack = (type: 'video' | 'audio' | 'text') => {
    const count = project.tracks.filter((tr) => tr.type === type).length + 1;
    const prefix = type === 'video' ? 'V' : type === 'audio' ? 'A' : 'T';
    const label = type === 'video' ? 'Video' : type === 'audio' ? 'Audio' : 'Text';
    onUpdateProject((prev) => ({
      ...prev,
      tracks: [
        ...prev.tracks,
        {
          id: `track_${type}_${Date.now()}`,
          name: `${prefix}${count} ${label}`,
          type,
          muted: false,
          locked: false,
          visible: true,
        },
      ],
      updatedAt: Date.now(),
    }));
  };

  const toggleTrackProp = (trackId: string, prop: 'muted' | 'locked' | 'visible') => {
    onUpdateProject((prev) => ({
      ...prev,
      tracks: prev.tracks.map((tr) => (tr.id === trackId ? { ...tr, [prop]: !tr[prop] } : tr)),
    }));
  };

  const addMediaToTimeline = (media: MediaItem, trackId?: string, startAt?: number) => {
    const targetTrack =
      trackId ||
      (media.type === 'audio' ? 'track_audio_sfx' : 'track_video_main');
    const laneClips = project.clips.filter((c) => c.trackId === targetTrack);
    const appendSec =
      startAt !== undefined
        ? startAt
        : laneClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 0);
    const clip: TimelineClip = {
      id: `clip_${crypto.randomUUID()}`,
      trackId: targetTrack,
      mediaId: media.id,
      type: media.type === 'audio' ? 'audio' : media.type === 'video' ? 'video' : 'image',
      label: media.name,
      startSec: Number(appendSec.toFixed(2)),
      durationSec: media.durationSec ? Math.min(8, media.durationSec) : 3.5,
      trimStartSec: 0,
      speed: 1,
      opacity: 1,
      volume: media.type === 'audio' ? 0.85 : 0.9,
      fadeInSec: 0.1,
      fadeOutSec: 0.15,
      muted: false,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      flipH: false,
      flipV: false,
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      transitionIn: 'crossfade',
      transitionDurationSec: 0.6,
      motionPreset: media.type === 'image' ? 'ken_burns_in' : 'static',
      effects: createDefaultEffects('natural'),
      keyframes: [],
    };
    onUpdateProject((prev) => {
      const nextClips = [...prev.clips, clip];
      const maxEnd = nextClips.reduce((m, c) => Math.max(m, c.startSec + c.durationSec), 6);
      return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
    });
    setSelectedClipId(clip.id);
    onToast(`Added ${media.name}`);
  };

  const addTextClip = (text: string, animation: TextAnimation, color = '#FACC15') => {
    const clip: TimelineClip = {
      id: `clip_txt_${crypto.randomUUID()}`,
      trackId: project.tracks.find((tr) => tr.type === 'text')?.id || 'track_text_main',
      type: 'text',
      label: text.slice(0, 22),
      startSec: Number(currentTime.toFixed(2)),
      durationSec: 4,
      trimStartSec: 0,
      speed: 1,
      opacity: 1,
      volume: 0,
      fadeInSec: 0,
      fadeOutSec: 0,
      muted: false,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      flipH: false,
      flipV: false,
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      transitionIn: 'crossfade',
      transitionDurationSec: 0.4,
      motionPreset: 'static',
      effects: createDefaultEffects('natural'),
      textConfig: {
        text,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 56,
        color,
        gradientEnabled: false,
        gradientEndColor: '#FFFFFF',
        outlineColor: '#000000',
        outlineWidth: 3,
        shadowBlur: 12,
        glowColor: '#0E6CFF',
        letterSpacing: 1,
        align: 'center',
        x: 50,
        y: 50,
        animation,
        role: 'title',
      },
      keyframes: [],
    };
    onUpdateProject((prev) => ({ ...prev, clips: [...prev.clips, clip], updatedAt: Date.now() }));
    setSelectedClipId(clip.id);
    onToast('Text added to timeline');
  };

  const addOverlayOrSticker = (label: string, overlayKind?: OverlayKind, stickerEmoji?: string) => {
    const trackId = project.tracks.find((tr) => tr.type === 'overlay')?.id || 'track_video_main';
    const clip: TimelineClip = {
      id: `clip_ov_${crypto.randomUUID()}`,
      trackId,
      type: 'overlay',
      label,
      startSec: Number(currentTime.toFixed(2)),
      durationSec: 3.5,
      trimStartSec: 0,
      speed: 1,
      opacity: 0.9,
      volume: 0,
      fadeInSec: 0,
      fadeOutSec: 0,
      muted: false,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      flipH: false,
      flipV: false,
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      transitionIn: 'crossfade',
      transitionDurationSec: 0.3,
      motionPreset: 'static',
      effects: createDefaultEffects('natural'),
      overlayKind: overlayKind || 'none',
      stickerEmoji,
      keyframes: [],
    };
    onUpdateProject((prev) => ({ ...prev, clips: [...prev.clips, clip], updatedAt: Date.now() }));
    setSelectedClipId(clip.id);
    onToast(`Added ${label}`);
  };

  const addColorBackground = (label: string, color: string) => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 360;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, c.width, c.height);
    }
    const url = c.toDataURL('image/png');
    const clip: TimelineClip = {
      id: `clip_bg_${crypto.randomUUID()}`,
      trackId: 'track_video_main',
      type: 'image',
      label: `BG · ${label}`,
      startSec: Number(currentTime.toFixed(2)),
      durationSec: 4,
      trimStartSec: 0,
      speed: 1,
      opacity: 1,
      volume: 0,
      fadeInSec: 0,
      fadeOutSec: 0,
      muted: false,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      flipH: false,
      flipV: false,
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      transitionIn: 'crossfade',
      transitionDurationSec: 0.4,
      motionPreset: 'static',
      effects: createDefaultEffects('natural'),
      freezeFrameUrl: url,
      keyframes: [],
    };
    onUpdateProject((prev) => {
      const nextClips = [...prev.clips, clip];
      const maxEnd = nextClips.reduce((m, c2) => Math.max(m, c2.startSec + c2.durationSec), 6);
      return { ...prev, clips: nextClips, durationSec: Number(maxEnd.toFixed(2)), updatedAt: Date.now() };
    });
    setSelectedClipId(clip.id);
    onToast(`Added ${label} backdrop`);
  };

  const addBuiltInAudio = (trackId: string, name: string, durationSec: number, isSfx: boolean) => {
    const clip: TimelineClip = {
      id: `clip_aud_${crypto.randomUUID()}`,
      trackId: isSfx ? 'track_audio_sfx' : 'track_audio_music',
      audioTrackId: trackId,
      type: 'audio',
      label: name,
      startSec: Number(currentTime.toFixed(2)),
      durationSec: Math.min(durationSec, Math.max(3, project.durationSec)),
      trimStartSec: 0,
      speed: 1,
      opacity: 1,
      volume: isSfx ? 0.85 : 0.7,
      fadeInSec: 0.15,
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
    onUpdateProject((prev) => ({ ...prev, clips: [...prev.clips, clip], updatedAt: Date.now() }));
    setSelectedClipId(clip.id);
    onToast(`Added ${name}`);
  };

  const handleAutoFocus = () => {
    if (!selectedClip?.mediaId) return;
    const media = mediaMap.get(selectedClip.mediaId);
    if (!media) return;
    const source = selectedClip.type === 'video' ? getCachedVideo(media.url) : getCachedImage(media.url);
    if (!source) {
      onToast('Scrub onto clip first to analyze frame');
      return;
    }
    const det = detectSubjectFocusFromSource(source);
    updateSelectedClip((c) => ({ ...c, effects: applyAutoFocusToEffects(c.effects, det) }));
    onToast(`Focus ${det.focusX}%, ${det.focusY}%`);
  };

  const handleResetGrading = () => {
    if (!selectedClip) return;
    updateSelectedClip((c) => ({ ...c, effects: createDefaultEffects('natural') }));
    onToast('Color reset');
  };

  // Sync live state & command bridge with top global Menu Bar
  useEffect(() => {
    onLiveStateChange?.({
      hasSelection: Boolean(selectedClip),
      hasClipboard: clipboardClips.length > 0,
      canExtractAudio: Boolean(selectedClip?.type === 'video' && selectedClip.mediaId),
      isSelectedLinked: Boolean(selectedClip?.linkedGroupId),
      isSelectedMuted: Boolean(selectedClip?.muted),
      markerCount: project.markers?.length || 0,
      clipCount: project.clips.length,
      snapEnabled,
      razorMode,
      showLeftPanel,
      showRightPanel,
      showMixerPalette,
      showTimelinePanel,
      workspace: 'editing',
    });
  }, [
    onLiveStateChange,
    selectedClip,
    clipboardClips.length,
    project.markers?.length,
    project.clips.length,
    snapEnabled,
    razorMode,
    showLeftPanel,
    showRightPanel,
    showMixerPalette,
    showTimelinePanel,
  ]);

  const cmdRef = useRef<EditorLiveCommands | null>(null);
  cmdRef.current = {
    importMedia: () => fileInputRef.current?.click(),
    exportChapters: handleExportChapters,
    copy: () => {
      if (selectedClip) {
        setClipboardClips([selectedClip]);
        onToast('Clip copied');
      }
    },
    cut: () => {
      if (selectedClip) {
        setClipboardClips([selectedClip]);
        handleDeleteClip();
        onToast('Clip cut');
      }
    },
    paste: () => {
      if (clipboardClips.length === 0) return;
      const pasted = clipboardClips.map((c) => ({
        ...c,
        id: `clip_${crypto.randomUUID()}`,
        startSec: Number(currentTime.toFixed(2)),
      }));
      onUpdateProject((prev) => ({ ...prev, clips: [...prev.clips, ...pasted], updatedAt: Date.now() }));
      setSelectedClipId(pasted[0].id);
    },
    duplicate: handleDuplicateClip,
    deleteClip: handleDeleteClip,
    rippleDelete: handleRippleDelete,
    selectAll: () => {
      if (project.clips[0]) setSelectedClipId(project.clips[0].id);
    },
    deselectAll: () => setSelectedClipId(null),
    addTrack: handleAddTrack,
    beatSync: onBeatSyncTimeline
      ? async () => {
          const res = await onBeatSyncTimeline();
          onToast(`Beat-synced · ${res.bpm} BPM`);
        }
      : undefined,
    fitTimeline: handleFitTimeline,
    splitAtPlayhead: handleSplitAtPlayhead,
    freezeFrame: handleFreezeFrame,
    extractAudio: () => {
      if (!selectedClip?.mediaId || selectedClip.type !== 'video') return;
      addMediaToTimeline(
        { ...mediaMap.get(selectedClip.mediaId)!, type: 'audio', name: `${selectedClip.label} (Audio)` },
        'track_audio_sfx',
        selectedClip.startSec
      );
    },
    toggleClipMute: () => {
      if (selectedClip) updateSelectedClip((c) => ({ ...c, muted: !c.muted }));
    },
    unlinkClip: () => {
      if (!selectedClip?.linkedGroupId) return;
      const gid = selectedClip.linkedGroupId;
      onUpdateProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => (c.linkedGroupId === gid ? { ...c, linkedGroupId: undefined } : c)),
      }));
    },
    autoFocus: handleAutoFocus,
    resetGrading: handleResetGrading,
    addMarker: handleAddMarker,
    jumpPrevMarker: () => {
      const prev = [...(project.markers || [])].sort((a, b) => b.timeSec - a.timeSec).find((m) => m.timeSec < currentTime - 0.05);
      if (prev) onTimeChange(prev.timeSec);
    },
    jumpNextMarker: () => {
      const next = [...(project.markers || [])].sort((a, b) => a.timeSec - b.timeSec).find((m) => m.timeSec > currentTime + 0.05);
      if (next) onTimeChange(next.timeSec);
    },
    clearMarkers: () => {
      onUpdateProject((prev) => ({ ...prev, markers: [], updatedAt: Date.now() }));
      onToast('Markers cleared');
    },
    zoomIn: () => setPxPerSec((z) => Math.min(110, z + 12)),
    zoomOut: () => setPxPerSec((z) => Math.max(18, z - 12)),
    toggleSnap: () => setSnapEnabled((v) => !v),
    setRazorMode,
    setWorkspace: () => {},
    setSidebarTab: (tab) => {
      setSidebarTab(tab);
      setShowLeftPanel(true);
    },
    toggleLeftPanel: () => setShowLeftPanel((v) => !v),
    toggleRightPanel: () => setShowRightPanel((v) => !v),
    toggleMixerPalette: () => setShowMixerPalette((v) => !v),
    toggleTimelinePanel: () => setShowTimelinePanel((v) => !v),
  };

  useEffect(() => {
    if (!onRegisterCommands) return;
    onRegisterCommands({
      importMedia: () => cmdRef.current?.importMedia(),
      exportChapters: () => cmdRef.current?.exportChapters(),
      copy: () => cmdRef.current?.copy(),
      cut: () => cmdRef.current?.cut(),
      paste: () => cmdRef.current?.paste(),
      duplicate: () => cmdRef.current?.duplicate(),
      deleteClip: () => cmdRef.current?.deleteClip(),
      rippleDelete: () => cmdRef.current?.rippleDelete(),
      selectAll: () => cmdRef.current?.selectAll(),
      deselectAll: () => cmdRef.current?.deselectAll(),
      addTrack: (t) => cmdRef.current?.addTrack(t),
      beatSync: onBeatSyncTimeline ? () => cmdRef.current?.beatSync?.() : undefined,
      fitTimeline: () => cmdRef.current?.fitTimeline(),
      splitAtPlayhead: () => cmdRef.current?.splitAtPlayhead(),
      freezeFrame: () => cmdRef.current?.freezeFrame(),
      extractAudio: () => cmdRef.current?.extractAudio(),
      toggleClipMute: () => cmdRef.current?.toggleClipMute(),
      unlinkClip: () => cmdRef.current?.unlinkClip(),
      autoFocus: () => cmdRef.current?.autoFocus(),
      resetGrading: () => cmdRef.current?.resetGrading(),
      addMarker: () => cmdRef.current?.addMarker(),
      jumpPrevMarker: () => cmdRef.current?.jumpPrevMarker(),
      jumpNextMarker: () => cmdRef.current?.jumpNextMarker(),
      clearMarkers: () => cmdRef.current?.clearMarkers(),
      zoomIn: () => cmdRef.current?.zoomIn(),
      zoomOut: () => cmdRef.current?.zoomOut(),
      toggleSnap: () => cmdRef.current?.toggleSnap(),
      setRazorMode: (a) => cmdRef.current?.setRazorMode(a),
      setWorkspace: (w) => cmdRef.current?.setWorkspace(w),
      setSidebarTab: (t) => cmdRef.current?.setSidebarTab(t),
      toggleLeftPanel: () => cmdRef.current?.toggleLeftPanel(),
      toggleRightPanel: () => cmdRef.current?.toggleRightPanel(),
      toggleMixerPalette: () => cmdRef.current?.toggleMixerPalette(),
      toggleTimelinePanel: () => cmdRef.current?.toggleTimelinePanel(),
    });
    return () => onRegisterCommands(null);
  }, [onRegisterCommands, Boolean(onBeatSyncTimeline)]);

  const timelineWidthPx = Math.max(760, Math.ceil((project.durationSec + 6) * pxPerSec));
  const tickStepSec = pxPerSec < 32 ? 10 : 5;

  return (
    <div className="flex flex-col gap-2">
      {/* Hidden local file import input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*,audio/*"
        className="hidden"
        onChange={async (e) => {
          if (!e.target.files?.length) return;
          const items = await onImportFiles(e.target.files);
          e.target.value = '';
          onToast(`Imported ${items.length} file${items.length === 1 ? '' : 's'}`);
        }}
      />

      {/* Main 4-Zone Desktop Studio Grid (matches both uploaded reference screenshots) */}
      <div className="flex flex-col lg:flex-row gap-2 items-stretch">
        {/* Zone 1: Far-Left Vertical Asset Category Rail */}
        <ReferenceStudioSidebar activeTab={sidebarTab} onSelectTab={setSidebarTab} />

        {/* Zone 2: Inner-Left Browser Panel (Quick Create / Templates 3x3 / FX / Audio / etc.) */}
        {showLeftPanel && (
          <div className="w-full lg:w-[272px] xl:w-[300px] shrink-0 bg-[#0A1326] border border-[#1E3158] rounded-xl p-2.5 overflow-y-auto max-h-[430px] shadow-lg shadow-black/25">
            {sidebarTab === 'media' && (
              <ReferenceMediaHomePanel
                mediaLibrary={mediaLibrary}
                recentProjects={recentProjects}
                onQuickCreate={onQuickCreate}
                onApplyTemplate={onApplyTemplate}
                onOpenTemplatesPage={onOpenTemplatesPage}
                onOpenProjectsPage={onOpenProjectsPage}
                onOpenProject={onOpenProject}
                onNewProject={onNewProject}
                onTriggerImport={() => fileInputRef.current?.click()}
                onAddMediaToTimeline={(m) => addMediaToTimeline(m)}
              />
            )}

            {sidebarTab === 'templates' && (
              <ReferenceTemplatesGridPanel
                onApplyTemplate={onApplyTemplate}
                onOpenAllTemplates={onOpenTemplatesPage}
              />
            )}

            {sidebarTab === 'effects' && (
              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] font-bold text-white mb-1">Overlay & GPU Effects</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {OVERLAY_FX_CATALOG.map((fx) => (
                    <button
                      key={fx.id}
                      type="button"
                      onClick={() => addOverlayOrSticker(fx.label, fx.id as OverlayKind)}
                      className="p-2 rounded-lg bg-[#0E1B36] hover:bg-[#162B54] border border-[#1E3158] hover:border-[#2CA0FF] text-left text-[10px] font-medium text-slate-200 transition-colors"
                    >
                      {fx.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sidebarTab === 'transitions' && (
              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] font-bold text-white mb-1">16 GPU Transitions</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {TRANSITION_CATALOG.map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => {
                        if (!selectedClip) {
                          onToast('Select a timeline clip first');
                          return;
                        }
                        updateSelectedClip((c) => ({ ...c, transitionIn: tr.id as TransitionType }));
                        onToast(`Transition: ${tr.label}`);
                      }}
                      className="p-2 rounded-lg bg-[#0E1B36] hover:bg-[#162B54] border border-[#1E3158] hover:border-[#2CA0FF] text-left text-[10px] font-medium text-slate-200 transition-colors"
                    >
                      {tr.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sidebarTab === 'text' && (
              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] font-bold text-white mb-1">Text & Title Presets</div>
                {(
                  [
                    ['Explore the World', 'fade_up', '#FACC15'],
                    ['Cinematic Title', 'cinematic_tracking', '#FFFFFF'],
                    ['Neon Glow Hook', 'neon_glow', '#38BDF8'],
                    ['Breaking Lower Third', 'lower_third', '#FFFFFF'],
                    ['Typewriter Intro', 'typewriter', '#E2E8F0'],
                    ['Viral Pop Caption', 'scale_pop', '#4ADE80'],
                  ] as Array<[string, TextAnimation, string]>
                ).map(([label, anim, color]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => addTextClip(label, anim, color)}
                    className="p-2.5 rounded-lg bg-[#0E1B36] hover:bg-[#162B54] border border-[#1E3158] hover:border-[#2CA0FF] text-left transition-colors"
                  >
                    <div className="text-xs font-bold" style={{ color }}>
                      {label}
                    </div>
                    <div className="text-[9px] text-slate-400 capitalize mt-0.5">
                      {anim.replace(/_/g, ' ')}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {sidebarTab === 'audio' && (
              <div className="flex flex-col gap-2">
                <div className="text-[11px] font-bold text-white">Music Tracks</div>
                {BUILTIN_MUSIC_TRACKS.slice(0, 5).map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => addBuiltInAudio(tr.id, tr.title, tr.durationSec, false)}
                    className="px-2.5 py-2 rounded-lg bg-[#0E1B36] hover:bg-[#162B54] border border-[#1E3158] flex items-center justify-between text-left"
                  >
                    <span className="text-[10px] font-semibold text-emerald-300 truncate">{tr.title}</span>
                    <span className="text-[9px] font-mono-tabular text-slate-400">{tr.durationSec}s</span>
                  </button>
                ))}
                <div className="text-[11px] font-bold text-white pt-1">Sound Effects</div>
                {BUILTIN_SFX_TRACKS.slice(0, 5).map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => addBuiltInAudio(tr.id, tr.title, tr.durationSec, true)}
                    className="px-2.5 py-2 rounded-lg bg-[#0E1B36] hover:bg-[#162B54] border border-[#1E3158] flex items-center justify-between text-left"
                  >
                    <span className="text-[10px] font-semibold text-cyan-300 truncate">{tr.title}</span>
                    <span className="text-[9px] font-mono-tabular text-slate-400">{tr.durationSec}s</span>
                  </button>
                ))}
              </div>
            )}

            {sidebarTab === 'stickers' && (
              <div>
                <div className="text-[11px] font-bold text-white mb-2">Stickers & Emojis</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {STICKER_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => addOverlayOrSticker(`Sticker ${emoji}`, 'none', emoji)}
                      className="h-12 rounded-lg bg-[#0E1B36] hover:bg-[#162B54] border border-[#1E3158] text-xl flex items-center justify-center"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sidebarTab === 'overlays' && (
              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] font-bold text-white mb-1">Overlays & Atmosphere</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {OVERLAY_FX_CATALOG.filter((o) => o.id !== 'none').map((fx) => (
                    <button
                      key={fx.id}
                      type="button"
                      onClick={() => addOverlayOrSticker(fx.label, fx.id as OverlayKind)}
                      className="p-2 rounded-lg bg-violet-950/50 hover:bg-violet-900/60 border border-violet-500/35 text-[10px] font-medium text-violet-100 text-left"
                    >
                      {fx.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sidebarTab === 'backgrounds' && (
              <div>
                <div className="text-[11px] font-bold text-white mb-2">Solid Backgrounds</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {BACKGROUND_PRESETS.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => addColorBackground(bg.label, bg.color)}
                      className="rounded-lg overflow-hidden border border-[#1E3158] hover:border-[#2CA0FF] text-left"
                    >
                      <div className="h-11" style={{ backgroundColor: bg.color }} />
                      <div className="px-1.5 py-1 bg-[#0E1B36] text-[9px] text-slate-200 truncate">
                        {bg.label}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Zone 3: Center Program Monitor */}
        <div className="flex-1 min-w-0">
          <VideoPreviewCanvas
            project={project}
            mediaMap={mediaMap}
            currentTime={currentTime}
            isPlaying={isPlaying}
            onTimeChange={onTimeChange}
            onPlayingChange={onPlayingChange}
            selectedClip={selectedClip}
            onSnapshotFrame={handleFreezeFrame}
            onMoveSelectedOverlay={(nx, ny) => {
              if (!selectedClip) return;
              if (selectedClip.type === 'text' && selectedClip.textConfig) {
                updateSelectedClip((c) => ({
                  ...c,
                  textConfig: c.textConfig ? { ...c.textConfig, x: nx, y: ny } : c.textConfig,
                }));
              } else if (selectedClip.type === 'overlay' && selectedClip.stickerEmoji) {
                updateSelectedClip((c) => ({
                  ...c,
                  transform: { ...c.transform, x: nx - 50, y: ny - 50 },
                }));
              } else {
                updateSelectedClip((c) => ({
                  ...c,
                  effects: { ...c.effects, subjectFocusX: nx, subjectFocusY: ny },
                }));
              }
            }}
            onAspectChange={(aspect: AspectRatio) =>
              onUpdateProject((prev) => ({
                ...prev,
                aspectRatio: aspect,
                autoConfig: { ...prev.autoConfig, aspectRatio: aspect },
                updatedAt: Date.now(),
              }))
            }
            compact
          />
        </div>

        {/* Zone 4: Right Properties / Effects / Animation Palette */}
        {showRightPanel && (
          <div className="w-full lg:w-[248px] xl:w-[272px] shrink-0">
            <ReferencePropertiesPalette
              selectedClip={selectedClip}
              onUpdateClip={updateSelectedClip}
              onAutoFocus={handleAutoFocus}
              onResetGrading={handleResetGrading}
            />
          </div>
        )}
      </div>

      {/* Optional Dockable Audio Mixer / Color Scopes Palette */}
      {showMixerPalette && (
        <EditorAudioMixerPalette
          project={project}
          mediaMap={mediaMap}
          currentTime={currentTime}
          selectedClip={selectedClip}
          activeTab={mixerTab}
          onChangeTab={setMixerTab}
          onToggleTrackProp={toggleTrackProp}
          onUpdateSelectedClip={updateSelectedClip}
          onSelectClip={(id) => setSelectedClipId(id)}
          onResetGrading={handleResetGrading}
          onClose={() => setShowMixerPalette(false)}
        />
      )}

      {/* Bottom Area: Multi-Track Timeline (Left) + Export Video Card (Right) */}
      <div className="flex flex-col lg:flex-row gap-2 items-stretch">
        {showTimelinePanel && (
          <div className="flex-1 min-w-0 bg-[#0A1326] border border-[#1E3158] rounded-xl overflow-hidden flex flex-col shadow-lg shadow-black/25">
            {/* Reference Timeline Action Toolbar */}
            <div className="px-2.5 py-1.5 bg-[#081020] border-b border-[#1A2A4C] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onUndo}
                  disabled={!canUndo}
                  title="Undo (Ctrl+Z)"
                  className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-[#142548] disabled:opacity-30"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onRedo}
                  disabled={!canRedo}
                  title="Redo (Ctrl+Shift+Z)"
                  className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-[#142548] disabled:opacity-30"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <div className="h-4 w-px bg-[#1E3158] mx-1" />
                {(
                  [
                    { label: 'Split', icon: Scissors, onClick: handleSplitAtPlayhead, disabled: !selectedClip && project.clips.length === 0 },
                    { label: 'Delete', icon: Trash2, onClick: handleDeleteClip, disabled: !selectedClip },
                    { label: 'Trim', icon: Crop, onClick: () => setRazorMode((v) => !v), active: razorMode },
                    { label: 'Speed', icon: Gauge, onClick: () => setShowRightPanel(true) },
                    { label: 'Audio', icon: AudioLines, onClick: () => setSidebarTab('audio') },
                    { label: 'Effect', icon: Sparkles, onClick: () => setSidebarTab('effects') },
                    { label: 'Transition', icon: Wand2, onClick: () => setSidebarTab('transitions') },
                    { label: 'Text', icon: Type, onClick: () => setSidebarTab('text') },
                    { label: 'Sticker', icon: Smile, onClick: () => setSidebarTab('stickers') },
                    { label: 'Overlay', icon: Layers, onClick: () => setSidebarTab('overlays') },
                  ] as Array<{
                    label: string;
                    icon: React.FC<{ className?: string }>;
                    onClick: () => void;
                    disabled?: boolean;
                    active?: boolean;
                  }>
                ).map((btn) => {
                  const Icon = btn.icon;
                  return (
                    <button
                      key={btn.label}
                      type="button"
                      disabled={btn.disabled}
                      onClick={btn.onClick}
                      className={`px-2 py-1 rounded text-[10px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors disabled:opacity-30 ${
                        btn.active
                          ? 'bg-[#0E6CFF] text-white'
                          : 'text-slate-200 hover:text-white hover:bg-[#142548]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{btn.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={handleAddMarker}
                  title="Add Marker (M)"
                  className="p-1.5 rounded text-amber-400 hover:bg-amber-500/15"
                >
                  <Flag className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Right Zoom Controls */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPxPerSec((z) => Math.max(18, z - 10))}
                  title="Zoom Out"
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  aria-label="Timeline Zoom"
                  min={18}
                  max={110}
                  value={pxPerSec}
                  onChange={(e) => setPxPerSec(Number(e.target.value))}
                  className="w-20 accent-[#1A7BFF] h-1"
                />
                <button
                  type="button"
                  onClick={() => setPxPerSec((z) => Math.min(110, z + 10))}
                  title="Zoom In"
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Track Headers + Scrollable Multi-Track Lanes */}
            <div ref={timelineScrollRef} className="flex overflow-x-auto">
              {/* Sticky Navy Track Headers */}
              <div className="w-32 sm:w-36 shrink-0 bg-[#081020] border-r border-[#1E3158] sticky left-0 z-10">
                <div className="h-6 border-b border-[#1A2A4C] px-2 flex items-center justify-between text-[9px] text-slate-400">
                  <span>Tracks</span>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => handleAddTrack('video')} className="hover:text-[#2CA0FF]" title="Add Video Track">+V</button>
                    <button type="button" onClick={() => handleAddTrack('audio')} className="hover:text-emerald-400" title="Add Audio Track">+A</button>
                    <button type="button" onClick={() => handleAddTrack('text')} className="hover:text-violet-400" title="Add Text Track">+T</button>
                  </div>
                </div>
                {project.tracks.map((tr) => (
                  <div
                    key={tr.id}
                    className="h-10 px-2 border-b border-[#132140] flex items-center justify-between gap-1 text-[10px]"
                  >
                    <span className="text-slate-200 font-medium truncate">{tr.name}</span>
                    <div className="flex items-center gap-0.5 shrink-0">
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

              {/* Time Ruler & Lanes */}
              <div className="relative flex-1 bg-[#060C1A]" style={{ minWidth: timelineWidthPx }}>
                {/* Ruler (00:00:00 style) */}
                <div
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    onTimeChange(Math.max(0, Math.min(project.durationSec, (e.clientX - rect.left) / pxPerSec)));
                  }}
                  className="h-6 border-b border-[#1A2A4C] relative cursor-pointer select-none"
                >
                  {Array.from({ length: Math.ceil(project.durationSec + 6) }).map((_, sec) => (
                    <div
                      key={sec}
                      style={{ left: sec * pxPerSec }}
                      className="absolute top-0 bottom-0 border-l border-[#18294A] pl-1 text-[9px] font-mono-tabular text-slate-400 flex items-center"
                    >
                      {sec % tickStepSec === 0 ? formatRulerHMS(sec) : ''}
                    </div>
                  ))}
                  {(project.markers || []).map((mk) => (
                    <button
                      key={mk.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTimeChange(mk.timeSec);
                      }}
                      title={`${mk.label} (${formatRulerHMS(mk.timeSec)})`}
                      style={{ left: mk.timeSec * pxPerSec }}
                      className="absolute top-0.5 -translate-x-1/2 w-2.5 h-4 bg-amber-400 rounded-sm z-20"
                    />
                  ))}
                </div>

                {/* Track Lanes */}
                {project.tracks.map((tr) => {
                  const laneClips = project.clips.filter((c) => c.trackId === tr.id);
                  const isSfxTrack = tr.id.includes('sfx');
                  return (
                    <div
                      key={tr.id}
                      onDragOver={(e) => {
                        if (tr.locked) return;
                        e.preventDefault();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (tr.locked) return;
                        const mediaId = e.dataTransfer.getData('application/vm-media-id');
                        const media = mediaId ? mediaMap.get(mediaId) : undefined;
                        if (!media) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        addMediaToTimeline(media, tr.id, Math.max(0, (e.clientX - rect.left) / pxPerSec));
                      }}
                      className="h-10 border-b border-[#101C36] relative"
                    >
                      {laneClips.map((clip) => {
                        const isSelected = clip.id === selectedClipId;
                        const leftPx = clip.startSec * pxPerSec;
                        const widthPx = Math.max(24, clip.durationSec * pxPerSec);
                        const mediaItem = clip.mediaId ? mediaMap.get(clip.mediaId) : undefined;
                        const isMusic = clip.type === 'audio' && !isSfxTrack;
                        const isSfx = clip.type === 'audio' && isSfxTrack;
                        const bgClass = isMusic
                          ? 'bg-gradient-to-r from-[#0F7B3F] to-[#139E52] border-emerald-400/70 text-white'
                          : isSfx
                            ? 'bg-gradient-to-r from-[#0C7A8A] to-[#0891B2] border-cyan-300/70 text-white'
                            : clip.type === 'text' || clip.type === 'overlay'
                              ? 'bg-gradient-to-r from-[#5B36E8] to-[#7C3AED] border-violet-300/70 text-white'
                              : 'bg-[#12264A] border-[#38BDF8]/70 text-white';

                        const audioBars =
                          clip.type === 'audio'
                            ? [0.35, 0.72, 0.48, 0.88, 0.42, 0.68, 0.92, 0.3, 0.75, 0.56, 0.86, 0.45, 0.65, 0.82, 0.4, 0.74, 0.52, 0.9, 0.38, 0.64]
                            : null;

                        return (
                          <div
                            key={clip.id}
                            role="button"
                            tabIndex={0}
                            onPointerDown={(e) => {
                              if (tr.locked) return;
                              e.stopPropagation();
                              if (razorMode) {
                                const rect = e.currentTarget.getBoundingClientRect();
                                const splitAt = Number((clip.startSec + Math.max(0, (e.clientX - rect.left) / pxPerSec)).toFixed(2));
                                onUpdateProject((prev) => {
                                  const res = splitClipAtTime(prev.clips, clip.id, splitAt);
                                  if (!res.newClipId) return prev;
                                  setSelectedClipId(res.newClipId);
                                  return { ...prev, clips: res.clips, updatedAt: Date.now() };
                                });
                                return;
                              }
                              setSelectedClipId(clip.id);
                              dragRef.current = {
                                mode: 'move',
                                clipId: clip.id,
                                trackId: tr.id,
                                startClientX: e.clientX,
                                startClientY: e.clientY,
                                origStartSec: clip.startSec,
                                origDurationSec: clip.durationSec,
                                origTrimStartSec: clip.trimStartSec,
                                recordedUndo: false,
                              };
                            }}
                            style={{ left: leftPx, width: widthPx }}
                            className={`absolute top-1 bottom-1 rounded border overflow-hidden flex items-center gap-1 px-1.5 select-none ${
                              tr.locked ? 'cursor-not-allowed opacity-70' : razorMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
                            } ${bgClass} ${isSelected ? 'ring-2 ring-[#38BDF8] z-10' : ''}`}
                          >
                            {/* Visual Filmstrip Thumbnail */}
                            {(mediaItem?.thumbnailUrl || clip.freezeFrameUrl) && (
                              <img
                                src={clip.freezeFrameUrl || mediaItem?.thumbnailUrl}
                                alt=""
                                draggable={false}
                                className="absolute inset-0 w-full h-full object-cover opacity-85 pointer-events-none"
                              />
                            )}
                            {/* Audio Waveform Overlay */}
                            {audioBars && (
                              <div className="absolute inset-0 px-1 flex items-end gap-[2px] opacity-45 pointer-events-none">
                                {audioBars.map((v, i) => (
                                  <span
                                    key={i}
                                    style={{ height: `${Math.round(v * 82)}%` }}
                                    className={`flex-1 rounded-t-[1px] ${isSfx ? 'bg-cyan-200' : 'bg-emerald-200'}`}
                                  />
                                ))}
                              </div>
                            )}

                            {/* Left/Right Trim Handles */}
                            {!tr.locked && (
                              <>
                                <div
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    setSelectedClipId(clip.id);
                                    dragRef.current = {
                                      mode: 'trim_left',
                                      clipId: clip.id,
                                      trackId: tr.id,
                                      startClientX: e.clientX,
                                      startClientY: e.clientY,
                                      origStartSec: clip.startSec,
                                      origDurationSec: clip.durationSec,
                                      origTrimStartSec: clip.trimStartSec,
                                      recordedUndo: false,
                                    };
                                  }}
                                  className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/60 z-20"
                                />
                                <div
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    setSelectedClipId(clip.id);
                                    dragRef.current = {
                                      mode: 'trim_right',
                                      clipId: clip.id,
                                      trackId: tr.id,
                                      startClientX: e.clientX,
                                      startClientY: e.clientY,
                                      origStartSec: clip.startSec,
                                      origDurationSec: clip.durationSec,
                                      origTrimStartSec: clip.trimStartSec,
                                      recordedUndo: false,
                                    };
                                  }}
                                  className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/60 z-20"
                                />
                              </>
                            )}

                            {clip.type === 'audio' && <Music className="w-3 h-3 shrink-0 relative z-10 drop-shadow" />}
                            {clip.type === 'text' && <Type className="w-3 h-3 shrink-0 relative z-10 drop-shadow" />}
                            <span className="text-[10px] font-semibold truncate relative z-10 drop-shadow">
                              {clip.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}

                {/* Signature RED Vertical Playhead Line (matching both uploaded screenshots!) */}
                <div
                  style={{ left: currentTime * pxPerSec }}
                  className="absolute top-0 bottom-0 w-[2px] bg-[#FF3131] pointer-events-none z-30 shadow-[0_0_8px_rgba(255,49,49,0.6)]"
                >
                  <div className="w-3 h-3 -ml-[5px] bg-[#FF3131] rounded-b-sm" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Bottom-Right Docked Export Video Card (exact reference placement!) */}
        <ReferenceExportPanel project={project} onOpenExport={onOpenExport} />
      </div>

      {/* Real-Data Editor Status Bar */}
      <EditorStatusBar
        razorMode={razorMode}
        snapEnabled={snapEnabled}
        selectedClip={selectedClip}
        selectedCount={selectedClip ? 1 : 0}
        width={dims.width}
        height={dims.height}
        fps={project.fps}
        trackCount={project.tracks.length}
        clipCount={project.clips.length}
        currentTime={currentTime}
        durationSec={project.durationSec}
        pxPerSec={pxPerSec}
        ffmpegAvailable={ffmpegAvailable}
        webgl2Available={webgl2Available}
        webcodecsAvailable={webcodecsAvailable}
        lang={lang}
        onFitTimeline={handleFitTimeline}
      />
    </div>
  );
};
