import {
  AspectRatio,
  AutoStudioConfig,
  ColorPresetName,
  MediaItem,
  OverlayKind,
  ProjectData,
  TimelineClip,
  TimelineTrack,
  VideoTemplate,
  VisualEffectConfig,
} from '../types/studio';
import { TEMPLATE_LIBRARY } from '../data/templates';
import { processClipWithWebGLFx } from './webglFx';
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

// Media element caches for zero-flicker 60fps canvas rendering
const imageCache = new Map<string, HTMLImageElement>();
const videoCache = new Map<string, HTMLVideoElement>();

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
  useProxy = false
) {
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
  if (!media) return;

  let source: CanvasImageSource | null = null;
  let srcW = 1920;
  let srcH = 1080;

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

  if (inTrans) {
    switch (clip.transitionIn) {
      case 'crossfade':
      case 'film_burn':
        transAlpha = easeOut;
        break;
      case 'slide_left':
        transX = (1 - easeOut) * rw;
        break;
      case 'slide_up':
        transY = (1 - easeOut) * rh;
        break;
      case 'zoom_in':
        transScale = 0.85 + easeOut * 0.15;
        transAlpha = easeOut;
        break;
      case 'wipe_right':
      case 'split_reveal':
      case 'glitch':
        break;
    }
  }

  ctx.save();
  ctx.beginPath();

  // Wipe / Split Reveal clipping
  if (inTrans && clip.transitionIn === 'wipe_right') {
    ctx.rect(rx, ry, rw * easeOut, rh);
  } else if (inTrans && clip.transitionIn === 'split_reveal') {
    const halfW = (rw / 2) * easeOut;
    ctx.rect(rx + rw / 2 - halfW, ry, halfW * 2, rh);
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
  ctx.rotate(((kfRot + motionRot) * Math.PI) / 180);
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

  // Film Burn Flash
  if (inTrans && clip.transitionIn === 'film_burn') {
    ctx.save();
    const flash = Math.sin(tp * Math.PI) * 0.45;
    const burnGrad = ctx.createRadialGradient(rx + rw * 0.7, ry + rh * 0.3, 10, rx + rw * 0.5, ry + rh * 0.5, rw * 0.8);
    burnGrad.addColorStop(0, `rgba(255, 190, 95, ${flash})`);
    burnGrad.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = burnGrad;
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
  }

  ctx.restore();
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
