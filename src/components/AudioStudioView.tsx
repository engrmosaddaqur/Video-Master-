import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Music,
  Pause,
  Play,
  Plus,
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

interface AudioStudioViewProps {
  mediaLibrary: MediaItem[];
  activeMusicId: string;
  onSelectProjectMusic: (trackId: string) => void;
  onAddAudioClipAtPlayhead: (audioIdOrMediaId: string, label: string, isCustom: boolean, durationSec: number) => void;
  onImportFiles: (files: FileList | File[]) => Promise<MediaItem[]>;
}

export const AudioStudioView: React.FC<AudioStudioViewProps> = ({
  mediaLibrary,
  activeMusicId,
  onSelectProjectMusic,
  onAddAudioClipAtPlayhead,
  onImportFiles,
}) => {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  const customAudio = mediaLibrary.filter((m) => m.type === 'audio');

  const stopPlayback = () => {
    try {
      activeSourceRef.current?.stop();
    } catch {
      // ignore
    }
    activeSourceRef.current = null;
    setPlayingId(null);
  };

  useEffect(() => {
    return () => {
      stopPlayback();
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    };
  }, []);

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
    src.connect(ctx.destination);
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
    src.connect(ctx.destination);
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
        const file = new File([blob], `Voiceover_${new Date().toLocaleTimeString().replace(/[: ]/g, '-')}.webm`, {
          type: blob.type,
        });
        const [saved] = await onImportFiles([file]);
        if (saved) {
          onAddAudioClipAtPlayhead(saved.id, saved.name, true, saved.durationSec || Math.max(2, recordSec));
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

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Audio Studio & Voice-Over
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Audition royalty-free scores, trigger SFX, import MP3/WAV/M4A, or record live voice-overs
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            className="min-h-[42px] px-4 py-2 bg-[#1B202C] hover:bg-[#242B3B] text-white text-xs font-semibold rounded-lg border border-[#2A3142] flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4 text-emerald-400" />
            <span>Import Music / Audio</span>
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

      {recordError && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300">
          {recordError}
        </div>
      )}

      {/* Custom Imported & Recorded Audio */}
      {customAudio.length > 0 && (
        <div className="bg-[#13161D] border border-[#222734] rounded-xl p-4">
          <h2 className="text-sm font-semibold text-white mb-3">
            Your Imported Audio & Voice-Overs ({customAudio.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {customAudio.map((item) => {
              const isPlaying = playingId === item.id;
              return (
                <div
                  key={item.id}
                  className="p-3 bg-[#0B0D11] border border-[#1E2430] rounded-lg flex items-center justify-between gap-3"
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
                  <button
                    type="button"
                    onClick={() =>
                      onAddAudioClipAtPlayhead(item.id, item.name, true, item.durationSec || 10)
                    }
                    className="px-3 py-1.5 bg-[#1D2330] hover:bg-emerald-500 hover:text-slate-950 text-emerald-400 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0"
                  >
                    + Add to Timeline
                  </button>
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
                  <div className="hidden md:flex items-center gap-0.5 h-7 w-36 shrink-0">
                    {track.waveform.slice(0, 28).map((bar, i) => (
                      <div
                        key={i}
                        style={{ height: `${Math.round(bar * 100)}%` }}
                        className={`w-1 rounded-full ${
                          isPlaying ? 'bg-emerald-400' : 'bg-[#2C3447]'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectProjectMusic(track.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#1B202C] text-slate-200 hover:bg-[#252D3D]'
                    }`}
                  >
                    {isActive ? 'Active in Project' : 'Use Music'}
                  </button>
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
