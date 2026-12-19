import {
  AspectRatio,
  AutoStudioConfig,
  ColorPresetName,
  MaskShape,
  MediaItem,
  OverlayKind,
  ProjectData,
  TimelineClip,
  TimelineTrack,
  VideoTemplate,
  VisualEffectConfig,
} from '../types/studio';
import { TEMPLATE_LIBRARY } from '../data/templates';
import { processClipWithWebGLFx, renderGpuTransitionFrame } from './webglFx';
import { LRUMediaCache } from './frameCache';
import {
  computeAutoReframeOffset,
  evaluateSpeedCurve,
  interpolateKeyframes,
} from './timelineMath';

export function getAspectDimensions(
  aspect: AspectRatio,
  baseHeight = 720,
  customW = 1280,
  customH = 720
): { width: number; height: number } {
  const even = (n: number) => (n % 2 === 0 ? n : n + 1);
  switch (aspect) {
    case '16:9':
      return { width: even(Math.round((baseHeight * 16) / 9)), height: even(baseHeight) };
    case '9:16':
      return { width: even(Math.round((baseHeight * 9) / 16)), height: even(baseHeight) };
    case '1:1':
      return { width: even(baseHeight), height: even(baseHeight) };
    case '4:5':
      return { width: even(Math.round((baseHeight * 4) / 5)), height: even(baseHeight) };
    case '4:3':
      return { width: even(Math.round((baseHeight * 4) / 3)), height: even(baseHeight) };
    case 'custom':
      return { width: even(Math.max(320, customW)), height: even(Math.max(240, customH)) };
  }
}

export function createDefaultEffects(preset: ColorPresetName = 'natural'): VisualEffectConfig {
  return {
    preset,
    brightness: 0,
    contrast: 0,
    saturation: 0,
    temperature: 0,
    blur: 0,
    vignette: preset === 'moody_dark' || preset === 'teal_orange' ? 28 : 12,
    filmGrain: preset === 'warm_vintage' ? 25 : 0,
    glow: 0,
    sharpen: 0,
  };
}

export function createDefaultTracks(): TimelineTrack[] {
  return [
    { id: 'track_video_main', name: 'V1 · Main Visuals', type: 'video', muted: false, locked: false, visible: true },
    { id: 'track_overlay', name: 'V2 · Overlays & FX', type: 'overlay', muted: false, locked: false, visible: true },
    { id: 'track_text', name: 'T1 · Titles & Captions', type: 'text', muted: false, locked: false, visible: true },
    { id: 'track_audio_music', name: 'A1 · Background Music', type: 'audio', muted: false, locked: false, visible: true },
    { id: 'track_audio_sfx', name: 'A2 · SFX & Voiceover', type: 'audio', muted: false, locked: false, visible: true },
  ];
}

export function createDefaultAutoConfig(template: VideoTemplate): AutoStudioConfig {
  return {
    templateId: template.id,
    customizationLevel: 'quick',
    title: 'VIDEO MASTER STORY',
    subtitle: 'Crafted Automatically in Seconds',
    outroText: 'Created with VIDEO MASTER',
    fontFamily: template.fontFamily || 'Plus Jakarta Sans',
    textColor: '#FFFFFF',
    textAnimation: template.textAnimation,
    aspectRatio: template.defaultAspectRatio,
    customWidth: 1280,
    customHeight: 720,
    targetDurationSec: template.defaultDurationSec,
    clipDurationSec: 3.5,
    transition: template.transition,
    transitionDurationSec: template.transitionDurationSec,
    motionPreset: template.motionPreset,
    colorPreset: template.colorPreset,
    overlayEffect: template.overlayEffect,
    bgColor: template.bgColor,
    speed: 1,
    musicTrackId: template.musicTrackId,
    musicVolume: 0.75,
    sfxEnabled: true,
    autoDuckMusic: true,
    showIntro: true,
    showOutro: true,
    watermarkText: 'VIDEO MASTER',
    showWatermark: false,
    logoPosition: 'bottom-right',
    imageScaleMode: 'cover',
  };
}

export function buildAutoTimelineFromTemplate(
  template: VideoTemplate,
  config: AutoStudioConfig,
  selectedMedia: MediaItem[],
  existingProjectId?: string,
  existingName?: string
): ProjectData {
  const tracks = createDefaultTracks();
  const clips: TimelineClip[] = [];

  const visualMedia = selectedMedia.filter((m) => m.type === 'image' || m.type === 'video');
  const mediaList = visualMedia.length > 0 ? visualMedia : [];

  const totalTarget = Math.max(6, config.targetDurationSec);
  const clipCount = Math.max(1, mediaList.length);
  const computedClipDur =
    mediaList.length > 0
      ? Math.max(1.5, Number((totalTarget / clipCount).toFixed(2)))
      : totalTarget;

  let cursor = 0;

  if (mediaList.length > 0) {
    mediaList.forEach((item, idx) => {
      const dur =
        item.type === 'video' && item.durationSec
          ? Math.min(computedClipDur, Math.max(1.5, item.durationSec / Math.max(0.25, config.speed)))
          : computedClipDur;

      clips.push({
        id: `clip_v_${idx}_${Date.now()}`,
        trackId: 'track_video_main',
        mediaId: item.id,
        type: item.type === 'video' ? 'video' : 'image',
        label: item.name,
        startSec: Number(cursor.toFixed(2)),
        durationSec: Number(dur.toFixed(2)),
        trimStartSec: 0,
        speed: config.speed,
        opacity: 1,
        volume: item.type === 'video' ? 0.6 : 0,
        fadeInSec: 0.25,
        fadeOutSec: 0.25,
        muted: false,
        transform: { x: 0, y: 0, scale: 1, rotation: 0 },
        flipH: false,
        flipV: false,
        blendMode: template.blendMode || 'source-over',
        maskShape: template.maskShape || 'none',
        blurredBgFill: Boolean(template.blurredBgFill),
        crop: { top: 0, right: 0, bottom: 0, left: 0 },
        transitionIn: idx === 0 ? 'crossfade' : config.transition,
        transitionDurationSec: Math.min(dur * 0.4, config.transitionDurationSec),
        motionPreset: config.motionPreset,
        effects: createDefaultEffects(config.colorPreset),
        keyframes: [],
      });

      if (config.sfxEnabled && idx > 0 && idx % 2 === 1) {
        clips.push({
          id: `clip_sfx_${idx}_${Date.now()}`,
          trackId: 'track_audio_sfx',
          audioTrackId: template.category === 'cinematic' ? 'sfx_boom' : 'sfx_whoosh',
          type: 'audio',
          label: template.category === 'cinematic' ? 'Sub Impact' : 'Transition Whoosh',
          startSec: Math.max(0, Number((cursor - 0.3).toFixed(2))),
          durationSec: 1.2,
          trimStartSec: 0,
          speed: 1,
          opacity: 1,
          volume: 0.35,
          fadeInSec: 0.05,
          fadeOutSec: 0.2,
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
        });
      }

      cursor += dur;
    });
  }

  const totalDuration = Math.max(6, Number((cursor || totalTarget).toFixed(2)));

  // Overlay FX track
  if (config.overlayEffect && config.overlayEffect !== 'none') {
    clips.push({
      id: `clip_fx_${Date.now()}`,
      trackId: 'track_overlay',
      type: 'overlay',
      label: `FX · ${config.overlayEffect.replace('_', ' ')}`,
      startSec: 0,
      durationSec: totalDuration,
      trimStartSec: 0,
      speed: 1,
      opacity: 0.75,
      volume: 0,
      fadeInSec: 0.5,
      fadeOutSec: 0.5,
      muted: false,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      flipH: false,
      flipV: false,
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      transitionIn: 'crossfade',
      transitionDurationSec: 0.5,
      motionPreset: 'static',
      effects: createDefaultEffects('natural'),
      overlayKind: config.overlayEffect,
      keyframes: [],
    });
  }

  // Intro Title Track
  if (config.showIntro && config.title.trim()) {
    const introDur = Math.min(4.5, totalDuration * 0.45);
    clips.push({
      id: `clip_title_${Date.now()}`,
      trackId: 'track_text',
      type: 'text',
      label: config.title.trim(),
      startSec: 0.3,
      durationSec: Number(introDur.toFixed(2)),
      trimStartSec: 0,
      speed: 1,
      opacity: 1,
      volume: 0,
      fadeInSec: 0.4,
      fadeOutSec: 0.4,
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
        text: config.title.trim(),
        subtitle: config.subtitle.trim(),
        fontFamily: config.fontFamily,
        fontSize: 48,
        color: config.textColor || '#FFFFFF',
        gradientEnabled: false,
        gradientEndColor: template.accentColor || '#10B981',
        outlineColor: '#000000',
        outlineWidth: 0,
        shadowBlur: 18,
        glowColor: template.accentColor || '#10B981',
        letterSpacing: 2,
        align: 'center',
        x: 50,
        y: 50,
        animation: config.textAnimation,
        role: 'title',
      },
      keyframes: [],
    });
  }

  // Outro Text Track
  if (config.showOutro && config.outroText.trim() && totalDuration > 5) {
    const outroDur = Math.min(3.5, totalDuration * 0.3);
    clips.push({
      id: `clip_outro_${Date.now()}`,
      trackId: 'track_text',
      type: 'text',
      label: config.outroText.trim(),
      startSec: Number(Math.max(0, totalDuration - outroDur).toFixed(2)),
      durationSec: Number(outroDur.toFixed(2)),
      trimStartSec: 0,
      speed: 1,
      opacity: 1,
      volume: 0,
      fadeInSec: 0.4,
      fadeOutSec: 0.4,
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
        text: config.outroText.trim(),
        subtitle: '',
        fontFamily: config.fontFamily,
        fontSize: 34,
        color: '#FFFFFF',
        gradientEnabled: false,
        gradientEndColor: '#10B981',
        outlineColor: '#000000',
        outlineWidth: 0,
        shadowBlur: 14,
        glowColor: template.accentColor || '#10B981',
        letterSpacing: 1.5,
        align: 'center',
        x: 50,
        y: 52,
        animation: 'fade_up',
        role: 'credits',
      },
      keyframes: [],
    });
  }

  // Background Music Track
  if (config.musicTrackId) {
    const customAudio = selectedMedia.find((m) => m.id === config.musicTrackId);
    clips.push({
      id: `clip_music_${Date.now()}`,
      trackId: 'track_audio_music',
      mediaId: customAudio ? customAudio.id : undefined,
      audioTrackId: customAudio ? undefined : config.musicTrackId,
      type: 'audio',
      label: customAudio ? customAudio.name : 'Background Score',
      startSec: 0,
      durationSec: totalDuration,
      trimStartSec: 0,
      speed: 1,
      opacity: 1,
      volume: config.musicVolume,
      fadeInSec: 0.8,
      fadeOutSec: 1.5,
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
    });
  }

  return {
    version: '1.0.0',
    id: existingProjectId || `proj_${crypto.randomUUID()}`,
    name: existingName || `${template.name} Project`,
    templateId: template.id,
    aspectRatio: config.aspectRatio,
    customWidth: config.customWidth,
    customHeight: config.customHeight,
    fps: 30,
    durationSec: totalDuration,
    tracks,
    clips,
    mediaIds: selectedMedia.map((m) => m.id),
    autoConfig: config,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

// Bounded LRU media element caches for steady memory on Android & large projects
const imageCache = new LRUMediaCache<HTMLImageElement>(48);
const videoCache = new LRUMediaCache<HTMLVideoElement>(20, (_url, vid) => {
  try {
    vid.pause();
    vid.removeAttribute('src');
    vid.load();
  } catch {
    // ignore cleanup errors
  }
});

const transitionScratch: [HTMLCanvasElement | null, HTMLCanvasElement | null] = [null, null];

function getTransitionScratchCanvas(slot: 0 | 1, width: number, height: number): HTMLCanvasElement {
  let c = transitionScratch[slot];
  if (!c) {
    c = document.createElement('canvas');
    transitionScratch[slot] = c;
  }
  if (c.width !== width || c.height !== height) {
    c.width = width;
    c.height = height;
  }
  return c;
}

export function getCachedImage(url: string): HTMLImageElement | null {
  if (!url) return null;
  let img = imageCache.get(url);
  if (!img) {
    img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    imageCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function getCachedVideo(url: string): HTMLVideoElement | null {
  if (!url) return null;
  let vid = videoCache.get(url);
  if (!vid) {
    vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'auto';
    vid.src = url;
    videoCache.set(url, vid);
  }
  return vid;
}

/**
 * Awaits accurate frame seeks on all active video clips for deterministic offline WebCodecs rendering.
 */
export async function syncVideoFramesForExport(
  project: ProjectData,
  mediaMap: Map<string, MediaItem>,
  timeSec: number
): Promise<void> {
  const activeVideoClips = project.clips.filter(
    (c) => c.type === 'video' && timeSec >= c.startSec && timeSec <= c.startSec + c.durationSec
  );
  if (activeVideoClips.length === 0) return;

  await Promise.all(
    activeVideoClips.map(async (clip) => {
      const media = clip.mediaId ? mediaMap.get(clip.mediaId) : undefined;
      if (!media) return;
      const vid = getCachedVideo(media.url);
      if (!vid) return;

      if (vid.readyState < 1) {
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 1500);
          vid.addEventListener(
            'loadedmetadata',
            () => {
              window.clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
          vid.addEventListener(
            'error',
            () => {
              window.clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        });
      }

      const localT = Math.max(0, timeSec - clip.startSec);
      const { progress } = evaluateSpeedCurve(clip.durationSec, localT, clip.speed, clip.speedCurve);
      const targetTime = clip.trimStartSec + progress * clip.durationSec * clip.speed;
      const clampedTarget = vid.duration
        ? Math.min(Math.max(0, targetTime), Math.max(0, vid.duration - 0.04))
        : targetTime;

      vid.pause();
      if (Math.abs(vid.currentTime - clampedTarget) > 0.02 || vid.readyState < 2) {
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 900);
          const done = () => {
            window.clearTimeout(timer);
            resolve();
          };
          vid.addEventListener('seeked', done, { once: true });
          vid.addEventListener('error', done, { once: true });
          try {
            vid.currentTime = clampedTarget;
          } catch {
            done();
          }
        });
      }
    })
  );
}

export function syncVideoElementsAtTime(
  project: ProjectData,
  mediaMap: Map<string, MediaItem>,
  timeSec: number,
  isPlaying: boolean
) {
  const activeVideoClips = project.clips.filter(
    (c) => c.type === 'video' && timeSec >= c.startSec && timeSec <= c.startSec + c.durationSec
  );

  for (const clip of activeVideoClips) {
    const media = clip.mediaId ? mediaMap.get(clip.mediaId) : undefined;
    if (!media) continue;
    const vid = getCachedVideo(media.url);
    if (!vid || vid.readyState < 1) continue;

    const localT = Math.max(0, timeSec - clip.startSec);
    const { progress, instantRate } = evaluateSpeedCurve(
      clip.durationSec,
      localT,
      clip.speed,
      clip.speedCurve
    );
    const targetTime = clip.trimStartSec + progress * clip.durationSec * clip.speed;
    const clampedTarget = vid.duration ? Math.min(Math.max(0, targetTime), Math.max(0, vid.duration - 0.05)) : targetTime;

    if (Math.abs(vid.currentTime - clampedTarget) > (isPlaying ? 0.28 : 0.06)) {
      try {
        vid.currentTime = clampedTarget;
      } catch {
        // ignore seek race
      }
    }
    vid.playbackRate = Math.min(4, Math.max(0.25, instantRate));
    if (isPlaying && vid.paused) {
      vid.play().catch(() => {});
    } else if (!isPlaying && !vid.paused) {
      vid.pause();
    }
  }
}

export function splitClipAtTime(
  clips: TimelineClip[],
  clipId: string,
  timeSec: number
): { clips: TimelineClip[]; newClipId: string | null } {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return { clips, newClipId: null };
  if (timeSec <= target.startSec + 0.25 || timeSec >= target.startSec + target.durationSec - 0.25) {
    return { clips, newClipId: null };
  }
  const splitOffset = timeSec - target.startSec;
  const firstPart: TimelineClip = {
    ...target,
    durationSec: Number(splitOffset.toFixed(2)),
  };
  const newClipId = `clip_${crypto.randomUUID()}`;
  const secondPart: TimelineClip = {
    ...target,
    id: newClipId,
    startSec: Number(timeSec.toFixed(2)),
    durationSec: Number((target.durationSec - splitOffset).toFixed(2)),
    trimStartSec: Number((target.trimStartSec + splitOffset * target.speed).toFixed(2)),
  };
  return {
    clips: clips.flatMap((c) => (c.id === clipId ? [firstPart, secondPart] : [c])),
    newClipId,
  };
}

export function renderProjectFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  project: ProjectData,
  mediaMap: Map<string, MediaItem>,
  timeSec: number,
  useProxy = false,
  splitCompareX?: number
) {
  if (typeof splitCompareX === 'number' && splitCompareX > 0 && splitCompareX < 100 && typeof document !== 'undefined') {
    const splitPx = Math.round((splitCompareX / 100) * width);
    // Left side: ungraded / no FX / natural preset preview
    const ungradedProject: ProjectData = {
      ...project,
      clips: project.clips
        .filter((c) => c.type !== 'overlay')
        .map((c) => ({
          ...c,
          effects: {
            ...createDefaultEffects('natural'),
            vignette: 0,
            filmGrain: 0,
            chromaKeyEnabled: false,
            aiBackgroundRemove: false,
            lutData: undefined,
            lutSize: undefined,
          },
        })),
    };
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitPx, height);
    ctx.clip();
    renderProjectFrame(ctx, width, height, ungradedProject, mediaMap, timeSec, useProxy);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(splitPx, 0, width - splitPx, height);
    ctx.clip();
    renderProjectFrame(ctx, width, height, project, mediaMap, timeSec, useProxy);
    ctx.restore();

    // Divider line
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(2, width * 0.002);
    ctx.beginPath();
    ctx.moveTo(splitPx, 0);
    ctx.lineTo(splitPx, height);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const template =
    TEMPLATE_LIBRARY.find((t) => t.id === project.templateId) || TEMPLATE_LIBRARY[0];

  // 1. Background Fill
  ctx.save();
  ctx.fillStyle = project.autoConfig?.bgColor || template.bgColor || '#0B0D11';
  ctx.fillRect(0, 0, width, height);

  const trackVisible = new Map<string, boolean>();
  project.tracks.forEach((tr) => trackVisible.set(tr.id, tr.visible));

  // 2. Active Visual Clips (image / video)
  const visualClips = project.clips
    .filter(
      (c) =>
        (c.type === 'image' || c.type === 'video') &&
        trackVisible.get(c.trackId) !== false &&
        timeSec >= c.startSec &&
        timeSec <= c.startSec + c.durationSec
    )
    .sort((a, b) => a.startSec - b.startSec);

  const layoutMode = template.layoutMode;

  if (visualClips.length === 0) {
    // Graceful ambient backdrop when timeline has no media yet at current timecode
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#121620');
    grad.addColorStop(1, '#090B0F');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (layoutMode === 'split_2') {
    const allVisuals = project.clips.filter((c) => c.type === 'image' || c.type === 'video');
    const primary = visualClips[0];
    const pIdx = allVisuals.findIndex((c) => c.id === primary.id);
    const secondary = allVisuals[(pIdx + 1) % allVisuals.length] || primary;

    drawClipIntoRect(ctx, primary, mediaMap, timeSec, 0, 0, width / 2 - 3, height, project.autoConfig?.imageScaleMode || 'cover', false, useProxy);
    drawClipIntoRect(ctx, secondary, mediaMap, timeSec, width / 2 + 3, 0, width / 2 - 3, height, project.autoConfig?.imageScaleMode || 'cover', true, useProxy);
  } else if (layoutMode === 'grid_4') {
    const allVisuals = project.clips.filter((c) => c.type === 'image' || c.type === 'video');
    const primary = visualClips[0];
    const pIdx = Math.max(0, allVisuals.findIndex((c) => c.id === primary.id));
    const hw = width / 2 - 4;
    const hh = height / 2 - 4;
    const cells = [
      { x: 0, y: 0, clip: allVisuals[pIdx % allVisuals.length] },
      { x: width / 2 + 4, y: 0, clip: allVisuals[(pIdx + 1) % allVisuals.length] },
      { x: 0, y: height / 2 + 4, clip: allVisuals[(pIdx + 2) % allVisuals.length] },
      { x: width / 2 + 4, y: height / 2 + 4, clip: allVisuals[(pIdx + 3) % allVisuals.length] },
    ];
    cells.forEach((cell) => {
      if (cell.clip) {
        drawClipIntoRect(ctx, cell.clip, mediaMap, timeSec, cell.x, cell.y, hw, hh, 'cover', cell.clip.id !== primary.id, useProxy);
      }
    });
  } else {
    // GPU-accelerated transition blend when a single clip is transitioning right after an adjacent clip
    if (visualClips.length === 1 && layoutMode !== 'pip') {
      const activeClip = visualClips[0];
      const localT = Math.max(0, timeSec - activeClip.startSec);
      const transDur = Math.max(0.01, activeClip.transitionDurationSec || 0.6);
      const prevClip = project.clips
        .filter(
          (c) =>
            (c.type === 'image' || c.type === 'video') &&
            c.trackId === activeClip.trackId &&
            c.id !== activeClip.id &&
            c.startSec + c.durationSec <= activeClip.startSec + 0.15
        )
        .sort((a, b) => b.startSec + b.durationSec - (a.startSec + a.durationSec))[0];

      if (prevClip && localT < transDur && typeof document !== 'undefined') {
        const tp = Math.max(0, Math.min(1, localT / transDur));
        const fromBuf = getTransitionScratchCanvas(0, width, height);
        const toBuf = getTransitionScratchCanvas(1, width, height);
        const fromCtx = fromBuf.getContext('2d');
        const toCtx = toBuf.getContext('2d');
        if (fromCtx && toCtx) {
          fromCtx.clearRect(0, 0, width, height);
          toCtx.clearRect(0, 0, width, height);
          drawClipIntoRect(fromCtx, prevClip, mediaMap, prevClip.startSec + prevClip.durationSec - 0.05, 0, 0, width, height, project.autoConfig?.imageScaleMode || 'cover', true, useProxy);
          drawClipIntoRect(toCtx, activeClip, mediaMap, timeSec, 0, 0, width, height, project.autoConfig?.imageScaleMode || 'cover', true, useProxy);
          const blended = renderGpuTransitionFrame(fromBuf, toBuf, width, height, tp, activeClip.transitionIn);
          if (blended) {
            ctx.drawImage(blended, 0, 0, width, height);
          } else {
            drawClipIntoRect(ctx, activeClip, mediaMap, timeSec, 0, 0, width, height, project.autoConfig?.imageScaleMode || 'cover', false, useProxy);
          }
        } else {
          drawClipIntoRect(ctx, activeClip, mediaMap, timeSec, 0, 0, width, height, project.autoConfig?.imageScaleMode || 'cover', false, useProxy);
        }
      } else {
        drawClipIntoRect(ctx, activeClip, mediaMap, timeSec, 0, 0, width, height, project.autoConfig?.imageScaleMode || 'cover', false, useProxy);
      }
    } else {
      visualClips.forEach((clip, idx) => {
        if (layoutMode === 'pip' && idx > 0) {
          const pipW = width * 0.32;
          const pipH = height * 0.32;
          const px = width - pipW - width * 0.04;
          const py = height - pipH - height * 0.06;
          ctx.save();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = Math.max(2, width * 0.003);
          ctx.strokeRect(px, py, pipW, pipH);
          drawClipIntoRect(ctx, clip, mediaMap, timeSec, px, py, pipW, pipH, 'cover', false, useProxy);
          ctx.restore();
        } else {
          drawClipIntoRect(ctx, clip, mediaMap, timeSec, 0, 0, width, height, project.autoConfig?.imageScaleMode || 'cover', false, useProxy);
        }
      });
    }

    if (layoutMode === 'polaroid') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = Math.max(14, Math.min(width, height) * 0.04);
      ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, width - ctx.lineWidth, height - ctx.lineWidth);
      ctx.restore();
    } else if (layoutMode === 'filmstrip') {
      drawFilmstripSprockets(ctx, width, height);
    }
  }

  // 3. Overlay FX Clips
  const overlayClips = project.clips.filter(
    (c) =>
      c.type === 'overlay' &&
      trackVisible.get(c.trackId) !== false &&
      timeSec >= c.startSec &&
      timeSec <= c.startSec + c.durationSec
  );
  overlayClips.forEach((ov) => {
    if (ov.stickerEmoji) {
      drawStickerOverlay(ctx, width, height, ov, timeSec);
    } else {
      drawOverlayFX(ctx, width, height, ov.overlayKind || 'none', timeSec, ov.opacity, template.accentColor);
    }
  });

  // 4. Text / Subtitle / Lower-Third Clips
  const textClips = project.clips.filter(
    (c) =>
      c.type === 'text' &&
      c.textConfig &&
      trackVisible.get(c.trackId) !== false &&
      timeSec >= c.startSec &&
      timeSec <= c.startSec + c.durationSec
  );
  textClips.forEach((tc) => {
    if (tc.textConfig) {
      drawTextClip(ctx, width, height, tc, timeSec);
    }
  });

  // 5. Optional Studio Watermark
  if (project.autoConfig?.showWatermark && project.autoConfig.watermarkText.trim()) {
    ctx.save();
    const fontSize = Math.max(13, Math.round(height * 0.024));
    ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 6;
    const pad = Math.round(width * 0.03);
    const pos = project.autoConfig.logoPosition || 'bottom-right';
    ctx.textAlign = pos.includes('right') ? 'right' : 'left';
    ctx.textBaseline = pos.includes('bottom') ? 'bottom' : 'top';
    const wx = pos.includes('right') ? width - pad : pad;
    const wy = pos.includes('bottom') ? height - pad : pad;
    ctx.fillText(project.autoConfig.watermarkText.trim(), wx, wy);
    ctx.restore();
  }

  ctx.restore();
}

function drawClipIntoRect(
  ctx: CanvasRenderingContext2D,
  clip: TimelineClip,
  mediaMap: Map<string, MediaItem>,
  timeSec: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  scaleMode: 'cover' | 'contain',
  forceStaticTime = false,
  useProxy = false
) {
  const media = clip.mediaId ? mediaMap.get(clip.mediaId) : undefined;
  let source: CanvasImageSource | null = null;
  let srcW = 1920;
  let srcH = 1080;

  if (clip.freezeFrameUrl) {
    const img = getCachedImage(clip.freezeFrameUrl);
    if (!img) return;
    source = img;
    srcW = img.naturalWidth || 1280;
    srcH = img.naturalHeight || 720;
  } else {
    if (!media) return;
    if (clip.type === 'image') {
      const imgUrl = useProxy && media.proxyUrl ? media.proxyUrl : media.url;
      const img = getCachedImage(imgUrl);
      if (!img) return;
      source = img;
      srcW = img.naturalWidth;
      srcH = img.naturalHeight;
    } else if (clip.type === 'video') {
      const vid = getCachedVideo(media.url);
      if (!vid || vid.readyState < 2) return;
      source = vid;
      srcW = vid.videoWidth || 1280;
      srcH = vid.videoHeight || 720;
    }
  }

  if (!source) return;

  const localT = forceStaticTime ? 0.5 : Math.max(0, timeSec - clip.startSec);
  const { progress } = forceStaticTime
    ? { progress: 0.5 }
    : evaluateSpeedCurve(clip.durationSec, localT, clip.speed, clip.speedCurve);

  // Keyframe interpolation with cubic-bezier easing
  const {
    scale: kfScale,
    x: kfX,
    y: kfY,
    rotation: kfRot,
    opacity: kfOpacity,
  } = interpolateKeyframes(clip, localT);

  // Motion Preset Calculation
  let motionScale = 1;
  let motionPanX = 0;
  let motionPanY = 0;
  let motionRot = 0;

  switch (clip.motionPreset) {
    case 'ken_burns_in':
      motionScale = 1 + progress * 0.14;
      break;
    case 'ken_burns_out':
      motionScale = 1.14 - progress * 0.14;
      break;
    case 'pan_left':
      motionScale = 1.12;
      motionPanX = (0.5 - progress) * rw * 0.08;
      break;
    case 'pan_right':
      motionScale = 1.12;
      motionPanX = (progress - 0.5) * rw * 0.08;
      break;
    case 'tilt_up':
      motionScale = 1.12;
      motionPanY = (0.5 - progress) * rh * 0.08;
      break;
    case 'orbit_3d':
      motionScale = 1.08 + Math.sin(progress * Math.PI) * 0.06;
      motionRot = Math.sin(progress * Math.PI * 2) * 1.8;
      break;
    case 'pulse_beat':
      motionScale = 1 + Math.abs(Math.sin(localT * Math.PI * 2.2)) * 0.06;
      break;
    case 'shake_bass':
      motionScale = 1.06 + Math.pow(Math.max(0, Math.sin(localT * Math.PI * 4)), 4) * 0.07;
      motionPanX = Math.sin(localT * 42) * rw * 0.008;
      motionPanY = Math.cos(localT * 36) * rh * 0.008;
      break;
    case 'zoom_bounce':
      motionScale = 1.02 + Math.abs(Math.sin(progress * Math.PI * 3)) * 0.11;
      break;
    case 'tilt_swing':
      motionScale = 1.12;
      motionRot = Math.sin(progress * Math.PI * 2) * 3.8;
      break;
    case 'flash_zoom':
      motionScale = progress < 0.18 ? 1.32 - (progress / 0.18) * 0.28 : 1.04 + (progress - 0.18) * 0.08;
      break;
    case 'drift_diagonal':
      motionScale = 1.14;
      motionPanX = (progress - 0.5) * rw * 0.07;
      motionPanY = (0.5 - progress) * rh * 0.07;
      break;
    default:
      break;
  }

  // Transition In Calculation
  const transDur = Math.max(0.01, clip.transitionDurationSec || 0.6);
  const inTrans = !forceStaticTime && localT < transDur;
  const tp = inTrans ? Math.min(1, localT / transDur) : 1;
  const easeOut = 1 - Math.pow(1 - tp, 3);

  let transAlpha = 1;
  let transX = 0;
  let transY = 0;
  let transScale = 1;
  let transRot = 0;

  if (inTrans) {
    switch (clip.transitionIn) {
      case 'crossfade':
      case 'film_burn':
      case 'luma_fade':
      case 'pixel_dissolve':
      case 'ripple_wave':
        transAlpha = easeOut;
        break;
      case 'slide_left':
      case 'whip_pan':
        transX = (1 - easeOut) * rw;
        break;
      case 'slide_up':
        transY = (1 - easeOut) * rh;
        break;
      case 'zoom_in':
        transScale = 0.85 + easeOut * 0.15;
        transAlpha = easeOut;
        break;
      case 'spin_zoom':
        transScale = 0.65 + easeOut * 0.35;
        transRot = (1 - easeOut) * -28;
        transAlpha = easeOut;
        break;
      case 'flash_white':
      case 'rgb_split':
      case 'wipe_right':
      case 'split_reveal':
      case 'curtain_open':
      case 'glitch':
        break;
    }
  }

  // Auto-blurred backdrop fill for contain crops / vertical framing
  if (clip.blurredBgFill && scaleMode === 'contain') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();
    const imgR = srcW / srcH;
    const boxR = rw / rh;
    const bgW = imgR > boxR ? rh * imgR : rw;
    const bgH = imgR > boxR ? rh : rw / imgR;
    ctx.filter = 'blur(26px) brightness(0.55)';
    ctx.drawImage(source, rx + (rw - bgW) / 2, ry + (rh - bgH) / 2, bgW, bgH);
    ctx.filter = 'none';
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();

  // Wipe / Split / Curtain Reveal clipping + Mask Shape
  if (inTrans && clip.transitionIn === 'wipe_right') {
    ctx.rect(rx, ry, rw * easeOut, rh);
  } else if (inTrans && clip.transitionIn === 'split_reveal') {
    const halfW = (rw / 2) * easeOut;
    ctx.rect(rx + rw / 2 - halfW, ry, halfW * 2, rh);
  } else if (inTrans && clip.transitionIn === 'curtain_open') {
    const halfH = (rh / 2) * easeOut;
    ctx.rect(rx, ry + rh / 2 - halfH, rw, halfH * 2);
  } else if (clip.maskShape && clip.maskShape !== 'none') {
    applyMaskShapePath(ctx, rx, ry, rw, rh, clip.maskShape);
  } else {
    // User crop
    const cTop = (clip.crop.top / 100) * rh;
    const cBottom = (clip.crop.bottom / 100) * rh;
    const cLeft = (clip.crop.left / 100) * rw;
    const cRight = (clip.crop.right / 100) * rw;
    ctx.rect(rx + cLeft, ry + cTop, Math.max(1, rw - cLeft - cRight), Math.max(1, rh - cTop - cBottom));
  }
  ctx.clip();

  // Color Grading Filters
  const eff = clip.effects;
  let presetFilter = '';
  if (eff.preset === 'teal_orange') presetFilter = 'contrast(1.12) saturate(1.18)';
  else if (eff.preset === 'warm_vintage') presetFilter = 'sepia(0.24) contrast(0.96) saturate(1.12)';
  else if (eff.preset === 'monochrome') presetFilter = 'grayscale(1) contrast(1.15)';
  else if (eff.preset === 'vibrant_social') presetFilter = 'saturate(1.32) contrast(1.08)';
  else if (eff.preset === 'moody_dark') presetFilter = 'brightness(0.88) contrast(1.22) saturate(0.85)';

  const b = 100 + eff.brightness;
  const c = 100 + eff.contrast;
  const s = 100 + eff.saturation;
  const filterStr = `${presetFilter} brightness(${b}%) contrast(${c}%) saturate(${s}%) ${eff.blur > 0 ? `blur(${eff.blur}px)` : ''}`.trim();
  ctx.filter = filterStr;
  ctx.globalCompositeOperation = clip.blendMode || 'source-over';
  ctx.globalAlpha = Math.max(0, Math.min(1, kfOpacity * transAlpha));

  // Aspect fitting
  const imgRatio = srcW / srcH;
  const boxRatio = rw / rh;
  let drawW = rw;
  let drawH = rh;
  if (scaleMode === 'cover') {
    if (imgRatio > boxRatio) {
      drawH = rh;
      drawW = rh * imgRatio;
    } else {
      drawW = rw;
      drawH = rw / imgRatio;
    }
  } else {
    if (imgRatio > boxRatio) {
      drawW = rw;
      drawH = rw / imgRatio;
    } else {
      drawH = rh;
      drawW = rh * imgRatio;
    }
  }

  const reframeOffset = computeAutoReframeOffset(
    drawW,
    drawH,
    rw,
    rh,
    eff.subjectFocusX ?? 50,
    eff.subjectFocusY ?? 45
  );

  const cx = rx + rw / 2 + (kfX / 100) * rw + motionPanX + transX + reframeOffset.offsetX;
  const cy = ry + rh / 2 + (kfY / 100) * rh + motionPanY + transY + reframeOffset.offsetY;

  ctx.translate(cx, cy);
  ctx.rotate(((kfRot + motionRot + transRot) * Math.PI) / 180);
  ctx.scale(
    (clip.flipH ? -1 : 1) * kfScale * motionScale * transScale,
    (clip.flipV ? -1 : 1) * kfScale * motionScale * transScale
  );

  // GPU WebGL2 Shader Post-Processor for Chroma Key, 3D LUTs, AI Cutout & Color Adjustments
  let renderSource: CanvasImageSource = source;
  const needsPixelFx =
    Boolean(eff.chromaKeyEnabled) ||
    Boolean(eff.aiBackgroundRemove) ||
    Boolean(eff.lutData && eff.lutSize && eff.lutData.length >= eff.lutSize ** 3 * 3);

  if (needsPixelFx) {
    const aspect = srcW / Math.max(1, srcH);
    const fxW = aspect >= 1 ? 640 : Math.max(120, Math.round(640 * aspect));
    const fxH = aspect >= 1 ? Math.max(120, Math.round(640 / aspect)) : 640;
    const fxCanvas = processClipWithWebGLFx(source, fxW, fxH, eff);
    if (fxCanvas) {
      // WebGL shader already applied brightness/contrast/sat/temp/vignette when active
      renderSource = fxCanvas;
    }
  }

  // Glitch offset slice
  if (inTrans && clip.transitionIn === 'glitch' && tp < 0.8) {
    const jitter = Math.sin(localT * 90) * rw * 0.04;
    ctx.drawImage(renderSource, -drawW / 2 + jitter, -drawH / 2, drawW, drawH);
  } else {
    ctx.drawImage(renderSource, -drawW / 2, -drawH / 2, drawW, drawH);
  }

  ctx.filter = 'none';
  ctx.restore();

  // Temperature / Warmth tint
  if (eff.temperature !== 0) {
    ctx.save();
    ctx.fillStyle =
      eff.temperature > 0
        ? `rgba(255, 165, 60, ${Math.min(0.28, eff.temperature / 180)})`
        : `rgba(60, 145, 255, ${Math.min(0.28, Math.abs(eff.temperature) / 180)})`;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.restore();
  }

  // Film Burn / Flash White overlay
  if (inTrans && clip.transitionIn === 'film_burn') {
    ctx.save();
    const flash = Math.sin(tp * Math.PI) * 0.45;
    const burnGrad = ctx.createRadialGradient(rx + rw * 0.7, ry + rh * 0.3, 10, rx + rw * 0.5, ry + rh * 0.5, rw * 0.8);
    burnGrad.addColorStop(0, `rgba(255, 190, 95, ${flash})`);
    burnGrad.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = burnGrad;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.restore();
  } else if (inTrans && clip.transitionIn === 'flash_white') {
    ctx.save();
    const flash = Math.pow(Math.sin(tp * Math.PI), 2) * 0.88;
    ctx.fillStyle = `rgba(255, 255, 255, ${flash})`;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.restore();
  }

  // Vignette
  if (eff.vignette > 0) {
    ctx.save();
    const vig = ctx.createRadialGradient(
      rx + rw / 2,
      ry + rh / 2,
      Math.min(rw, rh) * 0.25,
      rx + rw / 2,
      ry + rh / 2,
      Math.max(rw, rh) * 0.75
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, eff.vignette / 115)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.restore();
  }
}

function drawOverlayFX(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: OverlayKind,
  timeSec: number,
  opacity: number,
  accent: string
) {
  if (kind === 'none') return;
  ctx.save();
  ctx.globalAlpha = opacity;

  if (kind === 'particles' || kind === 'bokeh') {
    const count = kind === 'bokeh' ? 18 : 42;
    for (let i = 0; i < count; i++) {
      const px = ((Math.sin(i * 12.9898) * 0.5 + 0.5) * w + timeSec * (18 + (i % 7) * 6)) % w;
      const py = ((Math.cos(i * 78.233) * 0.5 + 0.5) * h - timeSec * (14 + (i % 5) * 5) + h * 10) % h;
      const r = kind === 'bokeh' ? 12 + (i % 6) * 8 : 1.5 + (i % 3) * 1.4;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle =
        kind === 'bokeh'
          ? i % 2 === 0
            ? 'rgba(255, 220, 150, 0.16)'
            : 'rgba(160, 220, 255, 0.14)'
          : 'rgba(255, 245, 220, 0.55)';
      ctx.fill();
    }
  } else if (kind === 'light_leak') {
    const xPos = w * (0.2 + 0.6 * (Math.sin(timeSec * 0.8) * 0.5 + 0.5));
    const grad = ctx.createRadialGradient(xPos, h * 0.25, 10, xPos, h * 0.35, w * 0.65);
    grad.addColorStop(0, 'rgba(255, 175, 85, 0.32)');
    grad.addColorStop(0.5, 'rgba(235, 95, 55, 0.14)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (kind === 'film_grain') {
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let i = 0; i < 160; i++) {
      const gx = ((Math.sin(timeSec * 60 + i * 19.3) * 43758.5453) % 1 + 1) % 1;
      const gy = ((Math.cos(timeSec * 48 + i * 91.7) * 23421.631) % 1 + 1) % 1;
      ctx.fillRect(gx * w, gy * h, 2, 2);
    }
  } else if (kind === 'scanlines') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 2);
    }
  } else if (kind === 'vignette_frame') {
    const bar = Math.round(h * 0.09);
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, w, bar);
    ctx.fillRect(0, h - bar, w, bar);
  } else if (kind === 'neon_border') {
    ctx.strokeStyle = accent || '#10B981';
    ctx.lineWidth = Math.max(4, w * 0.006);
    ctx.shadowColor = accent || '#10B981';
    ctx.shadowBlur = 18;
    ctx.strokeRect(18, 18, w - 36, h - 36);
  } else if (kind === 'confetti') {
    const palette = ['#F43F5E', '#F59E0B', '#10B981', '#3B82F6', '#A855F7', '#EC4899'];
    for (let i = 0; i < 48; i++) {
      const px = ((Math.sin(i * 41.3) * 0.5 + 0.5) * w + Math.sin(timeSec * 2 + i) * 28 + w) % w;
      const py = ((i * 73.1 + timeSec * (85 + (i % 6) * 22)) % (h + 40)) - 20;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(timeSec * (2.5 + (i % 4)) + i);
      ctx.fillStyle = palette[i % palette.length];
      ctx.fillRect(-5, -3, 10, 6);
      ctx.restore();
    }
  } else if (kind === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    for (let i = 0; i < 54; i++) {
      const px = ((Math.sin(i * 19.7) * 0.5 + 0.5) * w + Math.sin(timeSec * 0.9 + i) * 24 + w) % w;
      const py = ((i * 51.3 + timeSec * (32 + (i % 5) * 14)) % (h + 20)) - 10;
      const r = 1.5 + (i % 4) * 1.1;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'rain_streaks') {
    ctx.strokeStyle = 'rgba(185, 220, 255, 0.36)';
    ctx.lineWidth = Math.max(1.2, w * 0.0014);
    for (let i = 0; i < 58; i++) {
      const px = ((i * 47.9 + timeSec * 120) % (w + 60)) - 30;
      const py = ((i * 89.3 + timeSec * 560) % (h + 80)) - 40;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - 10, py + 28);
      ctx.stroke();
    }
  } else if (kind === 'golden_dust') {
    for (let i = 0; i < 46; i++) {
      const px = ((Math.sin(i * 15.2) * 0.5 + 0.5) * w + timeSec * (12 + (i % 5) * 5)) % w;
      const py = ((Math.cos(i * 29.8) * 0.5 + 0.5) * h - timeSec * (8 + (i % 4) * 4) + h * 10) % h;
      const pulse = 0.3 + 0.7 * Math.abs(Math.sin(timeSec * 1.8 + i));
      ctx.beginPath();
      ctx.arc(px, py, 2 + (i % 3) * 1.6, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 210, 95, ${0.55 * pulse})`;
      ctx.fill();
    }
  } else if (kind === 'prism_flare') {
    const cx = w * (0.25 + 0.5 * (Math.sin(timeSec * 0.7) * 0.5 + 0.5));
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(236, 72, 153, 0.22)');
    grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.14)');
    grad.addColorStop(1, 'rgba(250, 204, 21, 0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    const ring = ctx.createRadialGradient(cx, h * 0.4, 8, cx, h * 0.4, w * 0.35);
    ring.addColorStop(0, 'rgba(255,255,255,0.28)');
    ring.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = ring;
    ctx.fillRect(0, 0, w, h);
  } else if (kind === 'vhs_tape') {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < h; y += 5) ctx.fillRect(0, y, w, 1.5);
    const barY = ((timeSec * 90) % h);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, barY, w, 14);
    ctx.font = `600 ${Math.max(12, Math.round(h * 0.028))}px monospace`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillText(`PLAY ▶  ${timeSec.toFixed(1)}s`, 24, 38);
  } else if (kind === 'camera_shake') {
    const pulse = Math.pow(Math.max(0, Math.sin(timeSec * Math.PI * 3.5)), 6);
    ctx.strokeStyle = `rgba(255,255,255,${pulse * 0.28})`;
    ctx.lineWidth = Math.max(6, w * 0.012);
    ctx.strokeRect(0, 0, w, h);
  } else if (kind === 'rgb_pulse') {
    const a = 0.16 + 0.14 * Math.abs(Math.sin(timeSec * 3.2));
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, `rgba(255,0,100,${a})`);
    grad.addColorStop(0.5, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,220,255,${a})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (kind === 'spotlight') {
    const sx = w * (0.5 + Math.sin(timeSec * 0.9) * 0.22);
    const sy = h * 0.42;
    const spot = ctx.createRadialGradient(sx, sy, Math.min(w, h) * 0.1, sx, sy, Math.max(w, h) * 0.52);
    spot.addColorStop(0, 'rgba(0,0,0,0)');
    spot.addColorStop(1, 'rgba(0,0,0,0.72)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, w, h);
  } else if (kind === 'ember_sparks') {
    for (let i = 0; i < 40; i++) {
      const px = ((i * 59.3 + Math.sin(timeSec * 2 + i) * 32) % w + w) % w;
      const py = h - ((i * 41.7 + timeSec * (95 + (i % 5) * 28)) % (h + 30));
      const r = 1.5 + (i % 4) * 1.1;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 130, 35, 0.85)' : 'rgba(255, 220, 80, 0.72)';
      ctx.fill();
    }
  }

  ctx.restore();
}

function applyMaskShapePath(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  mask: MaskShape
) {
  const cx = rx + rw / 2;
  const cy = ry + rh / 2;
  if (mask === 'circle') {
    const r = Math.min(rw, rh) * 0.46;
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else if (mask === 'rounded') {
    const pad = Math.min(rw, rh) * 0.04;
    const rad = Math.min(rw, rh) * 0.12;
    ctx.roundRect(rx + pad, ry + pad, rw - pad * 2, rh - pad * 2, rad);
  } else if (mask === 'diamond') {
    const rad = Math.min(rw, rh) * 0.48;
    ctx.moveTo(cx, cy - rad);
    ctx.lineTo(cx + rad * 1.1, cy);
    ctx.lineTo(cx, cy + rad);
    ctx.lineTo(cx - rad * 1.1, cy);
    ctx.closePath();
  } else if (mask === 'split_horizontal') {
    ctx.rect(rx, ry + rh * 0.14, rw, rh * 0.72);
  } else if (mask === 'heart') {
    const s = Math.min(rw, rh) * 0.42;
    ctx.moveTo(cx, cy + s * 0.78);
    ctx.bezierCurveTo(cx - s * 1.2, cy + s * 0.1, cx - s * 1.15, cy - s * 0.95, cx, cy - s * 0.35);
    ctx.bezierCurveTo(cx + s * 1.15, cy - s * 0.95, cx + s * 1.2, cy + s * 0.1, cx, cy + s * 0.78);
    ctx.closePath();
  } else {
    ctx.rect(rx, ry, rw, rh);
  }
}

function drawStickerOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  clip: TimelineClip,
  timeSec: number
) {
  const emoji = clip.stickerEmoji;
  if (!emoji) return;
  const localT = Math.max(0, timeSec - clip.startSec);
  const fadeIn = Math.min(1, localT / Math.max(0.05, clip.fadeInSec || 0.25));
  const fadeOut = Math.min(
    1,
    Math.max(0, clip.startSec + clip.durationSec - timeSec) / Math.max(0.05, clip.fadeOutSec || 0.25)
  );
  const bob = 1 + Math.sin(localT * 4) * 0.06;
  const baseSize = Math.max(36, Math.round(Math.min(w, h) * 0.14 * clip.transform.scale * bob));
  const cx = w / 2 + (clip.transform.x / 100) * w;
  const cy = h / 2 + (clip.transform.y / 100) * h;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, clip.opacity * Math.min(fadeIn, fadeOut)));
  ctx.translate(cx, cy);
  ctx.rotate((clip.transform.rotation * Math.PI) / 180);
  ctx.font = `${baseSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 12;
  ctx.fillText(emoji, 0, 0);
  ctx.restore();
}

function drawFilmstripSprockets(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  const barH = Math.round(h * 0.075);
  ctx.fillStyle = '#08090C';
  ctx.fillRect(0, 0, w, barH);
  ctx.fillRect(0, h - barH, w, barH);
  ctx.fillStyle = '#202531';
  const holeW = Math.round(barH * 0.65);
  const holeH = Math.round(barH * 0.45);
  for (let x = 20; x < w; x += holeW * 2) {
    ctx.fillRect(x, Math.round((barH - holeH) / 2), holeW, holeH);
    ctx.fillRect(x, h - barH + Math.round((barH - holeH) / 2), holeW, holeH);
  }
  ctx.restore();
}

function drawTextClip(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  clip: TimelineClip,
  timeSec: number
) {
  const cfg = clip.textConfig!;
  const localT = Math.max(0, timeSec - clip.startSec);
  const fadeIn = Math.min(1, localT / Math.max(0.05, clip.fadeInSec || 0.35));
  const fadeOut = Math.min(1, Math.max(0, clip.startSec + clip.durationSec - timeSec) / Math.max(0.05, clip.fadeOutSec || 0.35));
  const alpha = Math.min(fadeIn, fadeOut) * clip.opacity;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  const scaleFactor = h / 720;
  const fontSize = Math.max(18, Math.round(cfg.fontSize * scaleFactor));
  const subSize = Math.max(13, Math.round(fontSize * 0.44));

  let animOffsetY = 0;
  let animOffsetX = 0;
  let animScale = 1;
  let displayText = cfg.text;

  if (cfg.animation === 'fade_up') {
    animOffsetY = (1 - fadeIn) * 26 * scaleFactor;
  } else if (cfg.animation === 'slide_in') {
    animOffsetX = (1 - fadeIn) * -60 * scaleFactor;
  } else if (cfg.animation === 'scale_pop') {
    animScale = 0.8 + fadeIn * 0.2;
  } else if (cfg.animation === 'typewriter') {
    const charCount = Math.max(1, Math.floor(cfg.text.length * Math.min(1, localT / Math.min(1.6, clip.durationSec * 0.6))));
    displayText = cfg.text.slice(0, charCount);
  }

  const cx = (cfg.x / 100) * w + animOffsetX;
  const cy = (cfg.y / 100) * h + animOffsetY;

  // Dark subtle readability scrim behind main titles
  if (cfg.role === 'title' || cfg.role === 'credits') {
    const scrim = ctx.createRadialGradient(cx, cy, 10, cx, cy, w * 0.45);
    scrim.addColorStop(0, 'rgba(0,0,0,0.48)');
    scrim.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.translate(cx, cy);
  ctx.scale(animScale, animScale);

  const fontName = cfg.fontFamily.includes('Bengali') || cfg.fontFamily.includes('Hind')
    ? `"${cfg.fontFamily}", "Noto Sans Bengali", sans-serif`
    : `"${cfg.fontFamily}", "Noto Sans Bengali", sans-serif`;

  ctx.font = `700 ${fontSize}px ${fontName}`;
  ctx.textAlign = cfg.align;
  ctx.textBaseline = 'middle';

  // Lower-third backing bar
  if (cfg.animation === 'lower_third' || cfg.role === 'lower_third') {
    const metrics = ctx.measureText(displayText);
    const boxW = Math.min(w * 0.85, metrics.width + 48 * scaleFactor);
    const boxH = fontSize * 1.9;
    ctx.fillStyle = 'rgba(11, 13, 17, 0.82)';
    const bx = cfg.align === 'center' ? -boxW / 2 : cfg.align === 'right' ? -boxW : -16 * scaleFactor;
    ctx.fillRect(bx, -boxH / 2, boxW, boxH);
    ctx.fillStyle = cfg.glowColor || '#10B981';
    ctx.fillRect(bx, -boxH / 2, 5 * scaleFactor, boxH);
  }

  if (cfg.shadowBlur > 0 || cfg.animation === 'neon_glow') {
    ctx.shadowColor = cfg.animation === 'neon_glow' ? cfg.glowColor : 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = cfg.animation === 'neon_glow' ? 24 * scaleFactor : cfg.shadowBlur * scaleFactor;
  }

  if (cfg.gradientEnabled) {
    const grad = ctx.createLinearGradient(-w * 0.25, 0, w * 0.25, 0);
    grad.addColorStop(0, cfg.color);
    grad.addColorStop(1, cfg.gradientEndColor);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = cfg.color || '#FFFFFF';
  }

  if (cfg.outlineWidth > 0) {
    ctx.strokeStyle = cfg.outlineColor || '#000000';
    ctx.lineWidth = cfg.outlineWidth * scaleFactor;
    ctx.strokeText(displayText, 0, 0);
  }

  if (cfg.karaoke && displayText.trim()) {
    const words = displayText.trim().split(/\s+/);
    const activeIndex = getKaraokeActiveWordIndex(words.length, localT, clip.durationSec);
    const spaceW = ctx.measureText(' ').width;
    const totalW =
      words.reduce((acc, word) => acc + ctx.measureText(word).width, 0) +
      spaceW * Math.max(0, words.length - 1);
    let penX =
      cfg.align === 'center' ? -totalW / 2 : cfg.align === 'right' ? -totalW : 0;
    const prevAlign = ctx.textAlign;
    ctx.textAlign = 'left';

    words.forEach((word, wi) => {
      const wWidth = ctx.measureText(word).width;
      const isSpoken = wi <= activeIndex;
      const isCurrent = wi === activeIndex;

      if (isCurrent) {
        ctx.save();
        ctx.fillStyle = cfg.highlightColor || '#10B981';
        const padX = 8 * scaleFactor;
        const boxH = fontSize * 1.28;
        ctx.fillRect(penX - padX / 2, -boxH / 2, wWidth + padX, boxH);
        ctx.restore();
      }

      if (cfg.outlineWidth > 0) {
        ctx.strokeStyle = cfg.outlineColor || '#000000';
        ctx.lineWidth = cfg.outlineWidth * scaleFactor;
        ctx.strokeText(word, penX, 0);
      }

      ctx.fillStyle = isCurrent
        ? '#05070A'
        : isSpoken
          ? cfg.highlightColor || '#10B981'
          : 'rgba(255,255,255,0.65)';
      ctx.fillText(word, penX, 0);
      penX += wWidth + spaceW;
    });

    ctx.textAlign = prevAlign;
  } else {
    ctx.fillText(displayText, 0, 0);
  }

  if (cfg.subtitle && cfg.subtitle.trim()) {
    ctx.font = `500 ${subSize}px ${fontName}`;
    ctx.fillStyle = 'rgba(241, 243, 247, 0.88)';
    ctx.shadowBlur = 10 * scaleFactor;
    ctx.fillText(cfg.subtitle.trim(), 0, fontSize * 0.82);
  }

  ctx.restore();
}

export function getKaraokeActiveWordIndex(
  wordCount: number,
  localT: number,
  durationSec: number
): number {
  if (wordCount <= 1) return 0;
  const progress = Math.max(0, Math.min(0.9999, localT / Math.max(0.1, durationSec)));
  return Math.min(wordCount - 1, Math.floor(progress * wordCount));
}

/**
 * Renders a lightweight JPEG thumbnail data URL from a project at the given timestamp.
 */
export function captureCanvasThumbnail(
  project: ProjectData,
  mediaMap: Map<string, MediaItem>,
  timeSec = 0.8,
  width = 320,
  height = 180
): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    renderProjectFrame(ctx, width, height, project, mediaMap, timeSec, true);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return null;
  }
}

/**
 * Decodes real audio peak bars from a blob/object URL for waveform visualization.
 */
export async function decodeAudioPeaksFromUrl(
  url: string,
  bars = 36
): Promise<number[]> {
  try {
    const res = await fetch(url);
    const buf = await res.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return [];
    const ctx = new AudioCtx();
    const decoded = await ctx.decodeAudioData(buf);
    const channel = decoded.getChannelData(0);
    const step = Math.max(1, Math.floor(channel.length / bars));
    const peaks: number[] = [];
    for (let i = 0; i < bars; i++) {
      let maxVal = 0;
      const start = i * step;
      const end = Math.min(channel.length, start + step);
      for (let j = start; j < end; j += Math.max(1, Math.floor(step / 64))) {
        const v = Math.abs(channel[j]);
        if (v > maxVal) maxVal = v;
      }
      peaks.push(Math.max(0.08, Math.min(1, Number(maxVal.toFixed(3)))));
    }
    void ctx.close();
    return peaks;
  } catch {
    return [];
  }
}
