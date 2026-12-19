import React, { useState } from 'react';
import { Rocket } from 'lucide-react';
import { ProjectData } from '../../types/studio';
import { estimateFileSizeMB } from '../../engine/exporter';

interface ReferenceExportPanelProps {
  project: ProjectData;
  onOpenExport: () => void;
}

const BITRATE_MBPS: Record<'480p' | '720p' | '1080p' | '4K', Record<'medium' | 'high' | 'ultra', number>> = {
  '480p': { medium: 2.5, high: 4, ultra: 6 },
  '720p': { medium: 5, high: 8, ultra: 12 },
  '1080p': { medium: 8, high: 14, ultra: 22 },
  '4K': { medium: 20, high: 35, ultra: 55 },
};

export const ReferenceExportPanel: React.FC<ReferenceExportPanelProps> = ({
  project,
  onOpenExport,
}) => {
  const [format, setFormat] = useState<'MP4' | 'WebM'>('MP4');
  const [resolution, setResolution] = useState<'480p' | '720p' | '1080p' | '4K'>('1080p');
  const [fps, setFps] = useState<number>(project.fps || 30);
  const [quality, setQuality] = useState<'medium' | 'high' | 'ultra'>('high');

  const videoMbps = BITRATE_MBPS[resolution][quality];
  const audioKbps = quality === 'ultra' ? 256 : quality === 'high' ? 192 : 128;
  const estMB = estimateFileSizeMB(project.durationSec, videoMbps, audioKbps);
  const barPct = Math.max(12, Math.min(95, Math.round((estMB / 250) * 100)));

  return (
    <div className="w-full lg:w-[228px] xl:w-[244px] shrink-0 bg-[#0A1326] border border-[#1E3158] rounded-xl p-3 flex flex-col justify-between gap-2.5">
      <button
        type="button"
        onClick={onOpenExport}
        className="w-full h-10 rounded-lg bg-gradient-to-r from-[#0E6CFF] to-[#2390FF] hover:brightness-110 shadow-lg shadow-blue-600/30 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all"
      >
        <Rocket className="w-4 h-4" />
        <span>Export Video</span>
      </button>

      <div className="flex flex-col gap-1.5 text-[11px]">
        <div className="text-[11px] font-bold text-white mb-0.5">Export Settings</div>

        <label className="flex items-center justify-between gap-2">
          <span className="text-slate-300">Format:</span>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as 'MP4' | 'WebM')}
            className="w-28 h-6 px-1.5 rounded bg-[#070E1E] border border-[#22355C] text-slate-100 text-[10px] focus:outline-none focus:border-[#2CA0FF]"
          >
            <option value="MP4">MP4</option>
            <option value="WebM">WebM</option>
          </select>
        </label>

        <label className="flex items-center justify-between gap-2">
          <span className="text-slate-300">Resolution:</span>
          <select
            value={resolution}
            onChange={(e) => setResolution(e.target.value as '480p' | '720p' | '1080p' | '4K')}
            className="w-28 h-6 px-1.5 rounded bg-[#070E1E] border border-[#22355C] text-slate-100 text-[10px] focus:outline-none focus:border-[#2CA0FF]"
          >
            <option value="480p">480p</option>
            <option value="720p">720p HD</option>
            <option value="1080p">1080p (Full HD)</option>
            <option value="4K">4K (Ultra HD)</option>
          </select>
        </label>

        <label className="flex items-center justify-between gap-2">
          <span className="text-slate-300">Frame Rate:</span>
          <select
            value={fps}
            onChange={(e) => setFps(Number(e.target.value))}
            className="w-28 h-6 px-1.5 rounded bg-[#070E1E] border border-[#22355C] text-slate-100 text-[10px] focus:outline-none focus:border-[#2CA0FF]"
          >
            <option value={24}>24 FPS</option>
            <option value={30}>30 FPS</option>
            <option value={60}>60 FPS</option>
          </select>
        </label>

        <label className="flex items-center justify-between gap-2">
          <span className="text-slate-300">Quality:</span>
          <select
            value={quality}
            onChange={(e) => setQuality(e.target.value as 'medium' | 'high' | 'ultra')}
            className="w-28 h-6 px-1.5 rounded bg-[#070E1E] border border-[#22355C] text-slate-100 text-[10px] focus:outline-none focus:border-[#2CA0FF]"
          >
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="ultra">Ultra</option>
          </select>
        </label>
      </div>

      <div className="pt-1.5 border-t border-[#18294A]">
        <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1 font-mono-tabular">
          <span>Est. Output</span>
          <span className="text-slate-200">~{estMB.toFixed(1)} MB · {project.durationSec.toFixed(0)}s</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#132242] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#0E6CFF] to-[#22C55E] rounded-full transition-all"
            style={{ width: `${barPct}%` }}
          />
        </div>
      </div>
    </div>
  );
};
