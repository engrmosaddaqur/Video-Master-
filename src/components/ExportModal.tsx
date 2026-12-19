import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  Film,
  Focus,
  History,
  Share2,
  X,
  Zap,
} from 'lucide-react';
import {
  AspectRatio,
  ExportFormat,
  ExportHistoryItem,
  ExportProfile,
  ExportQualityPreset,
  ExportResolution,
  MediaItem,
  ProjectData,
} from '../types/studio';
import {
  estimateFileSizeMB,
  exportProjectTurbo,
  exportProjectVideo,
  ExportProgress,
} from '../engine/exporter';
import { exportProjectWebCodecs, isWebCodecsSupported } from '../engine/webcodecs';
import { getAspectDimensions } from '../engine/compositor';
import { extractSubtitleClips, generateSRT, generateVTT } from '../engine/subtitles';
import { computeExportETA } from '../engine/timelineMath';
import { isElectronDesktop, saveOrExportBlob, shareBlobNative } from '../services/nativeBridge';
import { StudioLang, TRANSLATIONS } from '../i18n/translations';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectData;
  mediaMap: Map<string, MediaItem>;
  ffmpegAvailable: boolean;
  exportHistory: ExportHistoryItem[];
  onExportComplete: (item: ExportHistoryItem) => void;
  lang?: StudioLang;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  project,
  mediaMap,
  ffmpegAvailable,
  exportHistory,
  onExportComplete,
  lang = 'en',
}) => {
  const t = TRANSLATIONS[lang];
  const webCodecsCapable = isWebCodecsSupported();
  const [tab, setTab] = useState<'settings' | 'history'>('settings');
  const [profile, setProfile] = useState<ExportProfile>({
    fileName: project.name.replace(/\s+/g, '_') || 'VIDEO_MASTER_Video',
    aspectRatio: project.aspectRatio,
    resolution: '1080p',
    fps: 30,
    format: ffmpegAvailable || webCodecsCapable ? 'mp4-h264' : 'webm',
    quality: 'high',
    videoBitrateMbps: 8,
    audioBitrateKbps: 192,
  });

  const [turboMode, setTurboMode] = useState(true);
  const [webCodecsMode, setWebCodecsMode] = useState(webCodecsCapable && !ffmpegAvailable);
  const [smartReframeBatch, setSmartReframeBatch] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedPathNote, setSavedPathNote] = useState<string | null>(null);
  const [renderedVideo, setRenderedVideo] = useState<{
    url: string;
    blob: Blob;
    fileName: string;
    sizeBytes: number;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const exportStartRef = useRef<number>(0);
  const [etaLabel, setEtaLabel] = useState<string>('');

  if (!isOpen) return null;

  const resHeightMap: Record<ExportResolution, number> = {
    '480p': 480,
    '720p': 720,
    '1080p': 1080,
    '1440p': 1440,
    '2160p': 2160,
  };
  const dims = getAspectDimensions(
    profile.aspectRatio,
    resHeightMap[profile.resolution],
    project.customWidth,
    project.customHeight
  );
  const estSizeMB = estimateFileSizeMB(
    project.durationSec,
    profile.videoBitrateMbps,
    profile.audioBitrateKbps
  );

  const handleQualityChange = (q: ExportQualityPreset) => {
    const bitrateMap: Record<ExportQualityPreset, number> = {
      draft: 3,
      standard: 6,
      high: 10,
      master: 18,
    };
    setProfile((p) => ({ ...p, quality: q, videoBitrateMbps: bitrateMap[q] }));
  };

  const runSinglePipeline = async (
    targetProject: ProjectData,
    targetProfile: ExportProfile,
    onProg: (p: ExportProgress) => void,
    signal: AbortSignal
  ) => {
    const useWebCodecs =
      webCodecsMode &&
      webCodecsCapable &&
      targetProfile.format.startsWith('mp4');

    if (useWebCodecs) {
      try {
        return await exportProjectWebCodecs(targetProject, mediaMap, targetProfile, onProg, signal);
      } catch (wcErr: unknown) {
        if ((wcErr as Error)?.name === 'AbortError' || signal.aborted) throw wcErr;
        onProg({
          percent: 5,
          phase: 'rendering',
          message: 'WebCodecs unavailable — falling back to native renderer...',
        });
      }
    }

    const canTurbo =
      turboMode &&
      ffmpegAvailable &&
      targetProfile.format !== 'webm' &&
      !targetProject.clips.some((c) => c.type === 'video' && c.mediaId);

    return canTurbo
      ? exportProjectTurbo(targetProject, mediaMap, targetProfile, onProg, signal)
      : exportProjectVideo(targetProject, mediaMap, targetProfile, onProg, signal);
  };

  const handleStartExport = async () => {
    setErrorMsg(null);
    setSavedPathNote(null);
    setRenderedVideo(null);
    setEtaLabel('');
    setExporting(true);
    exportStartRef.current = performance.now();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await runSinglePipeline(
        project,
        profile,
        (p) => {
          setProgress(p);
          setEtaLabel(computeExportETA(p.percent, performance.now() - exportStartRef.current));
        },
        controller.signal
      );

      const url = URL.createObjectURL(result.blob);
      setRenderedVideo({
        url,
        blob: result.blob,
        fileName: result.fileName,
        sizeBytes: result.blob.size,
      });

      const historyItem: ExportHistoryItem = {
        id: `exp_${crypto.randomUUID()}`,
        projectName: project.name,
        fileName: result.fileName,
        format: profile.format,
        resolution: profile.resolution,
        fps: profile.fps,
        durationSec: project.durationSec,
        fileSizeBytes: result.blob.size,
        createdAt: Date.now(),
        blobUrl: url,
      };
      onExportComplete(historyItem);

      const saveRes = await saveOrExportBlob(result.blob, result.fileName);
      if (saveRes.filePath) {
        setSavedPathNote(`Saved to ${saveRes.filePath}`);
      }
    } catch (err: unknown) {
      if ((err as Error).name === 'AbortError') {
        setErrorMsg('Export cancelled.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
      }
    } finally {
      setExporting(false);
    }
  };

  const subtitleClipsCount = extractSubtitleClips(project.clips).length;

  const handleDownloadSubtitleFile = async (kind: 'srt' | 'vtt') => {
    const content = kind === 'srt' ? generateSRT(project.clips) : generateVTT(project.clips);
    if (!content) return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const safeBase = profile.fileName.replace(/\s+/g, '_') || 'VIDEO_MASTER_subtitles';
    await saveOrExportBlob(blob, `${safeBase}.${kind}`);
  };

  const buildReframedProject = (src: ProjectData, useSmartReframe: boolean): ProjectData => {
    if (useSmartReframe) {
      return {
        ...src,
        autoConfig: { ...src.autoConfig, imageScaleMode: 'cover' },
        clips: src.clips.map((c) => ({
          ...c,
          effects: {
            ...c.effects,
            subjectFocusX: c.effects.subjectFocusX ?? 50,
            subjectFocusY: c.effects.subjectFocusY ?? 40,
          },
        })),
      };
    }
    return {
      ...src,
      clips: src.clips.map((c) => ({
        ...c,
        effects: {
          ...c.effects,
          subjectFocusX: 50,
          subjectFocusY: 50,
        },
      })),
    };
  };

  const handleBatchMultiAspectExport = async () => {
    setErrorMsg(null);
    setSavedPathNote(null);
    setRenderedVideo(null);
    setExporting(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const batchRatios: AspectRatio[] = ['16:9', '9:16', '1:1'];
    const batchProject = buildReframedProject(project, smartReframeBatch);

    try {
      for (let i = 0; i < batchRatios.length; i++) {
        const ratio = batchRatios[i];
        const ratioTag = ratio.replace(':', 'x');
        const ratioProfile: ExportProfile = {
          ...profile,
          aspectRatio: ratio,
          fileName: `${profile.fileName || project.name}_${ratioTag}`,
        };

        const report = (p: ExportProgress) => {
          setProgress({
            ...p,
            message: `[${i + 1}/3 · ${ratio}] ${p.message}`,
          });
        };

        const result = await runSinglePipeline(
          batchProject,
          ratioProfile,
          report,
          controller.signal
        );

        const url = URL.createObjectURL(result.blob);
        setRenderedVideo({
          url,
          blob: result.blob,
          fileName: result.fileName,
          sizeBytes: result.blob.size,
        });

        onExportComplete({
          id: `exp_${crypto.randomUUID()}`,
          projectName: `${project.name} (${ratio})`,
          fileName: result.fileName,
          format: ratioProfile.format,
          resolution: ratioProfile.resolution,
          fps: ratioProfile.fps,
          durationSec: project.durationSec,
          fileSizeBytes: result.blob.size,
          createdAt: Date.now(),
          blobUrl: url,
        });

        await saveOrExportBlob(result.blob, result.fileName);
      }
    } catch (err: unknown) {
      if ((err as Error).name === 'AbortError') {
        setErrorMsg('Batch export cancelled.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Batch export failed.');
      }
    } finally {
      setExporting(false);
    }
  };

  const handleShare = async () => {
    if (!renderedVideo) return;
    try {
      await shareBlobNative(renderedVideo.blob, renderedVideo.fileName, project.name);
    } catch {
      // user dismissed share sheet
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-[#13161D] border border-[#252B3B] rounded-2xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#222734]">
          <div className="flex items-center gap-3">
            <Film className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-semibold text-white">{t.exportModalTitle}</h2>
              <p className="text-xs text-slate-400">
                {dims.width}×{dims.height} · {profile.fps} FPS · Est. {estSizeMB} MB
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#0B0D11] rounded-lg border border-[#222734]">
              <button
                type="button"
                onClick={() => setTab('settings')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  tab === 'settings' ? 'bg-[#1D222E] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.exportSettingsTab}
              </button>
              <button
                type="button"
                onClick={() => setTab('history')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  tab === 'history' ? 'bg-[#1D222E] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>{t.exportHistoryTab} ({exportHistory.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (exporting) abortRef.current?.abort();
                onClose();
              }}
              aria-label="Close Export Modal"
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-[#1E2430]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {tab === 'settings' ? (
          <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Left Info / Preview Summary */}
            <div className="md:col-span-5 flex flex-col gap-4">
              <div className="bg-[#0B0D11] border border-[#222734] rounded-xl p-4 flex flex-col gap-3">
                <div className="text-xs font-medium text-slate-400">Output Summary</div>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="bg-[#13161D] p-2.5 rounded-lg border border-[#1E2430]">
                    <div className="text-slate-400">Duration</div>
                    <div className="font-mono-tabular text-white font-semibold mt-0.5">
                      {project.durationSec.toFixed(1)}s
                    </div>
                  </div>
                  <div className="bg-[#13161D] p-2.5 rounded-lg border border-[#1E2430]">
                    <div className="text-slate-400">Est. Size</div>
                    <div className="font-mono-tabular text-emerald-400 font-semibold mt-0.5">
                      {estSizeMB} MB
                    </div>
                  </div>
                  <div className="bg-[#13161D] p-2.5 rounded-lg border border-[#1E2430]">
                    <div className="text-slate-400">Dimensions</div>
                    <div className="font-mono-tabular text-white font-semibold mt-0.5">
                      {dims.width}×{dims.height}
                    </div>
                  </div>
                  <div className="bg-[#13161D] p-2.5 rounded-lg border border-[#1E2430]">
                    <div className="text-slate-400">Codec Engine</div>
                    <div className="text-white font-semibold mt-0.5">
                      {webCodecsMode && webCodecsCapable && profile.format.startsWith('mp4')
                        ? 'WebCodecs H.264'
                        : ffmpegAvailable && profile.format !== 'webm'
                        ? 'FFmpeg'
                        : 'WebM Native'}
                    </div>
                  </div>
                </div>
              </div>

              {renderedVideo && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="truncate">{renderedVideo.fileName}</span>
                  </div>
                  {savedPathNote && (
                    <div className="text-[11px] text-emerald-300/90 truncate">{savedPathNote}</div>
                  )}
                  {renderedVideo.fileName.endsWith('.gif') ? (
                    <img
                      src={renderedVideo.url}
                      alt={renderedVideo.fileName}
                      className="w-full rounded-lg bg-black max-h-40 object-contain"
                    />
                  ) : (
                    <video
                      src={renderedVideo.url}
                      controls
                      className="w-full rounded-lg bg-black max-h-40 object-contain"
                    />
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => saveOrExportBlob(renderedVideo.blob, renderedVideo.fileName)}
                      className="flex-1 py-2 px-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        {isElectronDesktop() ? 'Save to Disk' : 'Save'} ({(renderedVideo.sizeBytes / (1024 * 1024)).toFixed(2)} MB)
                      </span>
                    </button>
                    {typeof navigator.share === 'function' && (
                      <button
                        type="button"
                        onClick={handleShare}
                        className="py-2 px-3 bg-[#1A1E28] hover:bg-[#232938] text-white text-xs rounded-lg flex items-center gap-1.5 border border-[#2C3447]"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {/* Right Parameter Controls */}
            <div className="md:col-span-7 flex flex-col gap-3.5">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">File Name</label>
                <input
                  type="text"
                  value={profile.fileName}
                  onChange={(e) => setProfile((p) => ({ ...p, fileName: e.target.value }))}
                  className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Format & Codec</label>
                  <select
                    value={profile.format}
                    onChange={(e) => setProfile((p) => ({ ...p, format: e.target.value as ExportFormat }))}
                    className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="mp4-h264">MP4 (H.264 / AAC)</option>
                    <option value="mp4-h265">MP4 (H.265 / HEVC)</option>
                    <option value="mov">MOV (QuickTime)</option>
                    <option value="webm">WebM (VP9 / Opus)</option>
                    <option value="gif">Animated GIF</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Resolution</label>
                  <select
                    value={profile.resolution}
                    onChange={(e) => setProfile((p) => ({ ...p, resolution: e.target.value as ExportResolution }))}
                    className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="480p">480p SD</option>
                    <option value="720p">720p HD</option>
                    <option value="1080p">1080p Full HD</option>
                    <option value="1440p">1440p QHD</option>
                    <option value="2160p">2160p 4K Ultra HD</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Aspect Ratio</label>
                  <select
                    value={profile.aspectRatio}
                    onChange={(e) => setProfile((p) => ({ ...p, aspectRatio: e.target.value as AspectRatio }))}
                    className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="16:9">16:9 (YouTube / Landscape)</option>
                    <option value="9:16">9:16 (Reels / Shorts / TikTok)</option>
                    <option value="1:1">1:1 (Square Social)</option>
                    <option value="4:5">4:5 (Instagram Portrait)</option>
                    <option value="4:3">4:3 (Standard)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Frame Rate</label>
                  <select
                    value={profile.fps}
                    onChange={(e) => setProfile((p) => ({ ...p, fps: Number(e.target.value) as ExportProfile['fps'] }))}
                    className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value={24}>24 FPS (Cinema)</option>
                    <option value={25}>25 FPS (PAL)</option>
                    <option value={30}>30 FPS (Standard)</option>
                    <option value={50}>50 FPS (Smooth PAL)</option>
                    <option value={60}>60 FPS (High Motion)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Quality Preset</label>
                  <select
                    value={profile.quality}
                    onChange={(e) => handleQualityChange(e.target.value as ExportQualityPreset)}
                    className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="draft">Draft (Fast)</option>
                    <option value="standard">Standard (Balanced)</option>
                    <option value="high">High Quality (Recommended)</option>
                    <option value="master">Master Studio</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Audio Bitrate</label>
                  <select
                    value={profile.audioBitrateKbps}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        audioBitrateKbps: Number(e.target.value) as 128 | 192 | 320,
                      }))
                    }
                    className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value={128}>128 kbps</option>
                    <option value={192}>192 kbps (Recommended)</option>
                    <option value={320}>320 kbps (Studio)</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Video Bitrate</span>
                  <span className="font-mono-tabular text-slate-200">{profile.videoBitrateMbps} Mbps</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={28}
                  step={1}
                  value={profile.videoBitrateMbps}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, videoBitrateMbps: Number(e.target.value) }))
                  }
                  className="w-full accent-emerald-500"
                />
              </div>

              {webCodecsCapable && profile.format.startsWith('mp4') && (
                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0B0D11] border border-[#222734] cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <Cpu className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-xs font-medium text-white">{t.webcodecsLabel}</div>
                      <div className="text-[11px] text-slate-400">{t.webcodecsHint}</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={webCodecsMode}
                    onChange={(e) => setWebCodecsMode(e.target.checked)}
                    className="accent-emerald-500 w-4 h-4"
                  />
                </label>
              )}

              {ffmpegAvailable && profile.format !== 'webm' && !webCodecsMode && (
                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0B0D11] border border-[#222734] cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs font-medium text-white">{t.turboRenderLabel}</div>
                      <div className="text-[11px] text-slate-400">
                        Direct frame-pipe & Offline Audio WAV muxing for photo/title projects
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={turboMode}
                    onChange={(e) => setTurboMode(e.target.checked)}
                    className="accent-emerald-500 w-4 h-4"
                  />
                </label>
              )}

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0B0D11] border border-[#222734] cursor-pointer">
                <div className="flex items-center gap-2.5">
                  <Focus className="w-4 h-4 text-sky-400 shrink-0" />
                  <div>
                    <div className="text-xs font-medium text-white">{t.smartReframeBatchLabel}</div>
                    <div className="text-[11px] text-slate-400">{t.smartReframeBatchHint}</div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={smartReframeBatch}
                  onChange={(e) => setSmartReframeBatch(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4"
                />
              </label>

              {/* Rendering Progress */}
              {exporting && progress && (
                <div className="bg-[#0B0D11] border border-[#222734] rounded-xl p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-slate-200 font-medium truncate">{progress.message}</span>
                    <span className="font-mono-tabular text-emerald-400 font-semibold whitespace-nowrap shrink-0">
                      {progress.percent}%{etaLabel ? ` · ETA ${etaLabel}` : ''}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[#1A1E28] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-200"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>
              )}

              {subtitleClipsCount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#0B0D11] border border-[#222734] text-xs">
                  <span className="text-slate-400">
                    Subtitles & Titles ({subtitleClipsCount} cues)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadSubtitleFile('srt')}
                      className="px-2.5 py-1 bg-[#1A1E28] hover:bg-[#232938] text-emerald-400 font-medium rounded-md border border-[#2A3142]"
                    >
                      Download .SRT
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadSubtitleFile('vtt')}
                      className="px-2.5 py-1 bg-[#1A1E28] hover:bg-[#232938] text-emerald-400 font-medium rounded-md border border-[#2A3142]"
                    >
                      Download .VTT
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                {exporting ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="px-4 py-2.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-semibold rounded-lg border border-rose-500/30"
                  >
                    {t.cancelExportBtn}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2.5 text-xs font-medium text-slate-300 hover:text-white bg-[#1A1E28] rounded-lg"
                    >
                      {t.closeBtn}
                    </button>
                    <button
                      type="button"
                      onClick={handleBatchMultiAspectExport}
                      title="Export 16:9 Landscape, 9:16 Reels, and 1:1 Square sequentially"
                      className="px-3.5 py-2.5 bg-[#1B212E] hover:bg-[#242C3D] text-emerald-400 text-xs font-semibold rounded-lg border border-[#2B3346] whitespace-nowrap shrink-0"
                    >
                      {t.batchExportBtn}
                    </button>
                    <button
                      type="button"
                      onClick={handleStartExport}
                      className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-4 h-4" />
                      <span>{t.renderAndExportBtn}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-5 max-h-[420px] overflow-y-auto">
            {exportHistory.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                No exports rendered yet. Render your first video from the Export Settings tab.
              </div>
            ) : (
              <div className="divide-y divide-[#222734]">
                {exportHistory.map((item) => (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">{item.fileName}</div>
                      <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5 font-mono-tabular">
                        <span>{item.resolution}</span>
                        <span>·</span>
                        <span>{item.fps} FPS</span>
                        <span>·</span>
                        <span>{(item.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB</span>
                        <span>·</span>
                        <span>{new Date(item.createdAt).toLocaleTimeString()}</span>
                      </div>
                    </div>
                    {item.blobUrl && (
                      <a
                        href={item.blobUrl}
                        download={item.fileName}
                        className="px-3 py-1.5 bg-[#1D2330] hover:bg-[#272F40] text-emerald-400 text-xs font-medium rounded-lg flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
