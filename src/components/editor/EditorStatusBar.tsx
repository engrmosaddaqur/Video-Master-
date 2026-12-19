import React from 'react';
import { Maximize2 } from 'lucide-react';
import { TimelineClip } from '../../types/studio';
import { formatTimecode } from '../VideoPreviewCanvas';
import { StudioLang, TRANSLATIONS } from '../../i18n/translations';

interface EditorStatusBarProps {
  razorMode: boolean;
  snapEnabled: boolean;
  selectedClip: TimelineClip | null;
  selectedCount: number;
  width: number;
  height: number;
  fps: number;
  trackCount: number;
  clipCount: number;
  currentTime: number;
  durationSec: number;
  pxPerSec: number;
  ffmpegAvailable: boolean;
  webgl2Available: boolean;
  webcodecsAvailable: boolean;
  lang?: StudioLang;
  onFitTimeline: () => void;
}

export const EditorStatusBar: React.FC<EditorStatusBarProps> = ({
  razorMode,
  snapEnabled,
  selectedClip,
  selectedCount,
  width,
  height,
  fps,
  trackCount,
  clipCount,
  currentTime,
  durationSec,
  pxPerSec,
  ffmpegAvailable,
  webgl2Available,
  webcodecsAvailable,
  lang = 'en',
  onFitTimeline,
}) => {
  const t = TRANSLATIONS[lang];
  const zoomPct = Math.round((pxPerSec / 48) * 100);

  return (
    <footer
      role="status"
      aria-label="Editor Status Bar"
      className="bg-[#0B0E14] border border-[#222734] rounded-xl px-3 py-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-slate-400"
    >
      {/* Left: Tool, Snap, Selection */}
      <div className="flex items-center gap-2.5 min-w-0">
        <span className={razorMode ? 'text-amber-300 font-medium' : 'text-slate-200 font-medium'}>
          {t.statusTool}: {razorMode ? t.editorRazor : 'Select'}
        </span>
        <span aria-hidden="true" className="text-slate-600">|</span>
        <span>
          {t.statusSnap}: <span className={snapEnabled ? 'text-emerald-400' : 'text-slate-500'}>{snapEnabled ? 'On' : 'Off'}</span>
        </span>
        {selectedClip && (
          <>
            <span aria-hidden="true" className="text-slate-600 hidden sm:inline">|</span>
            <span className="hidden sm:inline truncate max-w-[260px] text-slate-300">
              {selectedCount > 1
                ? `${selectedCount} clips selected`
                : `${selectedClip.label} · ${selectedClip.startSec.toFixed(1)}s–${(selectedClip.startSec + selectedClip.durationSec).toFixed(1)}s (${selectedClip.durationSec.toFixed(1)}s)${selectedClip.linkedGroupId ? ' · Linked' : ''}`}
            </span>
          </>
        )}
      </div>

      {/* Right: Sequence Info, Real Engine Flags, Timecode, Zoom */}
      <div className="flex items-center gap-2.5 shrink-0 font-mono-tabular">
        <span className="hidden md:inline text-slate-300">
          {width}×{height} · {fps} fps
        </span>
        <span aria-hidden="true" className="text-slate-600 hidden md:inline">|</span>
        <span className="hidden lg:inline">
          {trackCount}T · {clipCount}C
        </span>
        <span aria-hidden="true" className="text-slate-600 hidden lg:inline">|</span>
        <span className="hidden xl:inline text-[10px]">
          <span className={ffmpegAvailable ? 'text-emerald-400' : 'text-slate-600'}>FFmpeg</span>
          {' · '}
          <span className={webgl2Available ? 'text-emerald-400' : 'text-slate-600'}>WebGL2</span>
          {' · '}
          <span className={webcodecsAvailable ? 'text-emerald-400' : 'text-slate-600'}>WebCodecs</span>
        </span>
        <span aria-hidden="true" className="text-slate-600 hidden xl:inline">|</span>
        <span className="text-emerald-400">
          {formatTimecode(currentTime)} / {formatTimecode(durationSec)}
        </span>
        <span aria-hidden="true" className="text-slate-600">|</span>
        <button
          type="button"
          onClick={onFitTimeline}
          title="Fit Timeline to View (Shift+Z)"
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
        >
          <span>{zoomPct}%</span>
          <Maximize2 className="w-3 h-3" />
        </button>
      </div>
    </footer>
  );
};
