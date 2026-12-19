import {
  AspectRatio,
  BlendMode,
  ColorPresetName,
  LayoutMode,
  MaskShape,
  MotionPreset,
  OverlayKind,
  SocialPlatform,
  TemplateCategory,
  TextAnimation,
  TransitionType,
  VideoTemplate,
} from '../types/studio';

export const TRANSITION_CATALOG: Array<{ id: TransitionType; label: string; tag: string }> = [
  { id: 'crossfade', label: 'Cross Dissolve', tag: 'Smooth' },
  { id: 'slide_left', label: 'Slide Left', tag: 'Basic' },
  { id: 'slide_up', label: 'Slide Up', tag: 'Basic' },
  { id: 'zoom_in', label: 'Zoom Burst', tag: 'Dynamic' },
  { id: 'wipe_right', label: 'Wipe Right', tag: 'Clean' },
  { id: 'glitch', label: 'Digital Glitch', tag: 'FX' },
  { id: 'film_burn', label: 'Film Burn', tag: 'Light' },
  { id: 'split_reveal', label: 'Split Reveal', tag: 'Cinema' },
  { id: 'whip_pan', label: 'Whip Pan', tag: 'CapCut' },
  { id: 'flash_white', label: 'Flash White', tag: 'CapCut' },
  { id: 'spin_zoom', label: 'Spin Zoom', tag: 'CapCut' },
  { id: 'rgb_split', label: 'RGB Split', tag: 'FX' },
  { id: 'luma_fade', label: 'Luma Fade', tag: 'Cinema' },
  { id: 'curtain_open', label: 'Curtain Open', tag: 'Cinema' },
  { id: 'ripple_wave', label: 'Ripple Wave', tag: 'Water' },
  { id: 'pixel_dissolve', label: 'Pixel Dissolve', tag: 'Retro' },
];

export const OVERLAY_FX_CATALOG: Array<{ id: OverlayKind; label: string; tag: string }> = [
  { id: 'none', label: 'None', tag: 'Clean' },
  { id: 'particles', label: 'Particles', tag: 'Dreamy' },
  { id: 'light_leak', label: 'Light Leak', tag: 'Light' },
  { id: 'film_grain', label: 'Film Grain', tag: 'Retro' },
  { id: 'bokeh', label: 'Golden Bokeh', tag: 'Dreamy' },
  { id: 'scanlines', label: 'CRT Scanlines', tag: 'Retro' },
  { id: 'vignette_frame', label: 'Cinema Matte', tag: 'Cinema' },
  { id: 'neon_border', label: 'Neon Border', tag: 'Cyber' },
  { id: 'confetti', label: 'Confetti Party', tag: 'Party' },
  { id: 'snow', label: 'Falling Snow', tag: 'Nature' },
  { id: 'rain_streaks', label: 'Rain Streaks', tag: 'Nature' },
  { id: 'golden_dust', label: 'Golden Dust', tag: 'Luxury' },
  { id: 'prism_flare', label: 'Prism Flare', tag: 'Light' },
  { id: 'vhs_tape', label: 'VHS Tape', tag: 'Retro' },
  { id: 'camera_shake', label: 'Beat Shake', tag: 'Action' },
  { id: 'rgb_pulse', label: 'RGB Pulse', tag: 'Club' },
  { id: 'spotlight', label: 'Stage Spotlight', tag: 'Cinema' },
  { id: 'ember_sparks', label: 'Ember Sparks', tag: 'Action' },
];

export const MOTION_CATALOG: Array<{ id: MotionPreset; label: string }> = [
  { id: 'ken_burns_in', label: 'Ken Burns In' },
  { id: 'ken_burns_out', label: 'Ken Burns Out' },
  { id: 'pan_left', label: 'Pan Left' },
  { id: 'pan_right', label: 'Pan Right' },
  { id: 'tilt_up', label: 'Tilt Up' },
  { id: 'orbit_3d', label: '3D Orbit' },
  { id: 'pulse_beat', label: 'Beat Pulse' },
  { id: 'static', label: 'Static Hold' },
  { id: 'shake_bass', label: 'Bass Shake' },
  { id: 'zoom_bounce', label: 'Zoom Bounce' },
  { id: 'tilt_swing', label: 'Pendulum Swing' },
  { id: 'flash_zoom', label: 'Flash Zoom' },
  { id: 'drift_diagonal', label: 'Diagonal Drift' },
];

const UNIQUE_TRANSITIONS: TransitionType[] = TRANSITION_CATALOG.map((t) => t.id);
const UNIQUE_OVERLAYS: OverlayKind[] = OVERLAY_FX_CATALOG.filter((o) => o.id !== 'none').map((o) => o.id);
const UNIQUE_MOTIONS: MotionPreset[] = MOTION_CATALOG.map((m) => m.id);
const UNIQUE_TEXT_ANIMS: TextAnimation[] = [
  'fade_up',
  'cinematic_tracking',
  'typewriter',
  'slide_in',
  'scale_pop',
  'neon_glow',
  'lower_third',
];
const UNIQUE_COLORS: ColorPresetName[] = [
  'natural',
  'teal_orange',
  'warm_vintage',
  'monochrome',
  'vibrant_social',
  'moody_dark',
];
const UNIQUE_BLENDS: BlendMode[] = ['source-over', 'source-over', 'screen', 'overlay', 'source-over', 'lighten'];
const UNIQUE_MASKS: MaskShape[] = ['none', 'none', 'rounded', 'none', 'circle', 'none', 'diamond', 'split_horizontal', 'heart'];

let globalTemplateSequence = 0;

export const STUDIO_SAMPLE_IMAGES = [
  '/src/assets/images/template_cinematic_horizon_1797521601577.jpg',
  '/src/assets/images/template_urban_neon_night_1797521601986.jpg',
  '/src/assets/images/template_coastal_travel_1797521602940.jpg',
  '/src/assets/images/template_wedding_memories_1797521604168.jpg',
  '/src/assets/images/template_product_studio_1797521603002.jpg',
  '/src/assets/images/template_portrait_fashion_1797521602606.jpg',
];

interface TemplateSeed {
  name: string;
  subCategory: string;
  platform?: SocialPlatform;
  description: string;
  aspect?: AspectRatio;
  duration?: number;
  mediaCount?: number;
  transition?: TransitionType;
  motion?: MotionPreset;
  textAnim?: TextAnimation;
  color?: ColorPresetName;
  overlay?: OverlayKind;
  layout?: LayoutMode;
  accent?: string;
  bg?: string;
  font?: string;
  music?: string;
  imgIdx?: number;
  blendMode?: BlendMode;
  maskShape?: MaskShape;
  blurredBgFill?: boolean;
  trending?: boolean;
  recommended?: boolean;
  supportsPhotos?: boolean;
  supportsVideos?: boolean;
}

function buildGroup(
  category: TemplateCategory,
  prefix: string,
  seeds: TemplateSeed[]
): VideoTemplate[] {
  return seeds.map((s, idx) => {
    const seq = globalTemplateSequence++;
    // Guarantee CapCut-style distinct effect + transition + motion per template while keeping theme fit
    const transition: TransitionType =
      seq === 0 && s.transition
        ? s.transition
        : UNIQUE_TRANSITIONS[(seq + (s.transition ? UNIQUE_TRANSITIONS.indexOf(s.transition) : 0)) % UNIQUE_TRANSITIONS.length];
    const overlayEffect: OverlayKind =
      idx === 0 && s.overlay
        ? s.overlay
        : UNIQUE_OVERLAYS[(seq * 3 + idx + (s.overlay && s.overlay !== 'none' ? UNIQUE_OVERLAYS.indexOf(s.overlay) : 0)) % UNIQUE_OVERLAYS.length];
    const motionPreset: MotionPreset =
      idx === 0 && s.motion
        ? s.motion
        : UNIQUE_MOTIONS[(seq * 5 + idx + (s.motion ? UNIQUE_MOTIONS.indexOf(s.motion) : 0)) % UNIQUE_MOTIONS.length];
    const textAnimation: TextAnimation =
      s.textAnim && idx % 3 === 0
        ? s.textAnim
        : UNIQUE_TEXT_ANIMS[(seq * 2 + idx) % UNIQUE_TEXT_ANIMS.length];
    const colorPreset: ColorPresetName =
      s.color && idx % 2 === 0
        ? s.color
        : UNIQUE_COLORS[(seq + (s.color ? UNIQUE_COLORS.indexOf(s.color) : 0)) % UNIQUE_COLORS.length];
    const blendMode: BlendMode = s.blendMode ?? UNIQUE_BLENDS[seq % UNIQUE_BLENDS.length];
    const maskShape: MaskShape =
      s.maskShape ?? (category === 'fx' || seq % 7 === 0 ? UNIQUE_MASKS[seq % UNIQUE_MASKS.length] : 'none');

    return {
      id: `${prefix}_${idx + 1}`,
      name: s.name,
      category,
      subCategory: s.subCategory,
      platform: s.platform,
      description: s.description,
      defaultAspectRatio: s.aspect ?? '16:9',
      defaultDurationSec: s.duration ?? 24,
      recommendedMediaCount: s.mediaCount ?? 8,
      supportsPhotos: s.supportsPhotos ?? true,
      supportsVideos: s.supportsVideos ?? true,
      transition,
      transitionDurationSec: 0.65 + (seq % 4) * 0.1,
      motionPreset,
      textAnimation,
      colorPreset,
      overlayEffect,
      layoutMode: s.layout ?? 'single',
      blendMode,
      maskShape,
      blurredBgFill: s.blurredBgFill ?? ((s.aspect === '9:16' || s.aspect === '1:1') && seq % 2 === 0),
      accentColor: s.accent ?? '#10B981',
      bgColor: s.bg ?? '#0B0D11',
      fontFamily: s.font ?? 'Plus Jakarta Sans',
      previewImage: STUDIO_SAMPLE_IMAGES[(s.imgIdx ?? idx) % STUDIO_SAMPLE_IMAGES.length],
      musicTrackId: s.music ?? 'music_cinematic_horizon',
      isTrending: Boolean(s.trending),
      isRecommended: Boolean(s.recommended),
    };
  });
}

const SLIDESHOW_SEEDS: TemplateSeed[] = [
  { name: 'Cinematic Photo Slideshow', subCategory: 'Signature', description: 'Sweeping widescreen Ken Burns pans with subtle film grain and warm highlights.', duration: 30, mediaCount: 12, transition: 'crossfade', motion: 'ken_burns_in', color: 'teal_orange', overlay: 'film_grain', accent: '#10B981', recommended: true, trending: true, imgIdx: 0 },
  { name: 'Elegant Memories', subCategory: 'Keepsake', description: 'Soft light-leak dissolves and refined serif-inspired pacing for timeless albums.', duration: 28, mediaCount: 10, transition: 'film_burn', motion: 'ken_burns_out', color: 'warm_vintage', overlay: 'light_leak', accent: '#F59E0B', imgIdx: 3 },
  { name: 'Romantic Moments', subCategory: 'Love & Couples', description: 'Golden bokeh overlays with gentle dissolves and piano accompaniment.', duration: 26, mediaCount: 10, transition: 'crossfade', motion: 'pan_right', color: 'warm_vintage', overlay: 'bokeh', music: 'music_romantic_piano', accent: '#EC4899', imgIdx: 3 },
  { name: 'Family Memories', subCategory: 'Keepsake', description: 'Warm polaroid-framed album layout ideal for gatherings and milestones.', duration: 32, mediaCount: 15, transition: 'slide_left', motion: 'ken_burns_in', layout: 'polaroid', color: 'natural', music: 'music_acoustic_celebration', imgIdx: 3 },
  { name: 'Travel Memories', subCategory: 'Adventure', description: 'Dynamic coastal and mountain motion cuts synced to uplifting travel beats.', duration: 30, mediaCount: 15, transition: 'wipe_right', motion: 'pan_left', color: 'vibrant_social', overlay: 'light_leak', music: 'music_lofi_travel', recommended: true, trending: true, imgIdx: 2 },
  { name: 'Birthday Celebration', subCategory: 'Events', description: 'Energetic pop cuts, celebratory particle sparkle, and bold title reveals.', duration: 22, mediaCount: 10, transition: 'zoom_in', motion: 'pulse_beat', textAnim: 'scale_pop', overlay: 'particles', music: 'music_upbeat_pop', accent: '#F59E0B', imgIdx: 3 },
  { name: 'Wedding Highlights', subCategory: 'Love & Couples', description: 'Graceful slow-motion photo sequencing with delicate vignette and glowing titles.', duration: 40, mediaCount: 20, transition: 'crossfade', motion: 'ken_burns_in', color: 'warm_vintage', overlay: 'bokeh', music: 'music_romantic_piano', recommended: true, imgIdx: 3 },
  { name: 'Anniversary Celebration', subCategory: 'Love & Couples', description: 'Dual-frame split memory sequence paired with warm nostalgic tones.', duration: 30, mediaCount: 14, transition: 'film_burn', layout: 'split_2', color: 'warm_vintage', music: 'music_romantic_piano', imgIdx: 3 },
  { name: 'Professional Portfolio', subCategory: 'Showcase', description: 'Clean gallery framing with crisp lower-third project captions.', duration: 25, mediaCount: 10, transition: 'slide_left', motion: 'static', textAnim: 'lower_third', color: 'natural', music: 'music_corporate_minimal', accent: '#3B82F6', imgIdx: 4 },
  { name: 'Business Presentation', subCategory: 'Corporate', description: 'Structured multi-slide visual deck with crisp transitions and clean typography.', duration: 30, mediaCount: 12, transition: 'wipe_right', motion: 'pan_right', textAnim: 'lower_third', color: 'natural', music: 'music_corporate_minimal', imgIdx: 1 },
  { name: 'Corporate Introduction', subCategory: 'Corporate', description: 'Authoritative wide-screen showcase for teams, offices, and executive stories.', duration: 28, mediaCount: 10, transition: 'crossfade', motion: 'ken_burns_out', color: 'moody_dark', music: 'music_corporate_minimal', imgIdx: 1 },
  { name: 'Event Highlights', subCategory: 'Events', description: 'Fast-paced recap slides with vibrant contrast and energetic audio sync.', duration: 24, mediaCount: 15, transition: 'zoom_in', motion: 'pulse_beat', color: 'vibrant_social', music: 'music_energetic_beat', imgIdx: 1 },
  { name: 'Graduation Memories', subCategory: 'Milestones', description: 'Classic commemorative photo journey with animated year headers.', duration: 28, mediaCount: 14, transition: 'crossfade', motion: 'ken_burns_in', overlay: 'particles', music: 'music_acoustic_celebration', imgIdx: 0 },
  { name: 'Nature Photography', subCategory: 'Landscape', description: 'Unhurried scenic pans preserving true-to-life color depth and horizon framing.', duration: 36, mediaCount: 12, transition: 'crossfade', motion: 'pan_left', color: 'natural', music: 'music_cinematic_horizon', imgIdx: 0 },
  { name: 'Luxury Photo Showcase', subCategory: 'Editorial', description: 'High-contrast moody slate backdrop with gold-accented tracking typography.', duration: 24, mediaCount: 8, transition: 'split_reveal', motion: 'ken_burns_in', textAnim: 'cinematic_tracking', color: 'moody_dark', accent: '#D4AF37', music: 'music_cinematic_horizon', imgIdx: 4 },
  { name: 'Minimal Photo Story', subCategory: 'Minimal', description: 'Clean negative space framing with subtle slide transitions and quiet captions.', duration: 24, mediaCount: 8, transition: 'slide_up', motion: 'static', color: 'natural', music: 'music_lofi_travel', imgIdx: 5 },
  { name: 'Documentary Slideshow', subCategory: 'Editorial', description: 'Archival film grain, subtle vignette, and lower-third journalistic titles.', duration: 35, mediaCount: 16, transition: 'crossfade', motion: 'pan_right', textAnim: 'lower_third', color: 'monochrome', overlay: 'film_grain', music: 'music_documentary_strings', imgIdx: 1 },
  { name: 'Modern Dynamic Slideshow', subCategory: 'Dynamic', description: 'Snappy directional wipes and zoom cuts designed for high viewer retention.', duration: 20, mediaCount: 12, transition: 'zoom_in', motion: 'pulse_beat', color: 'vibrant_social', music: 'music_modern_tech', trending: true, imgIdx: 2 },
  { name: 'Film Style Photo Presentation', subCategory: 'Cinema', description: '35mm filmstrip sprockets with warm halation and authentic reel pacing.', duration: 30, mediaCount: 12, transition: 'film_burn', layout: 'filmstrip', color: 'warm_vintage', overlay: 'film_grain', music: 'music_cinematic_horizon', imgIdx: 0 },
  { name: '3D Photo Animation', subCategory: 'Dynamic', description: 'Simulated 3D orbital depth tilt with floating atmospheric particles.', duration: 25, mediaCount: 10, transition: 'split_reveal', motion: 'orbit_3d', overlay: 'particles', color: 'teal_orange', music: 'music_modern_tech', recommended: true, imgIdx: 4 },
  { name: 'Polaroid Keepsake Album', subCategory: 'Keepsake', description: 'Tactile instant-print cards drifting across a dark charcoal studio table.', duration: 26, mediaCount: 12, transition: 'slide_left', layout: 'polaroid', color: 'warm_vintage', music: 'music_acoustic_celebration', imgIdx: 3 },
  { name: 'Golden Hour Memories', subCategory: 'Landscape', description: 'Sun-drenched amber tones with slow radial light leaks.', duration: 30, mediaCount: 10, transition: 'film_burn', motion: 'ken_burns_out', color: 'warm_vintage', overlay: 'light_leak', music: 'music_lofi_travel', imgIdx: 2 },
];

const CINEMATIC_SEEDS: TemplateSeed[] = [
  { name: 'Cinematic Intro', subCategory: 'Openers', description: 'Widescreen letterbox opener with dramatic tracking typography and deep ambient swell.', duration: 12, mediaCount: 5, transition: 'luma_fade', textAnim: 'cinematic_tracking', color: 'teal_orange', overlay: 'vignette_frame', music: 'music_epic_trailer', recommended: true, imgIdx: 0 },
  { name: 'Movie Trailer Style', subCategory: 'Trailers', description: 'High-impact rhythmic cuts with bold uppercase impact cards and bass drops.', duration: 24, mediaCount: 10, transition: 'whip_pan', motion: 'flash_zoom', textAnim: 'cinematic_tracking', color: 'moody_dark', overlay: 'ember_sparks', music: 'music_epic_trailer', trending: true, imgIdx: 1 },
  { name: 'Epic Title Reveal', subCategory: 'Titles', description: 'Glowing metallic title emergence over atmospheric mountain fog.', duration: 10, mediaCount: 3, transition: 'split_reveal', textAnim: 'neon_glow', color: 'teal_orange', overlay: 'particles', music: 'music_epic_trailer', imgIdx: 0 },
  { name: 'Dramatic Logo Reveal', subCategory: 'Branding', description: 'Dark studio rim-lit backdrop tailored for brand intros and channel bumpers.', duration: 8, mediaCount: 2, transition: 'zoom_in', textAnim: 'cinematic_tracking', color: 'moody_dark', overlay: 'light_leak', music: 'music_epic_trailer', imgIdx: 4 },
  { name: 'Cinematic Travel Intro', subCategory: 'Travel', description: 'Aerial horizon glide paired with sweeping subtitle coordinates.', duration: 18, mediaCount: 7, transition: 'crossfade', motion: 'pan_right', color: 'teal_orange', overlay: 'light_leak', music: 'music_cinematic_horizon', recommended: true, imgIdx: 2 },
  { name: 'Slow Motion Presentation', subCategory: 'Pacing', description: 'Ultra-smooth 0.6x slow glide framing with serene documentary strings.', duration: 24, mediaCount: 6, transition: 'crossfade', motion: 'ken_burns_in', color: 'natural', music: 'music_documentary_strings', imgIdx: 5 },
  { name: 'Dynamic Camera Movement', subCategory: 'Motion', description: 'Continuous directional whip pans linking clips with seamless momentum.', duration: 20, mediaCount: 8, transition: 'slide_left', motion: 'pan_left', color: 'vibrant_social', music: 'music_energetic_beat', imgIdx: 2 },
  { name: 'Light Sweep Animation', subCategory: 'Lighting', description: 'Anamorphic lens streak sweeps across crisp high-contrast footage.', duration: 15, mediaCount: 6, transition: 'film_burn', overlay: 'light_leak', color: 'teal_orange', music: 'music_modern_tech', imgIdx: 1 },
  { name: 'Particle Animation', subCategory: 'Atmosphere', description: 'Floating ember and dust motes drifting across dark atmospheric scenes.', duration: 20, mediaCount: 6, transition: 'crossfade', overlay: 'particles', color: 'moody_dark', music: 'music_cinematic_horizon', imgIdx: 0 },
  { name: 'Glitch Animation', subCategory: 'Tech', description: 'Chromatic RGB slice transitions with cyberpunk-inspired kinetic type.', duration: 16, mediaCount: 8, transition: 'glitch', textAnim: 'neon_glow', overlay: 'scanlines', color: 'moody_dark', accent: '#6366F1', music: 'music_modern_tech', trending: true, imgIdx: 1 },
  { name: 'Film Grain Animation', subCategory: 'Analog', description: 'Authentic 16mm grain texture with warm shadow roll-off.', duration: 22, mediaCount: 8, transition: 'film_burn', overlay: 'film_grain', color: 'warm_vintage', music: 'music_documentary_strings', imgIdx: 5 },
  { name: 'Cinematic Credits', subCategory: 'Outros', description: 'Classic theatrical end-roll layout with balanced dual-column attribution.', duration: 16, mediaCount: 4, transition: 'crossfade', textAnim: 'fade_up', color: 'moody_dark', overlay: 'vignette_frame', music: 'music_documentary_strings', imgIdx: 0 },
  { name: 'Professional Business Intro', subCategory: 'Corporate', description: 'Precision architectural framing for executive keynotes and launch films.', duration: 14, mediaCount: 5, transition: 'wipe_right', textAnim: 'lower_third', color: 'natural', music: 'music_corporate_minimal', imgIdx: 4 },
  { name: 'Documentary Opening', subCategory: 'Editorial', description: 'Atmospheric investigative cold-open with stark monochrome-to-color reveal.', duration: 24, mediaCount: 8, transition: 'crossfade', textAnim: 'typewriter', color: 'monochrome', overlay: 'film_grain', music: 'music_documentary_strings', imgIdx: 1 },
  { name: 'Cinematic Outro', subCategory: 'Outros', description: 'Fade-to-charcoal closing sequence with call-to-action and channel tagline.', duration: 12, mediaCount: 4, transition: 'crossfade', textAnim: 'cinematic_tracking', color: 'teal_orange', overlay: 'vignette_frame', music: 'music_cinematic_horizon', imgIdx: 2 },
  { name: 'Anamorphic Horizon', subCategory: 'Widescreen', description: '2.39:1 cinema matte framing with sweeping landscape motion.', duration: 25, mediaCount: 8, transition: 'split_reveal', motion: 'pan_left', color: 'teal_orange', overlay: 'light_leak', music: 'music_cinematic_horizon', imgIdx: 0 },
];

const SOCIAL_SEEDS: TemplateSeed[] = [
  // YouTube (8)
  { name: 'YouTube Intro', subCategory: 'YouTube', platform: 'YouTube', description: 'Crisp 16:9 channel opener with bold subscribe callout and punchy beat sync.', aspect: '16:9', duration: 10, mediaCount: 4, transition: 'zoom_in', textAnim: 'scale_pop', music: 'music_upbeat_pop', accent: '#EF4444', recommended: true, imgIdx: 4 },
  { name: 'YouTube Outro', subCategory: 'YouTube', platform: 'YouTube', description: 'Clean end-screen card layout with next-video framing and social handles.', aspect: '16:9', duration: 14, mediaCount: 3, transition: 'slide_up', textAnim: 'fade_up', layout: 'split_2', music: 'music_lofi_travel', accent: '#EF4444', imgIdx: 1 },
  { name: 'Channel Promotion', subCategory: 'YouTube', platform: 'YouTube', description: 'Fast-paced channel trailer showcasing best clips and creator mission.', aspect: '16:9', duration: 30, mediaCount: 12, transition: 'wipe_right', motion: 'pulse_beat', color: 'vibrant_social', music: 'music_energetic_beat', imgIdx: 2 },
  { name: 'Video Highlights', subCategory: 'YouTube', platform: 'YouTube', description: 'Chaptered highlight reel with lower-third episode markers.', aspect: '16:9', duration: 35, mediaCount: 10, transition: 'slide_left', textAnim: 'lower_third', music: 'music_modern_tech', imgIdx: 0 },
  { name: 'YouTube Shorts', subCategory: 'YouTube', platform: 'YouTube', description: 'Vertical 9:16 high-retention cut with centered kinetic captions.', aspect: '9:16', duration: 18, mediaCount: 6, transition: 'zoom_in', textAnim: 'scale_pop', color: 'vibrant_social', music: 'music_energetic_beat', trending: true, imgIdx: 5 },
  { name: 'Educational Video', subCategory: 'YouTube', platform: 'YouTube', description: 'Clear visual explainer with clean step-by-step lower thirds and diagrams.', aspect: '16:9', duration: 30, mediaCount: 8, transition: 'slide_left', textAnim: 'lower_third', color: 'natural', music: 'music_corporate_minimal', imgIdx: 4 },
  { name: 'Product Review', subCategory: 'YouTube', platform: 'YouTube', description: 'Studio macro showcase with spec callouts and clean comparison splits.', aspect: '16:9', duration: 28, mediaCount: 8, transition: 'wipe_right', layout: 'pip', color: 'natural', music: 'music_modern_tech', imgIdx: 4 },
  { name: 'Tech Unboxing', subCategory: 'YouTube', platform: 'YouTube', description: 'Sharp rhythmic close-up cuts with sleek slate typography.', aspect: '16:9', duration: 24, mediaCount: 10, transition: 'glitch', color: 'moody_dark', music: 'music_modern_tech', imgIdx: 4 },

  // Facebook (7)
  { name: 'Facebook Reels', subCategory: 'Facebook', platform: 'Facebook', description: 'Vertical 9:16 engagement-first reel with warm color boost and hook titles.', aspect: '9:16', duration: 20, mediaCount: 8, transition: 'zoom_in', textAnim: 'scale_pop', color: 'vibrant_social', music: 'music_upbeat_pop', accent: '#3B82F6', imgIdx: 5 },
  { name: 'Facebook Promotional Video', subCategory: 'Facebook', platform: 'Facebook', description: 'Square 1:1 feed-stopping promo built for muted autoplay with big captions.', aspect: '1:1', duration: 20, mediaCount: 6, transition: 'slide_left', textAnim: 'slide_in', music: 'music_upbeat_pop', accent: '#3B82F6', imgIdx: 4 },
  { name: 'Facebook Business Ad', subCategory: 'Facebook', platform: 'Facebook', description: 'Direct-response commercial pacing with bold offer banner and CTA.', aspect: '1:1', duration: 15, mediaCount: 5, transition: 'wipe_right', textAnim: 'scale_pop', music: 'music_corporate_minimal', accent: '#3B82F6', imgIdx: 1 },
  { name: 'Facebook Photo Story', subCategory: 'Facebook', platform: 'Facebook', description: 'Heartfelt 4:5 portrait slideshow for community and family updates.', aspect: '4:5', duration: 24, mediaCount: 10, transition: 'crossfade', motion: 'ken_burns_in', music: 'music_acoustic_celebration', imgIdx: 3 },
  { name: 'Facebook Event Promotion', subCategory: 'Facebook', platform: 'Facebook', description: 'Date, venue, and RSVP highlights animated over vibrant event media.', aspect: '1:1', duration: 18, mediaCount: 6, transition: 'zoom_in', overlay: 'particles', music: 'music_energetic_beat', imgIdx: 1 },
  { name: 'Community Spotlight', subCategory: 'Facebook', platform: 'Facebook', description: 'Warm storytelling frame highlighting local makers and member stories.', aspect: '4:5', duration: 25, mediaCount: 8, transition: 'crossfade', textAnim: 'lower_third', music: 'music_lofi_travel', imgIdx: 5 },
  { name: 'Live Replay Highlights', subCategory: 'Facebook', platform: 'Facebook', description: 'Condensed best-moments reel from longer broadcasts and streams.', aspect: '16:9', duration: 30, mediaCount: 8, transition: 'slide_up', music: 'music_modern_tech', imgIdx: 1 },

  // Instagram (9)
  { name: 'Instagram Reels', subCategory: 'Instagram', platform: 'Instagram', description: 'Crisp 9:16 creator reel with beat-matched transitions and clean typography.', aspect: '9:16', duration: 18, mediaCount: 8, transition: 'zoom_in', motion: 'pulse_beat', color: 'vibrant_social', music: 'music_upbeat_pop', accent: '#E11D48', recommended: true, trending: true, imgIdx: 5 },
  { name: 'Instagram Stories', subCategory: 'Instagram', platform: 'Instagram', description: 'Fast 15-second vertical story sequence with modern swipe-up framing.', aspect: '9:16', duration: 15, mediaCount: 5, transition: 'slide_up', textAnim: 'slide_in', music: 'music_lofi_travel', accent: '#E11D48', imgIdx: 2 },
  { name: 'Fashion Showcase', subCategory: 'Instagram', platform: 'Instagram', description: 'Editorial 9:16 lookbook with sleek monochrome-to-color flashes.', aspect: '9:16', duration: 22, mediaCount: 8, transition: 'split_reveal', textAnim: 'cinematic_tracking', color: 'warm_vintage', music: 'music_modern_tech', trending: true, imgIdx: 5 },
  { name: 'Travel Reels', subCategory: 'Instagram', platform: 'Instagram', description: 'Sunlit coastal & mountain reel synced to rhythmic acoustic drops.', aspect: '9:16', duration: 20, mediaCount: 10, transition: 'wipe_right', motion: 'pan_left', overlay: 'light_leak', music: 'music_lofi_travel', recommended: true, imgIdx: 2 },
  { name: 'Photography Showcase', subCategory: 'Instagram', platform: 'Instagram', description: '4:5 gallery portrait frame highlighting composition and camera craft.', aspect: '4:5', duration: 24, mediaCount: 8, transition: 'crossfade', motion: 'ken_burns_out', color: 'natural', music: 'music_cinematic_horizon', imgIdx: 0 },
  { name: 'Promotional Stories', subCategory: 'Instagram', platform: 'Instagram', description: 'High-contrast product drop story with bold price & launch typography.', aspect: '9:16', duration: 15, mediaCount: 5, transition: 'zoom_in', textAnim: 'scale_pop', music: 'music_energetic_beat', imgIdx: 4 },
  { name: 'Aesthetic Carousel Reel', subCategory: 'Instagram', platform: 'Instagram', description: 'Seamless horizontal slide motion creating an unbroken panoramic swipe.', aspect: '4:5', duration: 20, mediaCount: 8, transition: 'slide_left', motion: 'pan_left', music: 'music_lofi_travel', imgIdx: 3 },
  { name: 'Minimal Grid Story', subCategory: 'Instagram', platform: 'Instagram', description: '2x2 clean grid reveal for moodboards and studio snapshots.', aspect: '9:16', duration: 16, mediaCount: 6, transition: 'split_reveal', layout: 'grid_4', music: 'music_corporate_minimal', imgIdx: 5 },
  { name: 'Creator Portfolio Reel', subCategory: 'Instagram', platform: 'Instagram', description: 'Curated best-work reel with crisp lower-third handle overlays.', aspect: '9:16', duration: 22, mediaCount: 10, transition: 'slide_up', textAnim: 'lower_third', music: 'music_modern_tech', imgIdx: 4 },

  // TikTok (8)
  { name: 'Trending Short Video', subCategory: 'TikTok', platform: 'TikTok', description: 'Fast 0.8s–1.5s rhythmic photo/clip cuts synced to punchy electronic beats.', aspect: '9:16', duration: 15, mediaCount: 10, transition: 'zoom_in', motion: 'pulse_beat', color: 'vibrant_social', music: 'music_energetic_beat', trending: true, imgIdx: 5 },
  { name: 'TikTok Photo Animation', subCategory: 'TikTok', platform: 'TikTok', description: '3D bounce and zoom burst photo sequence for viral visual storytelling.', aspect: '9:16', duration: 16, mediaCount: 8, transition: 'glitch', motion: 'orbit_3d', music: 'music_upbeat_pop', imgIdx: 2 },
  { name: 'Dynamic Text Video', subCategory: 'TikTok', platform: 'TikTok', description: 'Kinetic oversized typography centered over atmospheric B-roll.', aspect: '9:16', duration: 18, mediaCount: 6, transition: 'slide_up', textAnim: 'scale_pop', music: 'music_modern_tech', imgIdx: 1 },
  { name: 'Quick Promotional Video', subCategory: 'TikTok', platform: 'TikTok', description: 'High-energy 12-second hook, problem, and product reveal flow.', aspect: '9:16', duration: 12, mediaCount: 5, transition: 'wipe_right', textAnim: 'neon_glow', music: 'music_energetic_beat', imgIdx: 4 },
  { name: 'Beat Sync Flash', subCategory: 'TikTok', platform: 'TikTok', description: 'Rapid flash-frame cuts timed tightly to high-tempo percussion.', aspect: '9:16', duration: 15, mediaCount: 12, transition: 'glitch', motion: 'pulse_beat', music: 'music_energetic_beat', imgIdx: 1 },
  { name: 'Before & After Reveal', subCategory: 'TikTok', platform: 'TikTok', description: 'Split-screen transformation wipe comparing two moments side-by-side.', aspect: '9:16', duration: 14, mediaCount: 4, transition: 'wipe_right', layout: 'split_2', music: 'music_upbeat_pop', imgIdx: 4 },
  { name: 'Day-in-Life Montage', subCategory: 'TikTok', platform: 'TikTok', description: 'Warm handheld-feel recap with clean timestamp captions.', aspect: '9:16', duration: 24, mediaCount: 10, transition: 'crossfade', textAnim: 'typewriter', music: 'music_lofi_travel', imgIdx: 5 },
  { name: 'Bold Kinetic Captions', subCategory: 'TikTok', platform: 'TikTok', description: 'High-contrast caption-led vertical story with subtle dark scrim.', aspect: '9:16', duration: 18, mediaCount: 6, transition: 'slide_left', textAnim: 'scale_pop', color: 'moody_dark', music: 'music_modern_tech', imgIdx: 1 },
];

const BUSINESS_SEEDS: TemplateSeed[] = [
  { name: 'Business Advertisement', subCategory: 'Commercial', description: 'Polished multi-scene commercial spot with crisp call-to-action end card.', duration: 25, mediaCount: 8, transition: 'wipe_right', textAnim: 'lower_third', color: 'natural', music: 'music_corporate_minimal', recommended: true, imgIdx: 4 },
  { name: 'Corporate Presentation', subCategory: 'Executive', description: 'Clean widescreen visual deck with balanced typography and subtle motion.', duration: 35, mediaCount: 10, transition: 'crossfade', motion: 'pan_right', music: 'music_corporate_minimal', imgIdx: 1 },
  { name: 'Company Profile', subCategory: 'Branding', description: 'Introduce leadership, mission, and facilities with refined pacing.', duration: 40, mediaCount: 12, transition: 'crossfade', textAnim: 'lower_third', color: 'teal_orange', music: 'music_documentary_strings', imgIdx: 1 },
  { name: 'Product Showcase', subCategory: 'E-Commerce', description: 'Studio-lit macro zoom showcase built to highlight craftsmanship.', duration: 20, mediaCount: 6, transition: 'split_reveal', motion: 'orbit_3d', color: 'moody_dark', music: 'music_modern_tech', trending: true, imgIdx: 4 },
  { name: 'Service Promotion', subCategory: 'Commercial', description: 'Benefit-driven visual narrative with crisp service pillars.', duration: 24, mediaCount: 8, transition: 'slide_left', textAnim: 'slide_in', music: 'music_corporate_minimal', imgIdx: 1 },
  { name: 'Real Estate Promotion', subCategory: 'Property', description: 'Wide architectural glides with property spec lower-thirds.', duration: 35, mediaCount: 12, transition: 'crossfade', motion: 'ken_burns_in', color: 'natural', music: 'music_lofi_travel', imgIdx: 0 },
  { name: 'Construction Project Presentation', subCategory: 'Industrial', description: 'Milestone progress showcase with bold timeline phase markers.', duration: 30, mediaCount: 10, transition: 'wipe_right', textAnim: 'lower_third', color: 'teal_orange', music: 'music_corporate_minimal', imgIdx: 1 },
  { name: 'Restaurant Advertisement', subCategory: 'Hospitality', description: 'Warm appetizing color grading with rich close-up zooms.', duration: 20, mediaCount: 8, transition: 'film_burn', color: 'warm_vintage', overlay: 'light_leak', music: 'music_acoustic_celebration', imgIdx: 3 },
  { name: 'Educational Promotion', subCategory: 'EdTech', description: 'Course and academy promo with structured key learning callouts.', duration: 28, mediaCount: 8, transition: 'slide_up', textAnim: 'fade_up', music: 'music_upbeat_pop', imgIdx: 5 },
  { name: 'Training Video', subCategory: 'Internal', description: 'Clear instructional framing with legible step numbers and calm pacing.', duration: 40, mediaCount: 10, transition: 'crossfade', motion: 'static', textAnim: 'lower_third', music: 'music_corporate_minimal', imgIdx: 4 },
  { name: 'Professional Portfolio', subCategory: 'Creative', description: 'Minimalist studio reel built for architects, designers, and agencies.', duration: 26, mediaCount: 10, transition: 'split_reveal', color: 'moody_dark', music: 'music_cinematic_horizon', imgIdx: 4 },
  { name: 'Company Event Highlights', subCategory: 'Events', description: 'Conference and summit recap with upbeat transitions and speaker tags.', duration: 30, mediaCount: 14, transition: 'zoom_in', textAnim: 'lower_third', music: 'music_energetic_beat', imgIdx: 1 },
  { name: 'Brand Introduction', subCategory: 'Branding', description: 'Confident brand manifesto opener with clean kinetic headlines.', duration: 22, mediaCount: 7, transition: 'split_reveal', textAnim: 'cinematic_tracking', color: 'teal_orange', music: 'music_epic_trailer', imgIdx: 0 },
  { name: 'Marketing Campaign', subCategory: 'Commercial', description: 'Conversion-focused multi-aspect campaign template for social & web.', duration: 20, mediaCount: 8, transition: 'zoom_in', textAnim: 'scale_pop', color: 'vibrant_social', music: 'music_energetic_beat', imgIdx: 2 },
  { name: 'Business Logo Animation', subCategory: 'Branding', description: 'Sleek 8-second corporate sting with subtle rim glow and clean tagline.', duration: 8, mediaCount: 2, transition: 'zoom_in', textAnim: 'cinematic_tracking', color: 'moody_dark', music: 'music_modern_tech', imgIdx: 4 },
  { name: 'SaaS Product Walkthrough', subCategory: 'Technology', description: 'Sharp UI feature highlight reel with crisp annotations.', duration: 30, mediaCount: 8, transition: 'slide_left', textAnim: 'lower_third', music: 'music_modern_tech', imgIdx: 4 },
  { name: 'Annual Impact Report', subCategory: 'Executive', description: 'Editorial storytelling layout for yearly milestones and metrics.', duration: 32, mediaCount: 10, transition: 'crossfade', textAnim: 'fade_up', color: 'natural', music: 'music_documentary_strings', imgIdx: 0 },
  { name: 'Startup Pitch Opener', subCategory: 'Executive', description: 'High-conviction 20-second pitch hook for demo days and investors.', duration: 20, mediaCount: 6, transition: 'wipe_right', textAnim: 'cinematic_tracking', music: 'music_modern_tech', imgIdx: 1 },
  { name: 'Medical & Wellness Promo', subCategory: 'Healthcare', description: 'Calm, trustworthy natural tones with gentle transitions.', duration: 26, mediaCount: 8, transition: 'crossfade', color: 'natural', music: 'music_lofi_travel', imgIdx: 3 },
  { name: 'Retail Flash Sale', subCategory: 'E-Commerce', description: 'High-contrast promo cut built to spotlight seasonal collections.', aspect: '1:1', duration: 15, mediaCount: 6, transition: 'zoom_in', textAnim: 'scale_pop', color: 'vibrant_social', music: 'music_upbeat_pop', imgIdx: 4 },
];

const MONTAGE_SEEDS: TemplateSeed[] = [
  { name: 'Beat-Sync Action Montage', subCategory: 'Rhythmic', description: 'Automatically slices 5–20 clips into crisp beat-aligned bursts.', duration: 24, mediaCount: 12, transition: 'zoom_in', motion: 'pulse_beat', music: 'music_energetic_beat', recommended: true, trending: true, supportsPhotos: true, supportsVideos: true, imgIdx: 2 },
  { name: 'Travel Reel Montage', subCategory: 'Travel', description: 'Widescreen & vertical travel clip mixer with warm sunset grading.', duration: 30, mediaCount: 12, transition: 'wipe_right', motion: 'pan_right', color: 'teal_orange', overlay: 'light_leak', music: 'music_lofi_travel', imgIdx: 2 },
  { name: 'Weekend Recap Cut', subCategory: 'Lifestyle', description: 'Effortless 10-clip lifestyle recap with soft film burns.', duration: 22, mediaCount: 10, transition: 'film_burn', color: 'warm_vintage', music: 'music_acoustic_celebration', imgIdx: 3 },
  { name: 'Sport Highlights Reel', subCategory: 'Action', description: 'Dynamic speed-ramped action montage with punchy zoom transitions.', duration: 25, mediaCount: 12, transition: 'zoom_in', motion: 'pulse_beat', color: 'vibrant_social', music: 'music_energetic_beat', imgIdx: 0 },
  { name: 'Urban Nightlife Montage', subCategory: 'City', description: 'Moody city reflections with neon-accented glitch transitions.', duration: 24, mediaCount: 10, transition: 'glitch', color: 'moody_dark', overlay: 'bokeh', music: 'music_modern_tech', imgIdx: 1 },
  { name: 'Festival Energy Cut', subCategory: 'Events', description: 'Vibrant rapid-fire clip sequence with particle bursts.', duration: 20, mediaCount: 15, transition: 'zoom_in', overlay: 'particles', color: 'vibrant_social', music: 'music_energetic_beat', imgIdx: 1 },
  { name: 'Music Video Style Cut', subCategory: 'Music', description: 'Cinematic 24fps montage with anamorphic light leaks and rhythmic pacing.', duration: 32, mediaCount: 14, transition: 'split_reveal', color: 'teal_orange', overlay: 'light_leak', music: 'music_modern_tech', imgIdx: 5 },
  { name: 'Documentary B-Roll Mix', subCategory: 'Editorial', description: 'Balanced narrative sequence pairing wide shots and tight details.', duration: 36, mediaCount: 12, transition: 'crossfade', color: 'natural', overlay: 'film_grain', music: 'music_documentary_strings', imgIdx: 0 },
  { name: 'Drone Aerial Compilation', subCategory: 'Landscape', description: 'Sweeping horizon cuts with slow-glide momentum.', duration: 30, mediaCount: 10, transition: 'crossfade', motion: 'ken_burns_out', color: 'teal_orange', music: 'music_cinematic_horizon', imgIdx: 2 },
  { name: 'Foodie Tasting Montage', subCategory: 'Culinary', description: 'Quick appetizing cuts with warm highlights and lower-third dish names.', duration: 20, mediaCount: 10, transition: 'slide_left', color: 'warm_vintage', music: 'music_upbeat_pop', imgIdx: 3 },
  { name: 'Fitness Transformation Cut', subCategory: 'Action', description: 'Driven tempo montage with bold progress captions.', aspect: '9:16', duration: 20, mediaCount: 10, transition: 'wipe_right', motion: 'pulse_beat', music: 'music_energetic_beat', imgIdx: 5 },
  { name: 'Wedding Reception Highlight', subCategory: 'Events', description: 'Joyful celebratory clip mix with golden bokeh glow.', duration: 35, mediaCount: 16, transition: 'film_burn', overlay: 'bokeh', color: 'warm_vintage', music: 'music_romantic_piano', imgIdx: 3 },
  { name: 'Roadtrip Fast-Cut', subCategory: 'Travel', description: 'Upbeat multi-stop roadtrip montage with crisp directional wipes.', duration: 26, mediaCount: 14, transition: 'slide_left', color: 'vibrant_social', music: 'music_lofi_travel', imgIdx: 2 },
  { name: 'Street Photography Motion', subCategory: 'City', description: 'High-contrast monochrome & amber urban clip compilation.', duration: 24, mediaCount: 12, transition: 'crossfade', color: 'monochrome', overlay: 'film_grain', music: 'music_lofi_travel', imgIdx: 1 },
  { name: 'Behind the Scenes Cut', subCategory: 'Studio', description: 'Candid studio production montage with typewriter timestamps.', duration: 28, mediaCount: 12, transition: 'slide_up', textAnim: 'typewriter', music: 'music_modern_tech', imgIdx: 5 },
  { name: 'Studio Session Reel', subCategory: 'Creative', description: 'Moody dark studio look showcasing creative process and craft.', duration: 24, mediaCount: 10, transition: 'split_reveal', color: 'moody_dark', music: 'music_cinematic_horizon', imgIdx: 4 },
  { name: 'Sunset Chaser Montage', subCategory: 'Landscape', description: 'Warm amber transitions linking golden-hour clips seamlessly.', duration: 26, mediaCount: 10, transition: 'film_burn', overlay: 'light_leak', color: 'warm_vintage', music: 'music_lofi_travel', imgIdx: 2 },
  { name: 'Minimalist Tempo Cut', subCategory: 'Minimal', description: 'Clean rhythmic cuts with zero clutter and restrained palette.', duration: 22, mediaCount: 10, transition: 'crossfade', color: 'natural', music: 'music_corporate_minimal', imgIdx: 4 },
  { name: 'Speed-Ramp Showcase', subCategory: 'Action', description: 'Alternating slow-mo reveals and rapid transition bursts.', duration: 24, mediaCount: 12, transition: 'zoom_in', motion: 'orbit_3d', music: 'music_energetic_beat', imgIdx: 0 },
  { name: 'Year-in-Review Montage', subCategory: 'Keepsake', description: '15–20 clip milestone compilation with opening & closing chapters.', duration: 40, mediaCount: 20, transition: 'crossfade', overlay: 'particles', music: 'music_acoustic_celebration', imgIdx: 3 },
];

const FX_SEEDS: TemplateSeed[] = [
  { name: 'Split Screen Duo', subCategory: 'Multi-Frame', description: 'Side-by-side dual media comparison frame with synchronized transitions.', duration: 22, mediaCount: 6, layout: 'split_2', transition: 'split_reveal', music: 'music_modern_tech', recommended: true, imgIdx: 1 },
  { name: 'Multi-Photo Collage', subCategory: 'Multi-Frame', description: 'Dynamic 4-tile animated collage revealing multiple memories at once.', duration: 24, mediaCount: 12, layout: 'grid_4', transition: 'slide_left', music: 'music_upbeat_pop', imgIdx: 3 },
  { name: 'Picture-in-Picture Studio', subCategory: 'Overlay', description: 'Main widescreen canvas with crisp framed inset secondary clip.', duration: 24, mediaCount: 6, layout: 'pip', transition: 'crossfade', music: 'music_corporate_minimal', imgIdx: 4 },
  { name: '2x2 Video Wall', subCategory: 'Multi-Frame', description: 'Synchronized quad video wall ideal for music, events, and showcases.', duration: 20, mediaCount: 8, layout: 'grid_4', transition: 'zoom_in', music: 'music_energetic_beat', imgIdx: 1 },
  { name: 'Photo Grid Animation', subCategory: 'Multi-Frame', description: 'Clean editorial 4-cell grid with staggered pan motion.', duration: 24, mediaCount: 12, layout: 'grid_4', transition: 'wipe_right', color: 'teal_orange', music: 'music_lofi_travel', imgIdx: 0 },
  { name: 'Mask Wipe Transitions', subCategory: 'Transitions', description: 'Geometric wipe and split-curtain reveals between every scene.', duration: 20, mediaCount: 8, transition: 'wipe_right', motion: 'pan_right', music: 'music_modern_tech', imgIdx: 2 },
  { name: 'Motion Graphics Opener', subCategory: 'Graphics', description: 'Bold geometric lower-thirds and kinetic headline bars.', duration: 18, mediaCount: 6, transition: 'split_reveal', textAnim: 'slide_in', accent: '#10B981', music: 'music_modern_tech', imgIdx: 4 },
  { name: 'Light Effects & Leaks', subCategory: 'Lighting', description: 'Warm organic lens flares and drifting amber light leaks.', duration: 24, mediaCount: 8, transition: 'film_burn', overlay: 'light_leak', color: 'warm_vintage', music: 'music_cinematic_horizon', imgIdx: 2 },
  { name: 'Particle Effects Dust', subCategory: 'Atmosphere', description: 'Luminous floating particles layered over high-contrast visuals.', duration: 24, mediaCount: 8, transition: 'crossfade', overlay: 'particles', color: 'moody_dark', music: 'music_cinematic_horizon', imgIdx: 0 },
  { name: 'Cinematic Lens Blur', subCategory: 'Optics', description: 'Dreamy shallow-depth vignette with soft glowing bokeh highlights.', duration: 22, mediaCount: 6, transition: 'crossfade', overlay: 'bokeh', color: 'warm_vintage', music: 'music_romantic_piano', imgIdx: 3 },
  { name: 'Retro 8mm Film', subCategory: 'Analog', description: 'Vintage filmstrip border, warm fade, and organic grain.', duration: 25, mediaCount: 10, layout: 'filmstrip', transition: 'film_burn', overlay: 'film_grain', color: 'warm_vintage', music: 'music_lofi_travel', imgIdx: 5 },
  { name: 'Modern RGB Glitch', subCategory: 'Digital', description: 'Crisp digital scanlines and chromatic RGB split transitions.', duration: 18, mediaCount: 8, transition: 'glitch', overlay: 'scanlines', textAnim: 'neon_glow', accent: '#6366F1', music: 'music_energetic_beat', trending: true, imgIdx: 1 },
  { name: 'Neon Edge Pulse', subCategory: 'Digital', description: 'Glowing luminous frame border synced to high-energy bass lines.', duration: 20, mediaCount: 8, transition: 'zoom_in', overlay: 'neon_border', textAnim: 'neon_glow', accent: '#10B981', music: 'music_modern_tech', imgIdx: 1 },
  { name: '3D-Style Text Animation', subCategory: 'Typography', description: 'Perspective-tilted dimensional titles with depth shadow.', duration: 18, mediaCount: 6, transition: 'split_reveal', motion: 'orbit_3d', textAnim: 'cinematic_tracking', music: 'music_epic_trailer', imgIdx: 0 },
  { name: 'Duotone Poster Frame', subCategory: 'Stylized', description: 'Editorial monochrome contrast with crisp vignette border.', duration: 20, mediaCount: 6, transition: 'wipe_right', overlay: 'vignette_frame', color: 'monochrome', music: 'music_documentary_strings', imgIdx: 5 },
  { name: 'Halation Glow Reel', subCategory: 'Optics', description: 'Soft highlight bloom and warm cinema halation across every cut.', duration: 24, mediaCount: 8, transition: 'film_burn', overlay: 'light_leak', color: 'teal_orange', music: 'music_cinematic_horizon', imgIdx: 2 },
];

export const TEMPLATE_LIBRARY: VideoTemplate[] = [
  ...buildGroup('slideshow', 'slideshow', SLIDESHOW_SEEDS),
  ...buildGroup('cinematic', 'cinematic', CINEMATIC_SEEDS),
  ...buildGroup('social', 'social', SOCIAL_SEEDS),
  ...buildGroup('business', 'business', BUSINESS_SEEDS),
  ...buildGroup('montage', 'montage', MONTAGE_SEEDS),
  ...buildGroup('fx', 'fx', FX_SEEDS),
];

export const TEMPLATE_CATEGORY_META: Array<{
  id: TemplateCategory;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  { id: 'slideshow', label: 'Photo Slideshow', shortLabel: 'Slideshow', description: '22 animated photo story & memory templates' },
  { id: 'cinematic', label: 'Cinematic Animation', shortLabel: 'Cinematic', description: '16 dramatic openers, trailers & title reveals' },
  { id: 'social', label: 'Social Media', shortLabel: 'Social Media', description: '32 YouTube, Facebook, Instagram & TikTok packs' },
  { id: 'business', label: 'Business & Pro', shortLabel: 'Business', description: '20 corporate, product & commercial templates' },
  { id: 'montage', label: 'Video Montage', shortLabel: 'Montage', description: '20 multi-clip beat-sync & travel montages' },
  { id: 'fx', label: 'Special Effects', shortLabel: 'Special FX', description: '16 split-screen, grid, glitch & particle styles' },
];
