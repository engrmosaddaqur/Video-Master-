# VIDEO MASTER

**Create Videos. Instantly. Professionally.**  
Developer: **Mosaddaq** · Version: **1.0**

VIDEO MASTER is a cross-platform AI-assisted automatic video creation and multi-track editing studio built for Android smartphones, Android tablets, and Windows desktop computers.

---

## Core Capabilities

- **Mode A — Automatic Video Studio**: Select from **126+ parameterized templates** across Photo Slideshows, Cinematic Intros/Trailers, Social Media (YouTube, Instagram, Facebook, TikTok), Business, Event Montages, and Motion FX. Import photos, videos, or audio, customize text/music/aspect ratio (`16:9`, `9:16`, `1:1`, `4:5`, `4:3`, custom), and auto-generate synchronized timelines in seconds.
- **Mode B — Multi-Track Pro Editor**: 5-track NLE timeline (`V1 Main Visuals`, `V2 Overlays & FX`, `T1 Titles & Captions`, `A1 Background Music`, `A2 SFX & Voiceover`) with clip splitting, duplication, trimming, nudging, color grading, keyframes, blend overlays, English & Bengali (`Noto Sans Bengali`, `Hind Siliguri`) animated typography, and undo/redo history.
- **Turbo Offline & FFmpeg Export Pipeline**:
  - Faster-than-real-time **Turbo Offline Render** (`OfflineAudioContext` + MJPEG frame-pipe → server FFmpeg H.264/H.265 MP4 & MOV).
  - Live `MediaRecorder` WebM + FFmpeg transcoding for timelines containing live video clips (`480p`, `720p`, `1080p`, `1440p`, `4K 2160p`).
- **Audio Studio, Beat-Sync & AI Speech**:
  - Built-in royalty-free Web Audio music synthesizer & SFX bank + live microphone voice-over recorder.
  - **Beat-Sync Engine**: RMS transient energy peak detection & BPM estimation (`src/engine/beatSync.ts`) snaps timeline cuts to music beats.
  - **AI Video Director, Speech-to-Text Auto-Subtitles, & AI Voice-Over TTS** powered by Gemini Interactions API (`gemini-4-hydrogen`, `gemini-3.5-transcribe`, `gemini-3.8-flash-lite-tts`).
- **480p Proxy Media & `.vmpack.json` Template Packs**: Automatic lightweight JPEG proxy generation (`854px`) for smooth 480p mobile/desktop scrubbing plus importable/exportable template packs.

---

## Local Development

```bash
npm install
npm test
npm run dev
```

Open `http://localhost:3000`.  
Optional server environment variable in `.env`:

```env
GEMINI_API_KEY="your-gemini-api-key"
```

*(All template creation, multi-track editing, Audio Studio synthesis, Beat-Sync, and FFmpeg video export work 100% offline without an API key.)*

---

## Packaging & GitHub Actions CI/CD

### Android APK / AppBundle (`capacitor.config.json`)
Automated via `.github/workflows/android-build.yml`, or locally:

```bash
npm run build
npx cap add android
npx cap sync android
cd android && ./gradlew assembleRelease bundleRelease
```

### Windows Desktop EXE (`electron/main.cjs` + `installer/video-master.iss`)
Automated via `.github/workflows/windows-build.yml`, or locally on Windows with Inno Setup 6:

```bash
npm run build
npx electron-builder --win dir --x64 --config.extraMetadata.main=electron/main.cjs
"C:\Program Files (x86)\Inno Setup 6\ISCC.exe" installer\video-master.iss
```
