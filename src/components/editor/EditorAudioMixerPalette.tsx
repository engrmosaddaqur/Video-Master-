import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, RotateCcw, SlidersHorizontal, Unlock, Volume2, VolumeX, X } from 'lucide-react';
import {
  AudioEQPreset as EQPresetType,
  MediaItem,
  ProjectData,
  TimelineClip,
} from '../../types/studio';
import { captureCanvasThumbnail, getAspectDimensions } from '../../engine/compositor';
import { getEQPresetGains } from '../../engine/timelineMath';

export type MixerPaletteTab = 'mixer' | 'scopes';

interface EditorAudioMixerPaletteProps {
  project: ProjectData;
  mediaMap: Map<string, MediaItem>;
  currentTime: number;
  selectedClip: TimelineClip | null;
  activeTab: MixerPaletteTab;
  onChangeTab: (tab: MixerPaletteTab) => void;
  onToggleTrackProp: (trackId: string, prop: 'muted' | 'locked' | 'visible') => void;
  onUpdateSelectedClip: (updater: (c: TimelineClip) => TimelineClip) => void;
  onSelectClip: (clipId: string) => void;
  onResetGrading: () => void;
  onClose: () => void;
}

interface HistogramData {
  r: number[];
  g: number[];
  b: number[];
  luma: number[];
  avgLuma: number;
}

const BINS = 24;

function computeHistogramFromDataUrl(dataUrl: string): Promise<HistogramData | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 96;
        c.height = 54;
        const ctx = c.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
        const r = new Array<number>(BINS).fill(0);
        const g = new Array<number>(BINS).fill(0);
        const b = new Array<number>(BINS).fill(0);
        const luma = new Array<number>(BINS).fill(0);
        let sumLuma = 0;
        const totalPx = pixels.length / 4;
        for (let i = 0; i < pixels.length; i += 4) {
          const rv = pixels[i];
          const gv = pixels[i + 1];
          const bv = pixels[i + 2];
          const lv = 0.2126 * rv + 0.7152 * gv + 0.0722 * bv;
          sumLuma += lv;
          r[Math.min(BINS - 1, Math.floor((rv / 256) * BINS))]++;
          g[Math.min(BINS - 1, Math.floor((gv / 256) * BINS))]++;
          b[Math.min(BINS - 1, Math.floor((bv / 256) * BINS))]++;
          luma[Math.min(BINS - 1, Math.floor((lv / 256) * BINS))]++;
        }
        const norm = (arr: number[]) => {
          const max = Math.max(1, ...arr);
          return arr.map((v) => v / max);
        };
        resolve({
          r: norm(r),
          g: norm(g),
          b: norm(b),
          luma: norm(luma),
          avgLuma: Math.round((sumLuma / Math.max(1, totalPx) / 255) * 100),
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export const EditorAudioMixerPalette: React.FC<EditorAudioMixerPaletteProps> = ({
  project,
  mediaMap,
  currentTime,
  selectedClip,
  activeTab,
  onChangeTab,
  onToggleTrackProp,
  onUpdateSelectedClip,
  onSelectClip,
  onResetGrading,
  onClose,
}) => {
  const [histogram, setHistogram] = useState<HistogramData | null>(null);
  const dims = getAspectDimensions(project.aspectRatio, 720);

  useEffect(() => {
    if (activeTab !== 'scopes') return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const snap = captureCanvasThumbnail(project, mediaMap, currentTime, 160, 90);
      if (!snap || cancelled) return;
      computeHistogramFromDataUrl(snap).then((res) => {
        if (!cancelled) setHistogram(res);
      });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeTab, currentTime, project, mediaMap]);

  const orderedTracks = [...project.tracks].sort((a, b) => {
    if (a.type === 'audio' && b.type !== 'audio') return -1;
    if (a.type !== 'audio' && b.type === 'audio') return 1;
    return 0;
  });

  const firstAudioClip = project.clips.find((c) => c.type === 'audio' || c.type === 'video');

  return (
    <div className="bg-[#13161D] border border-[#222734] rounded-xl overflow-hidden flex flex-col">
      {/* Palette Title Bar */}
      <div className="px-3 py-1.5 bg-[#0E1117] border-b border-[#222734] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onChangeTab('mixer')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                activeTab === 'mixer' ? 'bg-[#1D2330] text-emerald-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              Audio Mixer
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('scopes')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                activeTab === 'scopes' ? 'bg-[#1D2330] text-emerald-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              Color Scopes & Info
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close Palette"
          className="p-1 text-slate-400 hover:text-white rounded"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {activeTab === 'mixer' ? (
        <div className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
          {/* Track Strips */}
          <div className="lg:col-span-7 flex gap-2 overflow-x-auto pb-1">
            {orderedTracks.map((tr) => {
              const clipsOnTrack = project.clips.filter((c) => c.trackId === tr.id);
              const isAudio = tr.type === 'audio';
              return (
                <div
                  key={tr.id}
                  className="min-w-[126px] bg-[#0B0D11] border border-[#222734] rounded-lg p-2 flex flex-col justify-between gap-2 shrink-0"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider ${
                          isAudio ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {tr.type}
                      </span>
                      <span className="font-mono-tabular text-[10px] text-slate-500">
                        {clipsOnTrack.length}
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-slate-200 truncate mt-0.5">
                      {tr.name}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 pt-1 border-t border-[#1C212C]">
                    <button
                      type="button"
                      onClick={() => onToggleTrackProp(tr.id, 'muted')}
                      title={tr.muted ? 'Unmute Track' : 'Mute Track'}
                      className={`flex-1 py-1 rounded text-[10px] font-semibold flex items-center justify-center gap-1 ${
                        tr.muted
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                          : 'bg-[#161B26] text-slate-300 hover:text-white'
                      }`}
                    >
                      {tr.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                    </button>
                    {!isAudio && (
                      <button
                        type="button"
                        onClick={() => onToggleTrackProp(tr.id, 'visible')}
                        title={tr.visible ? 'Hide Track' : 'Show Track'}
                        className={`flex-1 py-1 rounded text-[10px] font-semibold flex items-center justify-center ${
                          !tr.visible
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : 'bg-[#161B26] text-slate-300 hover:text-white'
                        }`}
                      >
                        {tr.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleTrackProp(tr.id, 'locked')}
                      title={tr.locked ? 'Unlock Track' : 'Lock Track'}
                      className={`flex-1 py-1 rounded text-[10px] font-semibold flex items-center justify-center ${
                        tr.locked
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'bg-[#161B26] text-slate-300 hover:text-white'
                      }`}
                    >
                      {tr.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Clip Audio Controls */}
          <div className="lg:col-span-5 bg-[#0B0D11] border border-[#222734] rounded-lg p-2.5 flex flex-col gap-2">
            {selectedClip && (selectedClip.type === 'audio' || selectedClip.type === 'video') ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-white truncate">
                    {selectedClip.label}
                  </span>
                  <span className="font-mono-tabular text-[10px] text-emerald-400">
                    {Math.round(selectedClip.volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Clip Gain"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={selectedClip.volume}
                  onChange={(e) =>
                    onUpdateSelectedClip((c) => ({ ...c, volume: Number(e.target.value) }))
                  }
                  className="w-full accent-emerald-500"
                />
                <div className="grid grid-cols-3 gap-2 text-[10px]">
                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>Fade In {selectedClip.fadeInSec.toFixed(1)}s</span>
                    <input
                      type="range"
                      min={0}
                      max={3}
                      step={0.1}
                      value={selectedClip.fadeInSec}
                      onChange={(e) =>
                        onUpdateSelectedClip((c) => ({ ...c, fadeInSec: Number(e.target.value) }))
                      }
                      className="w-full accent-emerald-500"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>Fade Out {selectedClip.fadeOutSec.toFixed(1)}s</span>
                    <input
                      type="range"
                      min={0}
                      max={3}
                      step={0.1}
                      value={selectedClip.fadeOutSec}
                      onChange={(e) =>
                        onUpdateSelectedClip((c) => ({ ...c, fadeOutSec: Number(e.target.value) }))
                      }
                      className="w-full accent-emerald-500"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 text-slate-400">
                    <span>EQ Preset</span>
                    <select
                      value={selectedClip.eqPreset || 'flat'}
                      onChange={(e) => {
                        const preset = e.target.value as EQPresetType;
                        const gains = getEQPresetGains(preset);
                        onUpdateSelectedClip((c) => ({
                          ...c,
                          eqPreset: preset,
                          eqGainLow: gains.low,
                          eqGainMid: gains.mid,
                          eqGainHigh: gains.high,
                        }));
                      }}
                      className="bg-[#13161D] border border-[#252B3B] rounded px-1 py-0.5 text-white text-[10px]"
                    >
                      <option value="flat">Flat</option>
                      <option value="voice_clarity">Voice</option>
                      <option value="bass_boost">Bass</option>
                      <option value="cinema_warm">Warm</option>
                    </select>
                  </label>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-start justify-center gap-1.5 h-full text-slate-400 text-[11px]">
                <span>Select a video or audio clip to adjust gain, fades, and EQ.</span>
                {firstAudioClip && (
                  <button
                    type="button"
                    onClick={() => onSelectClip(firstAudioClip.id)}
                    className="px-2 py-1 rounded bg-[#161B26] text-emerald-400 hover:bg-[#1F2736] text-[10px] font-medium"
                  >
                    Select {firstAudioClip.label}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
          {/* Live Luminance / RGB Histogram */}
          <div className="lg:col-span-6 bg-[#0B0D11] border border-[#222734] rounded-lg p-2.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-slate-300">
                Frame Histogram (Luma & RGB)
              </span>
              {histogram && (
                <span className="font-mono-tabular text-[10px] text-slate-400">
                  Avg Luma {histogram.avgLuma}%
                </span>
              )}
            </div>
            {histogram ? (
              <div className="h-20 flex items-end gap-[2px] relative bg-[#080A0E] rounded p-1.5 border border-[#1B202C]">
                {histogram.luma.map((v, idx) => (
                  <div key={idx} className="flex-1 h-full flex items-end relative">
                    <div
                      style={{ height: `${Math.round(histogram.r[idx] * 100)}%` }}
                      className="w-full absolute bottom-0 bg-rose-500/35 rounded-t-[1px]"
                    />
                    <div
                      style={{ height: `${Math.round(histogram.g[idx] * 100)}%` }}
                      className="w-full absolute bottom-0 bg-emerald-500/35 rounded-t-[1px]"
                    />
                    <div
                      style={{ height: `${Math.round(histogram.b[idx] * 100)}%` }}
                      className="w-full absolute bottom-0 bg-sky-500/35 rounded-t-[1px]"
                    />
                    <div
                      style={{ height: `${Math.round(v * 100)}%` }}
                      className="w-full absolute bottom-0 border-t border-white/60"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-20 flex items-center justify-center text-[11px] text-slate-500 bg-[#080A0E] rounded border border-[#1B202C]">
                Scrub onto a visual clip to compute histogram
              </div>
            )}
          </div>

          {/* Sequence & Selected Clip Info */}
          <div className="lg:col-span-6 bg-[#0B0D11] border border-[#222734] rounded-lg p-2.5 flex flex-col justify-between gap-2">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-[11px]">
              <div>
                <div className="text-slate-500 text-[10px]">Canvas</div>
                <div className="font-mono-tabular text-slate-200">{dims.width}×{dims.height}</div>
              </div>
              <div>
                <div className="text-slate-500 text-[10px]">Frame Rate</div>
                <div className="font-mono-tabular text-slate-200">{project.fps} fps</div>
              </div>
              <div>
                <div className="text-slate-500 text-[10px]">Markers</div>
                <div className="font-mono-tabular text-slate-200">{project.markers?.length || 0}</div>
              </div>
              {selectedClip ? (
                <>
                  <div>
                    <div className="text-slate-500 text-[10px]">Color Preset</div>
                    <div className="text-slate-200 capitalize">{selectedClip.effects.preset}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[10px]">Blend / Mask</div>
                    <div className="text-slate-200 capitalize">
                      {(selectedClip.blendMode || 'normal').replace('source-over', 'normal')} · {selectedClip.maskShape || 'none'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[10px]">Keyframes</div>
                    <div className="font-mono-tabular text-slate-200">{selectedClip.keyframes?.length || 0}</div>
                  </div>
                </>
              ) : (
                <div className="col-span-3 text-slate-500 text-[10px]">
                  No clip selected — click any timeline clip for grading & mask stats.
                </div>
              )}
            </div>
            {selectedClip && (
              <div className="pt-1.5 border-t border-[#1C212C] flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-400 truncate">
                  {selectedClip.label} · Speed {selectedClip.speed}x
                </span>
                <button
                  type="button"
                  onClick={onResetGrading}
                  className="px-2 py-0.5 rounded bg-[#161B26] hover:bg-[#1F2736] text-slate-200 text-[10px] font-medium flex items-center gap-1 shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Grade</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
