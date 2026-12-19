export type StudioView =
  | 'home'
  | 'templates'
  | 'auto'
  | 'editor'
  | 'audio'
  | 'ai'
  | 'projects'
  | 'media'
  | 'settings';

export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5' | '4:3' | 'custom';

export type TemplateCategory =
  | 'slideshow'
  | 'cinematic'
  | 'social'
  | 'business'
  | 'montage'
  | 'fx';

export type SocialPlatform = 'YouTube' | 'Facebook' | 'Instagram' | 'TikTok' | 'General';

export type TransitionType =
  | 'crossfade'
  | 'slide_left'
  | 'slide_up'
  | 'zoom_in'
  | 'wipe_right'
  | 'glitch'
  | 'film_burn'
  | 'split_reveal'
  | 'whip_pan'
  | 'flash_white'
  | 'spin_zoom'
  | 'rgb_split'
  | 'luma_fade'
  | 'curtain_open'
  | 'ripple_wave'
  | 'pixel_dissolve';

export type MotionPreset =
  | 'ken_burns_in'
  | 'ken_burns_out'
  | 'pan_left'
  | 'pan_right'
  | 'tilt_up'
  | 'orbit_3d'
  | 'pulse_beat'
  | 'static'
  | 'shake_bass'
  | 'zoom_bounce'
  | 'tilt_swing'
  | 'flash_zoom'
  | 'drift_diagonal';

export type TextAnimation =
  | 'fade_up'
  | 'cinematic_tracking'
  | 'typewriter'
  | 'slide_in'
  | 'scale_pop'
  | 'neon_glow'
  | 'lower_third';

export type LayoutMode = 'single' | 'split_2' | 'grid_4' | 'pip' | 'polaroid' | 'filmstrip';

export type OverlayKind =
  | 'none'
  | 'particles'
  | 'light_leak'
  | 'film_grain'
  | 'bokeh'
  | 'scanlines'
  | 'vignette_frame'
  | 'neon_border'
  | 'confetti'
  | 'snow'
  | 'rain_streaks'
  | 'golden_dust'
  | 'prism_flare'
  | 'vhs_tape'
  | 'camera_shake'
  | 'rgb_pulse'
  | 'spotlight'
  | 'ember_sparks';

export type BlendMode = 'source-over' | 'screen' | 'multiply' | 'overlay' | 'lighten';

export type MaskShape =
  | 'none'
  | 'circle'
  | 'rounded'
  | 'heart'
  | 'diamond'
  | 'split_horizontal';

export interface ProjectMarker {
  id: string;
  timeSec: number;
  label: string;
  color?: string;
}

export type ColorPresetName =
  | 'natural'
  | 'teal_orange'
  | 'warm_vintage'
  | 'monochrome'
  | 'vibrant_social'
  | 'moody_dark';

export type KeyframeEasing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';
export type SpeedCurveMode = 'constant' | 'ramp_in' | 'ramp_out' | 'pulse';
export type AudioEQPreset = 'flat' | 'voice_clarity' | 'bass_boost' | 'cinema_warm';

export interface VisualEffectConfig {
  preset: ColorPresetName;
  brightness: number; // -50 to 50 (0 default)
  contrast: number; // -50 to 50 (0 default)
  saturation: number; // -100 to 100 (0 default)
  temperature: number; // -50 to 50 (0 default)
  blur: number; // 0 to 20
  vignette: number; // 0 to 100
  filmGrain: number; // 0 to 100
  glow: number; // 0 to 100
  sharpen: number; // 0 to 100
  chromaKeyEnabled?: boolean;
  chromaKeyColor?: string;
  chromaKeyTolerance?: number; // 10 to 140
  aiBackgroundRemove?: boolean;
  subjectFocusX?: number; // 0 to 100 (50 = center)
  subjectFocusY?: number; // 0 to 100 (45 = upper-center portrait bias)
  lutName?: string;
  lutSize?: number;
  lutData?: number[]; // flattened RGB triplets length = lutSize^3 * 3
  lutIntensity?: number; // 0 to 100
}

export interface Keyframe {
  id: string;
  timeOffsetSec: number; // relative to clip start
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  easing?: KeyframeEasing;
}

export interface TextStyleConfig {
  text: string;
  subtitle?: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  gradientEnabled: boolean;
  gradientEndColor: string;
  outlineColor: string;
  outlineWidth: number;
  shadowBlur: number;
  glowColor: string;
  letterSpacing: number;
  align: 'left' | 'center' | 'right';
  x: number; // normalized 0..100
  y: number; // normalized 0..100
  animation: TextAnimation;
  role: 'title' | 'subtitle' | 'lower_third' | 'caption' | 'credits';
  karaoke?: boolean;
  highlightColor?: string;
}

export interface VideoTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  subCategory: string;
  platform?: SocialPlatform;
  description: string;
  defaultAspectRatio: AspectRatio;
  defaultDurationSec: number;
  recommendedMediaCount: number;
  supportsPhotos: boolean;
  supportsVideos: boolean;
  transition: TransitionType;
  transitionDurationSec: number;
  motionPreset: MotionPreset;
  textAnimation: TextAnimation;
  colorPreset: ColorPresetName;
  overlayEffect: OverlayKind;
  layoutMode: LayoutMode;
  blendMode?: BlendMode;
  maskShape?: MaskShape;
  blurredBgFill?: boolean;
  accentColor: string;
  bgColor: string;
  fontFamily: string;
  previewImage: string;
  musicTrackId: string;
  isTrending?: boolean;
  isRecommended?: boolean;
}

export interface MediaItem {
  id: string;
  name: string;
  type: 'image' | 'video' | 'audio';
  mimeType: string;
  url: string;
  thumbnailUrl?: string;
  proxyUrl?: string;
  cloudUrl?: string;
  waveform?: number[];
  width?: number;
  height?: number;
  durationSec?: number;
  sizeBytes: number;
  createdAt: number;
  isFavorite: boolean;
  isBuiltIn?: boolean;
  blob?: Blob;
}

export type TrackType = 'video' | 'image' | 'text' | 'overlay' | 'audio';

export interface TimelineTrack {
  id: string;
  name: string;
  type: TrackType;
  muted: boolean;
  locked: boolean;
  visible: boolean;
}

export interface TimelineClip {
  id: string;
  trackId: string;
  mediaId?: string;
  type: TrackType;
  label: string;
  startSec: number;
  durationSec: number;
  trimStartSec: number;
  speed: number;
  speedCurve?: SpeedCurveMode;
  opacity: number; // 0 to 1
  volume: number; // 0 to 1.5
  fadeInSec: number;
  fadeOutSec: number;
  muted: boolean;
  eqPreset?: AudioEQPreset;
  eqGainLow?: number; // -12 to +12 dB
  eqGainMid?: number; // -12 to +12 dB
  eqGainHigh?: number; // -12 to +12 dB
  transform: {
    x: number; // offset % (-50 to 50)
    y: number; // offset % (-50 to 50)
    scale: number; // 0.2 to 3
    rotation: number; // -180 to 180
  };
  flipH: boolean;
  flipV: boolean;
  blendMode?: BlendMode;
  maskShape?: MaskShape;
  blurredBgFill?: boolean;
  linkedGroupId?: string;
  freezeFrameUrl?: string;
  crop: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  transitionIn: TransitionType;
  transitionDurationSec: number;
  motionPreset: MotionPreset;
  effects: VisualEffectConfig;
  textConfig?: TextStyleConfig;
  overlayKind?: OverlayKind;
  stickerEmoji?: string;
  audioTrackId?: string; // built-in music or sfx id
  autoDuck?: boolean;
  keyframes: Keyframe[];
}

export type CustomizationLevel = 'quick' | 'advanced' | 'professional';

export interface AutoStudioConfig {
  templateId: string;
  customizationLevel: CustomizationLevel;
  title: string;
  subtitle: string;
  outroText: string;
  fontFamily: string;
  textColor: string;
  textAnimation: TextAnimation;
  aspectRatio: AspectRatio;
  customWidth: number;
  customHeight: number;
  targetDurationSec: number;
  clipDurationSec: number;
  transition: TransitionType;
  transitionDurationSec: number;
  motionPreset: MotionPreset;
  colorPreset: ColorPresetName;
  overlayEffect: OverlayKind;
  bgColor: string;
  speed: number;
  musicTrackId: string;
  musicVolume: number;
  sfxEnabled: boolean;
  autoDuckMusic?: boolean;
  showIntro: boolean;
  showOutro: boolean;
  watermarkText: string;
  showWatermark: boolean;
  logoPosition: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  imageScaleMode: 'cover' | 'contain';
}

export interface ProjectData {
  version: string;
  id: string;
  name: string;
  templateId: string;
  aspectRatio: AspectRatio;
  customWidth: number;
  customHeight: number;
  fps: 24 | 25 | 30 | 50 | 60;
  durationSec: number;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  mediaIds: string[];
  markers?: ProjectMarker[];
  autoConfig: AutoStudioConfig;
  cloudMediaLinks?: Record<
    string,
    { url: string; name: string; type: 'image' | 'video' | 'audio'; mimeType: string }
  >;
  createdAt: number;
  updatedAt: number;
  thumbnailDataUrl?: string;
}

export interface BrandKit {
  id: string;
  name: string;
  watermarkText: string;
  accentColor: string;
  fontFamily: string;
  logoPosition: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  updatedAt: number;
}

export type ExportResolution = '480p' | '720p' | '1080p' | '1440p' | '2160p';
export type ExportFormat = 'mp4-h264' | 'mp4-h265' | 'mov' | 'webm' | 'gif';
export type ExportQualityPreset = 'draft' | 'standard' | 'high' | 'master';

export interface ExportProfile {
  fileName: string;
  aspectRatio: AspectRatio;
  resolution: ExportResolution;
  fps: 24 | 25 | 30 | 50 | 60;
  format: ExportFormat;
  quality: ExportQualityPreset;
  videoBitrateMbps: number;
  audioBitrateKbps: 128 | 192 | 320;
}

export interface ExportHistoryItem {
  id: string;
  projectName: string;
  fileName: string;
  format: ExportFormat;
  resolution: ExportResolution;
  fps: number;
  durationSec: number;
  fileSizeBytes: number;
  createdAt: number;
  blobUrl?: string;
}

export interface BuiltInAudioTrack {
  id: string;
  title: string;
  artist: string;
  category: 'music' | 'sfx';
  mood: string;
  durationSec: number;
  bpm: number;
  synthPreset: string;
  waveform: number[];
}

export interface AIPlanResult {
  templateId: string;
  category: string;
  title: string;
  subtitle: string;
  outroText: string;
  aspectRatio: AspectRatio;
  durationSeconds: number;
  transitionStyle: TransitionType;
  musicMood: string;
  colorPreset: ColorPresetName;
  hashtags: string[];
  caption: string;
  description: string;
  script: string;
  scenes: Array<{
    sceneNumber: number;
    durationSec: number;
    headline: string;
    visualNote: string;
    motion: string;
  }>;
}
