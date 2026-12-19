import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Captions,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  BUILTIN_MUSIC_TRACKS,
  BUILTIN_SFX_TRACKS,
  getBuiltInAudioBuffer,
} from '../data/audioLibrary';
import { BuiltInAudioTrack, MediaItem } from '../types/studio';
import { analyzeAudioBeats } from '../engine/beatSync';
import { StudioLang, TRANSLATIONS } from '../i18n/translations';

interface AudioStudioViewProps {
  mediaLibrary: MediaItem[];
  activeMusicId: string;
  aiAvailable: boolean;
  lang?: StudioLang;
  onSelectProjectMusic: (trackId: string) => void;
  onAddAudioClipAtPlayhead: (
    audioIdOrMediaId: string,
    label: string,
    isCustom: boolean,
    durationSec: number
  ) => void;
  onImportFiles: (files: FileList | File[]) => Promise<MediaItem[]>;
  onBeatSyncProject: (beatsSec: number[], detectedBpm: number) => void;
  onInsertTranscribedSubtitles: (
    subtitles: Array<{ startSec: number; endSec: number; text: string }>,
    language: string
  ) => void;
}

export const AudioStudioView: React.FC<AudioStudioViewProps> = ({
  mediaLibrary,
  activeMusicId,
  aiAvailable,
  lang = 'en',
  onSelectProjectMusic,
  onAddAudioClipAtPlayhead,
  onImportFiles,
  onBeatSyncProject,
  onInsertTranscribedSubtitles,
}) => {
  const t = TRANSLATIONS[lang];
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);

  // AI Voice-Over TTS State
  const [ttsText, setTtsText] = useState('');
  const [ttsVoice, setTtsVoice] = useState('Kore');
  const [ttsLang, setTtsLang] = useState<'en-US' | 'bn-BD'>('en-US');
  const [ttsStyle, setTtsStyle] = useState('Warm, clear cinematic narrator');
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);

  // Transcription & Beat-Sync Status
  const [transcribingId, setTranscribingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const [liveVu, setLiveVu] = useState(0);

  const customAudio = mediaLibrary.filter((m) => m.type === 'audio');

  const stopPlayback = () => {
    try {
      activeSourceRef.current?.stop();
    } catch {
      // ignore
    }
    activeSourceRef.current = null;
    setPlayingId(null);
    setLiveVu(0);
  };

  useEffect(() => {
    if (!playingId) {
      setLiveVu(0);
      return;
    }
    let raf = 0;
    const tick = () => {
      if (analyserRef.current) {
        const data = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const val = Math.abs(data[i] - 128) / 128;
          if (val > peak) peak = val;
        }
        setLiveVu(Math.min(1, peak * 1.9));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playingId]);

  useEffect(() => {
    return () => {
      stopPlayback();
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    };
  }, []);

  const ensureAnalyser = (ctx: AudioContext): AnalyserNode => {
    if (!analyserRef.current) {
      const an = ctx.createAnalyser();
      an.fftSize = 128;
      an.smoothingTimeConstant = 0.72;
      an.connect(ctx.destination);
      analyserRef.current = an;
    }
    return analyserRef.current;
  };

  const togglePlayBuiltIn = async (track: BuiltInAudioTrack) => {
    if (playingId === track.id) {
      stopPlayback();
      return;
    }
    stopPlayback();

    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContext();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') await ctx.resume();

    const buffer = await getBuiltInAudioBuffer(track.id, ctx.sampleRate);
    if (!buffer) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ensureAnalyser(ctx));
    src.onended = () => setPlayingId((prev) => (prev === track.id ? null : prev));
    src.start(0);
    activeSourceRef.current = src;
    setPlayingId(track.id);
  };

  const togglePlayCustom = async (item: MediaItem) => {
    if (playingId === item.id) {
      stopPlayback();
      return;
    }
    stopPlayback();

    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContext();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') await ctx.resume();

    const resp = await fetch(item.url);
    const arr = await resp.arrayBuffer();
    const buffer = await ctx.decodeAudioData(arr);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ensureAnalyser(ctx));
    src.onended = () => setPlayingId((prev) => (prev === item.id ? null : prev));
    src.start(0);
    activeSourceRef.current = src;
    setPlayingId(item.id);
  };

  const startVoiceoverRecording = async () => {
    setRecordError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const file = new File(
          [blob],
          `Voiceover_${new Date().toLocaleTimeString().replace(/[: ]/g, '-')}.webm`,
          { type: blob.type }
        );
        const [saved] = await onImportFiles([file]);
        if (saved) {
          onAddAudioClipAtPlayhead(
            saved.id,
            saved.name,
            true,
            saved.durationSec || Math.max(2, recordSec)
          );
        }
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordSec(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSec((s) => s + 1);
      }, 1000);
    } catch {
      setRecordError('Microphone access was denied or unavailable on this device.');
    }
  };

  const stopVoiceoverRecording = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleGenerateTTS = async () => {
    if (!ttsText.trim()) return;
    setTtsError(null);
    setTtsLoading(true);
    try {
      const resp = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: ttsText.trim(),
          voice: ttsVoice,
          style: ttsStyle,
          language: ttsLang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI voice-over generation failed.');

      const byteStr = atob(data.audioBase64);
      const bytes = new Uint8Array(byteStr.length);
      for (let i = 0; i < byteStr.length; i++) bytes[i] = byteStr.charCodeAt(i);
      const wavBlob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
      const file = new File([wavBlob], `AI_Voiceover_${ttsVoice}.wav`, { type: 'audio/wav' });

      const [saved] = await onImportFiles([file]);
      if (saved) {
        onAddAudioClipAtPlayhead(saved.id, saved.name, true, saved.durationSec || 6);
        setStatusMessage(`Generated AI Voice-Over "${saved.name}" and added to timeline.`);
      }
    } catch (err: unknown) {
      setTtsError(err instanceof Error ? err.message : 'TTS failed.');
    } finally {
      setTtsLoading(false);
    }
  };

  const handleTranscribeToSubtitles = async (item: MediaItem) => {
    setTranscribingId(item.id);
    setStatusMessage(null);
    try {
      const resp = await fetch(item.url);
      const blob = await resp.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const res = String(reader.result || '');
          resolve(res.split(',')[1] || '');
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const apiResp = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: item.mimeType || 'audio/webm',
          durationSec: item.durationSec || 15,
          language: ttsLang === 'bn-BD' ? 'Bengali' : 'auto',
        }),
      });
      const data = await apiResp.json();
      if (!apiResp.ok) throw new Error(data.error || 'Transcription failed.');

      if (Array.isArray(data.subtitles) && data.subtitles.length > 0) {
        onInsertTranscribedSubtitles(
          data.subtitles,
          ttsLang === 'bn-BD' ? 'Bengali' : 'English'
        );
      } else {
        setStatusMessage('No spoken words detected in audio track.');
      }
    } catch (err: unknown) {
      setRecordError(err instanceof Error ? err.message : 'Failed to transcribe audio.');
    } finally {
      setTranscribingId(null);
    }
  };

  const handleBeatSyncBuiltIn = async (track: BuiltInAudioTrack) => {
    onSelectProjectMusic(track.id);
    const buffer = await getBuiltInAudioBuffer(track.id, 44100);
    if (!buffer) return;
    const analysis = analyzeAudioBeats(buffer);
    onBeatSyncProject(analysis.beatsSec, analysis.bpm);
    setStatusMessage(
      `Synced project cuts to "${track.title}" (${analysis.bpm} BPM · ${analysis.beatsSec.length} beats detected).`
    );
  };

  const handleBeatSyncCustom = async (item: MediaItem) => {
    const ctx = new AudioContext();
    try {
      const resp = await fetch(item.url);
      const arr = await resp.arrayBuffer();
      const buffer = await ctx.decodeAudioData(arr);
      const analysis = analyzeAudioBeats(buffer);
      onBeatSyncProject(analysis.beatsSec, analysis.bpm);
      setStatusMessage(
        `Synced project cuts to "${item.name}" (${analysis.bpm} BPM · ${analysis.beatsSec.length} beats detected).`
      );
    } finally {
      ctx.close().catch(() => {});
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            {t.audioTitle}
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {t.audioSubtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            title="Live Audio Output Level"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#13161D] border border-[#222734]"
          >
            <span className="text-[10px] font-mono-tabular text-slate-400">VU</span>
            <div className="w-20 h-2 bg-[#0B0D11] rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-75 ${
                  liveVu > 0.85 ? 'bg-rose-500' : liveVu > 0.6 ? 'bg-amber-400' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.round(liveVu * 100)}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            className="min-h-[42px] px-4 py-2 bg-[#1B202C] hover:bg-[#242B3B] text-white text-xs font-semibold rounded-lg border border-[#2A3142] flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4 text-emerald-400" />
            <span>{t.importAudioBtn}</span>
          </button>
          <input
            ref={audioInputRef}
            type="file"
            multiple
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) onImportFiles(e.target.files);
            }}
          />

          {isRecording ? (
            <button
              type="button"
              onClick={stopVoiceoverRecording}
              className="min-h-[42px] px-4 py-2 bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold rounded-lg flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span className="font-mono-tabular">Stop ({recordSec}s)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startVoiceoverRecording}
              className="min-h-[42px] px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4" />
              <span>Record Voice-Over</span>
            </button>
          )}
        </div>
      </div>

      {statusMessage && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {recordError && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300">
          {recordError}
        </div>
      )}

      {/* AI Voice-Over Narration Generator */}
      <div className="bg-[#13161D] border border-[#222734] rounded-xl p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">AI Voice-Over Generator (TTS)</h2>
          </div>
          {!aiAvailable && (
            <span className="text-[11px] text-amber-300">
              Requires GEMINI_API_KEY in Settings &gt; Secrets
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <textarea
            rows={2}
            value={ttsText}
            onChange={(e) => setTtsText(e.target.value)}
            placeholder="Type narration script in English or Bengali (বাংলা)..."
            className="lg:col-span-6 bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
          <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-2 items-center">
            <select
              value={ttsVoice}
              onChange={(e) => setTtsVoice(e.target.value)}
              className="bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-2 text-xs text-white"
            >
              <option value="Kore">Kore (Balanced)</option>
              <option value="Puck">Puck (Energetic)</option>
              <option value="Charon">Charon (Deep)</option>
              <option value="Fenrir">Fenrir (Trailer)</option>
              <option value="Zephyr">Zephyr (Warm)</option>
            </select>
            <select
              value={ttsLang}
              onChange={(e) => setTtsLang(e.target.value as 'en-US' | 'bn-BD')}
              className="bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-2 text-xs text-white"
            >
              <option value="en-US">English</option>
              <option value="bn-BD">Bengali (বাংলা)</option>
            </select>
            <input
              type="text"
              value={ttsStyle}
              onChange={(e) => setTtsStyle(e.target.value)}
              placeholder="Voice style..."
              className="bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-2 text-xs text-white"
            />
            <button
              type="button"
              disabled={ttsLoading || !ttsText.trim()}
              onClick={handleGenerateTTS}
              className="h-9 px-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {ttsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Generate</span>
            </button>
          </div>
        </div>
        {ttsError && <div className="text-xs text-rose-400">{ttsError}</div>}
      </div>

      {/* Custom Imported & Recorded Audio */}
      {customAudio.length > 0 && (
        <div className="bg-[#13161D] border border-[#222734] rounded-xl p-4">
          <h2 className="text-sm font-semibold text-white mb-3">
            Your Imported Audio & Voice-Overs ({customAudio.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {customAudio.map((item) => {
              const isPlaying = playingId === item.id;
              const isTranscribing = transcribingId === item.id;
              return (
                <div
                  key={item.id}
                  className="p-3 bg-[#0B0D11] border border-[#1E2430] rounded-lg flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => togglePlayCustom(item)}
                      className="w-9 h-9 rounded-lg bg-[#1A202C] hover:bg-emerald-500 hover:text-slate-950 text-white flex items-center justify-center shrink-0 transition-colors"
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{item.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono-tabular">
                        {(item.durationSec || 30).toFixed(1)}s · {(item.sizeBytes / 1024).toFixed(0)} KB
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isTranscribing}
                      onClick={() => handleTranscribeToSubtitles(item)}
                      className="px-2.5 py-1.5 bg-[#1A202C] hover:bg-[#252D3D] text-indigo-300 text-[11px] font-medium rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0"
                      title="Transcribe speech into timeline subtitles"
                    >
                      {isTranscribing ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Captions className="w-3 h-3" />
                      )}
                      <span>Auto-Subtitles</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBeatSyncCustom(item)}
                      className="px-2.5 py-1.5 bg-[#1A202C] hover:bg-[#252D3D] text-amber-300 text-[11px] font-medium rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Activity className="w-3 h-3" />
                      <span>Beat-Sync</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAddAudioClipAtPlayhead(item.id, item.name, true, item.durationSec || 10)
                      }
                      className="px-2.5 py-1.5 bg-[#1D2330] hover:bg-emerald-500 hover:text-slate-950 text-emerald-400 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0"
                    >
                      + Timeline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Built-in Music & Sound Effects */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-[#13161D] border border-[#222734] rounded-xl p-4">
          <div className="flex items-center gap-2 mb-3">
            <Music className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">Background Music Library</h2>
          </div>

          <div className="divide-y divide-[#1E2430]">
            {BUILTIN_MUSIC_TRACKS.map((track) => {
              const isPlaying = playingId === track.id;
              const isActive = activeMusicId === track.id;
              return (
                <div
                  key={track.id}
                  className="py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => togglePlayBuiltIn(track)}
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        isPlaying
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-[#1A202C] text-white hover:bg-[#252D3D]'
                      }`}
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{track.title}</div>
                      <div className="text-[11px] text-slate-400">
                        {track.mood} · <span className="font-mono-tabular">{track.bpm} BPM</span> ·{' '}
                        <span className="font-mono-tabular">{track.durationSec}s</span>
                      </div>
                    </div>
                  </div>

                  {/* Waveform Visualization */}
                  <div className="hidden md:flex items-center gap-0.5 h-7 w-32 shrink-0">
                    {track.waveform.slice(0, 24).map((bar, i) => (
                      <div
                        key={i}
                        style={{ height: `${Math.round(bar * 100)}%` }}
                        className={`w-1 rounded-full ${
                          isPlaying ? 'bg-emerald-400' : 'bg-[#2C3447]'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleBeatSyncBuiltIn(track)}
                      className="px-2.5 py-1.5 bg-[#1B202C] hover:bg-[#252D3D] text-amber-300 text-xs font-medium rounded-lg flex items-center gap-1 whitespace-nowrap"
                      title="Snap video cuts to this track's beat"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>Beat-Sync</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectProjectMusic(track.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-[#1B202C] text-slate-200 hover:bg-[#252D3D]'
                      }`}
                    >
                      {isActive ? 'Active' : 'Use Music'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#13161D] border border-[#222734] rounded-xl p-4">
          <div className="flex items-center gap-2 mb-3">
            <Volume2 className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">Sound Effects (SFX)</h2>
          </div>

          <div className="flex flex-col gap-2.5">
            {BUILTIN_SFX_TRACKS.map((sfx) => {
              const isPlaying = playingId === sfx.id;
              return (
                <div
                  key={sfx.id}
                  className="p-2.5 bg-[#0B0D11] border border-[#1E2430] rounded-lg flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => togglePlayBuiltIn(sfx)}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isPlaying ? 'bg-emerald-500 text-slate-950' : 'bg-[#1A202C] text-white'
                      }`}
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{sfx.title}</div>
                      <div className="text-[10px] text-slate-400 font-mono-tabular">
                        {sfx.mood} · {sfx.durationSec}s
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onAddAudioClipAtPlayhead(sfx.id, sfx.title, false, sfx.durationSec)
                    }
                    className="p-1.5 bg-[#1B202C] hover:bg-emerald-500 hover:text-slate-950 text-emerald-400 rounded-lg"
                    title="Insert at Timeline Playhead"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
