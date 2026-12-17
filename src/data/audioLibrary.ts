import { BuiltInAudioTrack } from '../types/studio';

function makeWaveform(seed: number, count = 48): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const v = Math.abs(Math.sin((i + 1) * seed * 0.37) * 0.65 + Math.cos(i * seed * 0.19) * 0.35);
    out.push(Math.max(0.15, Math.min(1, Number(v.toFixed(2)))));
  }
  return out;
}

export const BUILTIN_MUSIC_TRACKS: BuiltInAudioTrack[] = [
  { id: 'music_cinematic_horizon', title: 'Horizon Drift', artist: 'VIDEO MASTER Studio', category: 'music', mood: 'Cinematic Ambient', durationSec: 45, bpm: 84, synthPreset: 'cinematic_pad', waveform: makeWaveform(1.3) },
  { id: 'music_lofi_travel', title: 'Coastal Sunset', artist: 'VIDEO MASTER Studio', category: 'music', mood: 'Relaxing Travel', durationSec: 45, bpm: 92, synthPreset: 'lofi_chill', waveform: makeWaveform(2.1) },
  { id: 'music_upbeat_pop', title: 'Bright Momentum', artist: 'VIDEO MASTER Studio', category: 'music', mood: 'Upbeat Pop', durationSec: 45, bpm: 118, synthPreset: 'upbeat_pop', waveform: makeWaveform(3.4) },
  { id: 'music_corporate_minimal', title: 'Clean Architecture', artist: 'VIDEO MASTER Studio', category: 'music', mood: 'Corporate Minimal', durationSec: 45, bpm: 108, synthPreset: 'corporate_pulse', waveform: makeWaveform(4.2) },
  { id: 'music_romantic_piano', title: 'Golden Hours', artist: 'VIDEO MASTER Studio', category: 'music', mood: 'Romantic Piano', durationSec: 45, bpm: 76, synthPreset: 'romantic_piano', waveform: makeWaveform(5.1) },
  { id: 'music_energetic_beat', title: 'Pulse Velocity', artist: 'VIDEO MASTER Studio', category: 'music', mood: 'Energetic Beat-Sync', durationSec: 45, bpm: 128, synthPreset: 'energetic_beat', waveform: makeWaveform(6.7) },
  { id: 'music_documentary_strings', title: 'Quiet Chronicle', artist: 'VIDEO MASTER Studio', category: 'music', mood: 'Documentary', durationSec: 45, bpm: 80, synthPreset: 'documentary', waveform: makeWaveform(7.3) },
  { id: 'music_acoustic_celebration', title: 'Warm Gathering', artist: 'VIDEO MASTER Studio', category: 'music', mood: 'Celebration', durationSec: 45, bpm: 110, synthPreset: 'acoustic_warm', waveform: makeWaveform(8.2) },
  { id: 'music_epic_trailer', title: 'Monolith Rise', artist: 'VIDEO MASTER Studio', category: 'music', mood: 'Epic Trailer', durationSec: 45, bpm: 95, synthPreset: 'epic_trailer', waveform: makeWaveform(9.5) },
  { id: 'music_modern_tech', title: 'Silicon Groove', artist: 'VIDEO MASTER Studio', category: 'music', mood: 'Modern Tech', durationSec: 45, bpm: 122, synthPreset: 'modern_tech', waveform: makeWaveform(10.4) },
];

export const BUILTIN_SFX_TRACKS: BuiltInAudioTrack[] = [
  { id: 'sfx_whoosh', title: 'Cinema Whoosh', artist: 'Studio SFX', category: 'sfx', mood: 'Transition', durationSec: 1.2, bpm: 0, synthPreset: 'whoosh', waveform: makeWaveform(11.2, 24) },
  { id: 'sfx_boom', title: 'Sub Impact Boom', artist: 'Studio SFX', category: 'sfx', mood: 'Trailer Hit', durationSec: 2.0, bpm: 0, synthPreset: 'boom', waveform: makeWaveform(12.6, 24) },
  { id: 'sfx_shutter', title: 'Camera Shutter', artist: 'Studio SFX', category: 'sfx', mood: 'Photo Snap', durationSec: 0.4, bpm: 0, synthPreset: 'shutter', waveform: makeWaveform(13.1, 24) },
  { id: 'sfx_chime', title: 'Warm Notification Chime', artist: 'Studio SFX', category: 'sfx', mood: 'UI Accent', durationSec: 1.4, bpm: 0, synthPreset: 'chime', waveform: makeWaveform(14.8, 24) },
  { id: 'sfx_riser', title: 'Tension Riser Sweep', artist: 'Studio SFX', category: 'sfx', mood: 'Build-up', durationSec: 2.5, bpm: 0, synthPreset: 'riser', waveform: makeWaveform(15.3, 24) },
  { id: 'sfx_glitch', title: 'Digital Glitch Zap', artist: 'Studio SFX', category: 'sfx', mood: 'Tech Cut', durationSec: 0.6, bpm: 0, synthPreset: 'glitch', waveform: makeWaveform(16.9, 24) },
];

// Cache synthesized AudioBuffers so playback & video export stay fast and glitch-free
const synthesizedBufferCache = new Map<string, AudioBuffer>();

export async function getBuiltInAudioBuffer(
  trackId: string,
  sampleRate = 44100
): Promise<AudioBuffer | null> {
  const track = [...BUILTIN_MUSIC_TRACKS, ...BUILTIN_SFX_TRACKS].find((t) => t.id === trackId);
  if (!track) return null;

  const cacheKey = `${trackId}_${sampleRate}`;
  const cached = synthesizedBufferCache.get(cacheKey);
  if (cached) return cached;

  const duration = track.durationSec;
  const length = Math.floor(sampleRate * duration);
  const offline = new OfflineAudioContext(2, length, sampleRate);

  if (track.category === 'sfx') {
    synthesizeSfx(offline, track.synthPreset, duration);
  } else {
    synthesizeMusic(offline, track.synthPreset, track.bpm || 100, duration);
  }

  const buffer = await offline.startRendering();
  synthesizedBufferCache.set(cacheKey, buffer);
  return buffer;
}

function synthesizeSfx(ctx: OfflineAudioContext, preset: string, duration: number) {
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(ctx.destination);

  if (preset === 'whoosh' || preset === 'riser') {
    const bufferSize = ctx.length;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = preset === 'riser' ? 4 : 1.5;
    filter.frequency.setValueAtTime(preset === 'riser' ? 180 : 250, 0);
    filter.frequency.exponentialRampToValueAtTime(preset === 'riser' ? 4200 : 1800, duration * 0.55);
    if (preset === 'whoosh') {
      filter.frequency.exponentialRampToValueAtTime(220, duration);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.01, 0);
    env.gain.linearRampToValueAtTime(0.75, duration * (preset === 'riser' ? 0.85 : 0.45));
    env.gain.exponentialRampToValueAtTime(0.001, duration);

    noise.connect(filter).connect(env).connect(master);
    noise.start(0);
  } else if (preset === 'boom') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, 0);
    osc.frequency.exponentialRampToValueAtTime(36, duration * 0.85);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.95, 0);
    env.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(env).connect(master);
    osc.start(0);
    osc.stop(duration);
  } else if (preset === 'chime') {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const env = ctx.createGain();
      const start = idx * 0.08;
      env.gain.setValueAtTime(0.001, start);
      env.gain.linearRampToValueAtTime(0.28, start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, duration);
      osc.connect(env).connect(master);
      osc.start(start);
      osc.stop(duration);
    });
  } else if (preset === 'shutter') {
    const bufferSize = Math.floor(ctx.sampleRate * 0.12);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    const s1 = ctx.createBufferSource();
    s1.buffer = noiseBuffer;
    const s2 = ctx.createBufferSource();
    s2.buffer = noiseBuffer;
    s1.connect(master);
    s2.connect(master);
    s1.start(0);
    s2.start(0.09);
  } else {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, 0);
    osc.frequency.setValueAtTime(340, 0.09);
    osc.frequency.setValueAtTime(1400, 0.18);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.35, 0);
    env.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(env).connect(master);
    osc.start(0);
    osc.stop(duration);
  }
}

function synthesizeMusic(ctx: OfflineAudioContext, preset: string, bpm: number, duration: number) {
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.01, 0);
  master.gain.linearRampToValueAtTime(0.45, 0.8);
  master.gain.setValueAtTime(0.45, Math.max(1, duration - 1.5));
  master.gain.linearRampToValueAtTime(0.001, duration);
  master.connect(ctx.destination);

  const beatSec = 60 / bpm;
  const barSec = beatSec * 4;

  // Chord progressions in Hz
  const chordsMap: Record<string, number[][]> = {
    cinematic_pad: [[130.81, 196.0, 246.94, 329.63], [110.0, 164.81, 220.0, 261.63], [87.31, 130.81, 174.61, 220.0], [98.0, 146.83, 196.0, 246.94]],
    romantic_piano: [[261.63, 329.63, 392.0, 493.88], [220.0, 261.63, 329.63, 392.0], [174.61, 220.0, 261.63, 349.23], [196.0, 246.94, 293.66, 392.0]],
    upbeat_pop: [[261.63, 329.63, 392.0], [196.0, 246.94, 293.66], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63]],
    energetic_beat: [[110.0, 164.81, 220.0, 329.63], [130.81, 196.0, 261.63, 392.0], [146.83, 220.0, 293.66, 440.0], [98.0, 146.83, 196.0, 293.66]],
  };

  const progression = chordsMap[preset] ?? chordsMap.cinematic_pad;
  const totalBars = Math.ceil(duration / barSec);

  for (let bar = 0; bar < totalBars; bar++) {
    const barStart = bar * barSec;
    if (barStart >= duration) break;
    const chord = progression[bar % progression.length];

    // Warm Pad / Piano Harmony
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = preset === 'romantic_piano' || preset === 'acoustic_warm' ? 'triangle' : 'sine';
      osc.frequency.value = freq;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = preset === 'epic_trailer' ? 750 : 1600;

      const env = ctx.createGain();
      const noteStart = barStart + (preset === 'romantic_piano' ? idx * 0.14 : 0);
      const noteEnd = Math.min(duration, barStart + barSec);
      if (noteStart < noteEnd) {
        env.gain.setValueAtTime(0.001, noteStart);
        env.gain.linearRampToValueAtTime(preset === 'romantic_piano' ? 0.18 : 0.12, noteStart + 0.08);
        env.gain.exponentialRampToValueAtTime(0.01, noteEnd);
        osc.connect(filter).connect(env).connect(master);
        osc.start(noteStart);
        osc.stop(noteEnd + 0.05);
      }
    });

    // Bass / Pulse / Kick for rhythmic presets
    const hasBeat = ['upbeat_pop', 'energetic_beat', 'modern_tech', 'corporate_pulse', 'lofi_chill', 'epic_trailer'].includes(preset);
    if (hasBeat) {
      for (let b = 0; b < 4; b++) {
        const beatTime = barStart + b * beatSec;
        if (beatTime >= duration) break;

        // Kick on 1 & 3 (or all 4 for dance/tech)
        if (b % 2 === 0 || preset === 'energetic_beat' || preset === 'modern_tech') {
          const kick = ctx.createOscillator();
          kick.type = 'sine';
          kick.frequency.setValueAtTime(115, beatTime);
          kick.frequency.exponentialRampToValueAtTime(38, beatTime + 0.14);
          const kEnv = ctx.createGain();
          kEnv.gain.setValueAtTime(0.35, beatTime);
          kEnv.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.18);
          kick.connect(kEnv).connect(master);
          kick.start(beatTime);
          kick.stop(beatTime + 0.2);
        }

        // Arpeggio / Pluck pulse
        const arpFreq = chord[b % chord.length] * 2;
        const pluck = ctx.createOscillator();
        pluck.type = preset === 'modern_tech' ? 'sawtooth' : 'triangle';
        pluck.frequency.value = arpFreq;
        const pFilter = ctx.createBiquadFilter();
        pFilter.type = 'lowpass';
        pFilter.frequency.value = 1400;
        const pEnv = ctx.createGain();
        pEnv.gain.setValueAtTime(0.001, beatTime);
        pEnv.gain.linearRampToValueAtTime(0.11, beatTime + 0.02);
        pEnv.gain.exponentialRampToValueAtTime(0.001, Math.min(duration, beatTime + beatSec * 0.8));
        pluck.connect(pFilter).connect(pEnv).connect(master);
        pluck.start(beatTime);
        pluck.stop(Math.min(duration, beatTime + beatSec * 0.85));
      }
    }
  }
}
