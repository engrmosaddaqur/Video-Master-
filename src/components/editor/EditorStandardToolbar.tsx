import React from 'react';
import {
  Activity,
  AudioLines,
  Camera,
  Copy,
  Flag,
  HelpCircle,
  Magnet,
  MousePointer2,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Redo2,
  Scissors,
  SlidersHorizontal,
  Split,
  Trash2,
  Undo2,
  Unlink,
} from 'lucide-react';
import { StudioLang, TRANSLATIONS } from '../../i18n/translations';
import { EditorWorkspace } from './EditorMenuBar';

interface EditorStandardToolbarProps {
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  canExtractAudio: boolean;
  isSelectedLinked: boolean;
  razorMode: boolean;
  snapEnabled: boolean;
  workspace: EditorWorkspace;
  showLeftPanel: boolean;
  showRightPanel: boolean;
  showMixerPalette: boolean;
  showTimelinePanel: boolean;
  beatLabel: string | null;
  lang?: StudioLang;
  onUndo: () => void;
  onRedo: () => void;
  onSetRazorMode: (active: boolean) => void;
  onSplit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onRippleDelete: () => void;
  onFreezeFrame: () => void;
  onExtractAudio: () => void;
  onUnlinkClip: () => void;
  onToggleSnap: () => void;
  onAddMarker: () => void;
  onBeatSync?: () => void;
  onSetWorkspace: (ws: EditorWorkspace) => void;
  onToggleLeftPanel: () => void;
  onToggleRightPanel: () => void;
  onToggleMixerPalette: () => void;
  onToggleTimelinePanel: () => void;
  onOpenShortcuts: () => void;
  onOpenExport: () => void;
}

export const EditorStandardToolbar: React.FC<EditorStandardToolbarProps> = ({
  canUndo,
  canRedo,
  hasSelection,
  canExtractAudio,
  isSelectedLinked,
  razorMode,
  snapEnabled,
  workspace,
  showLeftPanel,
  showRightPanel,
  showMixerPalette,
  showTimelinePanel,
  beatLabel,
  lang = 'en',
  onUndo,
  onRedo,
  onSetRazorMode,
  onSplit,
  onDuplicate,
  onDelete,
  onRippleDelete,
  onFreezeFrame,
  onExtractAudio,
  onUnlinkClip,
  onToggleSnap,
  onAddMarker,
  onBeatSync,
  onSetWorkspace,
  onToggleLeftPanel,
  onToggleRightPanel,
  onToggleMixerPalette,
  onToggleTimelinePanel,
  onOpenShortcuts,
  onOpenExport,
}) => {
  const t = TRANSLATIONS[lang];

  const iconBtn = (active = false) =>
    `p-1.5 rounded-md transition-colors disabled:opacity-30 shrink-0 ${
      active
        ? 'bg-emerald-500/18 text-emerald-400 border border-emerald-500/35'
        : 'text-slate-300 border border-transparent hover:text-white hover:bg-[#1E2430]'
    }`;

  return (
    <div
      role="toolbar"
      aria-label="Standard Video Editing Toolbar"
      className="bg-[#13161D] border border-[#222734] rounded-xl px-2 py-1.5 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar"
    >
      {/* Left: Tools, History, Clip Actions, Timeline Assists */}
      <div className="flex items-center gap-0.5 shrink-0">
        {/* Pointer / Razor Tool Group */}
        <button
          type="button"
          onClick={() => onSetRazorMode(false)}
          title="Select Tool (V)"
          aria-pressed={!razorMode}
          className={iconBtn(!razorMode)}
        >
          <MousePointer2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onSetRazorMode(true)}
          title="Razor Blade Tool (C) — click any clip to split"
          aria-pressed={razorMode}
          className={`p-1.5 rounded-md transition-colors shrink-0 border ${
            razorMode
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/45'
              : 'text-slate-300 border-transparent hover:text-white hover:bg-[#1E2430]'
          }`}
        >
          <Scissors className="w-3.5 h-3.5" />
        </button>

        <div className="h-4 w-px bg-[#252B3B] mx-1.5 shrink-0" />

        {/* History Group */}
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className={iconBtn()}
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Shift+Z)"
          className={iconBtn()}
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="h-4 w-px bg-[#252B3B] mx-1.5 shrink-0" />

        {/* Edit Operations Group */}
        <button
          type="button"
          onClick={onSplit}
          disabled={!hasSelection}
          title={`${t.editorSplit} (S)`}
          className="px-2 py-1 rounded-md text-[11px] font-medium text-slate-200 hover:bg-[#1E2430] disabled:opacity-30 flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <Split className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden sm:inline">{t.editorSplit}</span>
        </button>
        <button
          type="button"
          onClick={onDuplicate}
          disabled={!hasSelection}
          title={t.editorDuplicate}
          className={iconBtn()}
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={!hasSelection}
          title={`${t.editorDelete} (Del)`}
          className="p-1.5 rounded-md text-rose-400 hover:bg-rose-500/15 disabled:opacity-30 shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRippleDelete}
          disabled={!hasSelection}
          title="Ripple Delete (close gap)"
          className="px-2 py-1 rounded-md text-[11px] font-medium text-rose-300 hover:bg-rose-500/15 disabled:opacity-30 whitespace-nowrap shrink-0 hidden md:inline-flex items-center"
        >
          {t.editorRippleDelete}
        </button>

        <div className="h-4 w-px bg-[#252B3B] mx-1.5 shrink-0" />

        {/* Clip Extras */}
        <button
          type="button"
          onClick={onFreezeFrame}
          title="Insert Freeze Frame at playhead (2s still)"
          className={iconBtn()}
        >
          <Camera className="w-3.5 h-3.5 text-cyan-400" />
        </button>
        <button
          type="button"
          onClick={onExtractAudio}
          disabled={!canExtractAudio}
          title="Extract Audio from Video & Link"
          className={iconBtn()}
        >
          <AudioLines className="w-3.5 h-3.5 text-sky-400" />
        </button>
        {isSelectedLinked && (
          <button
            type="button"
            onClick={onUnlinkClip}
            title="Unlink Audio/Video Group"
            className="p-1.5 rounded-md text-sky-300 hover:bg-sky-500/15 shrink-0"
          >
            <Unlink className="w-3.5 h-3.5" />
          </button>
        )}

        <div className="h-4 w-px bg-[#252B3B] mx-1.5 shrink-0" />

        {/* Assists */}
        <button
          type="button"
          onClick={onToggleSnap}
          title="Magnetic Snap (N)"
          aria-pressed={snapEnabled}
          className={iconBtn(snapEnabled)}
        >
          <Magnet className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onAddMarker}
          title="Add Marker at Playhead (M)"
          className={iconBtn()}
        >
          <Flag className="w-3.5 h-3.5 text-amber-400" />
        </button>
        {onBeatSync && (
          <button
            type="button"
            onClick={onBeatSync}
            title="Align visual cuts to music beats"
            className="px-2 py-1 rounded-md text-[11px] font-medium text-amber-300 hover:bg-amber-500/12 flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Activity className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{beatLabel || t.editorBeatSync}</span>
          </button>
        )}
      </div>

      {/* Center: Workspace Switcher */}
      <div className="hidden lg:flex items-center bg-[#0B0E14] border border-[#222734] rounded-lg p-0.5 gap-0.5 shrink-0">
        {(
          [
            { id: 'editing', label: t.wsEditing },
            { id: 'color', label: t.wsColor },
            { id: 'audio', label: t.wsAudio },
            { id: 'titles', label: t.wsTitles },
          ] as Array<{ id: EditorWorkspace; label: string }>
        ).map((ws) => (
          <button
            key={ws.id}
            type="button"
            onClick={() => onSetWorkspace(ws.id)}
            className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              workspace === ws.id
                ? 'bg-[#1F2736] text-emerald-400'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {ws.label}
          </button>
        ))}
      </div>

      {/* Right: Panel Toggles & Export */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={onToggleLeftPanel}
          title="Toggle Media & Effects Browser"
          aria-pressed={showLeftPanel}
          className={iconBtn(showLeftPanel)}
        >
          <PanelLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleMixerPalette}
          title="Toggle Audio Mixer & Scopes Palette"
          aria-pressed={showMixerPalette}
          className={iconBtn(showMixerPalette)}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleRightPanel}
          title="Toggle Properties Inspector Palette"
          aria-pressed={showRightPanel}
          className={iconBtn(showRightPanel)}
        >
          <PanelRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleTimelinePanel}
          title="Toggle Timeline Sequence Panel"
          aria-pressed={showTimelinePanel}
          className={iconBtn(showTimelinePanel)}
        >
          <PanelBottom className="w-3.5 h-3.5" />
        </button>

        <div className="h-4 w-px bg-[#252B3B] mx-1 shrink-0" />

        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Keyboard Shortcuts (?)"
          className={iconBtn()}
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          className="ml-1 px-3 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold rounded-md whitespace-nowrap shrink-0"
        >
          {t.editorExportBtn}
        </button>
      </div>
    </div>
  );
};
