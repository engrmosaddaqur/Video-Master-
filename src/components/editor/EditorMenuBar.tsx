import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { AspectRatio } from '../../types/studio';
import { StudioLang, TRANSLATIONS } from '../../i18n/translations';

export type EditorWorkspace = 'editing' | 'color' | 'audio' | 'titles';

export interface EditorMenuActions {
  onNewProject?: () => void;
  onImportMedia: () => void;
  onSaveProjectJSON: () => void;
  onExportChapters: () => void;
  onExportVideo: () => void;

  onUndo: () => void;
  onRedo: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onRippleDelete: () => void;
  onSelectAll: () => void;

  onAddTrack: (type: 'video' | 'audio' | 'text') => void;
  onBeatSync?: () => void;
  onFitTimeline: () => void;
  onChangeAspect: (aspect: AspectRatio) => void;

  onSplitAtPlayhead: () => void;
  onFreezeFrame: () => void;
  onExtractAudio: () => void;
  onToggleClipMute: () => void;
  onUnlinkClip: () => void;
  onAutoFocus: () => void;
  onResetGrading: () => void;

  onAddMarker: () => void;
  onJumpPrevMarker: () => void;
  onJumpNextMarker: () => void;
  onClearMarkers: () => void;

  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleSnap: () => void;
  onSetRazorMode: (active: boolean) => void;

  onSetWorkspace: (ws: EditorWorkspace) => void;
  onToggleLeftPanel: () => void;
  onToggleRightPanel: () => void;
  onToggleMixerPalette: () => void;
  onToggleTimelinePanel: () => void;

  onOpenShortcuts: () => void;
  onOpenAbout: () => void;
}

interface EditorMenuBarProps {
  projectName: string;
  aspectRatio: AspectRatio;
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  hasClipboard: boolean;
  canExtractAudio: boolean;
  isSelectedLinked: boolean;
  isSelectedMuted: boolean;
  markerCount: number;
  clipCount: number;
  snapEnabled: boolean;
  razorMode: boolean;
  showLeftPanel: boolean;
  showRightPanel: boolean;
  showMixerPalette: boolean;
  showTimelinePanel: boolean;
  workspace: EditorWorkspace;
  toastNote?: string | null;
  lang?: StudioLang;
  actions: EditorMenuActions;
}

interface MenuItemDef {
  type?: 'item' | 'divider' | 'label' | 'submenu';
  label?: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  danger?: boolean;
  onClick?: () => void;
  children?: MenuItemDef[];
}

export const EditorMenuBar: React.FC<EditorMenuBarProps> = ({
  projectName,
  aspectRatio,
  canUndo,
  canRedo,
  hasSelection,
  hasClipboard,
  canExtractAudio,
  isSelectedLinked,
  isSelectedMuted,
  markerCount,
  clipCount,
  snapEnabled,
  razorMode,
  showLeftPanel,
  showRightPanel,
  showMixerPalette,
  showTimelinePanel,
  workspace,
  toastNote,
  lang = 'en',
  actions,
}) => {
  const t = TRANSLATIONS[lang];
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [openSubmenu, setOpenSubmenu] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setOpenSubmenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setOpenSubmenu(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const menus: Array<{ id: string; label: string; items: MenuItemDef[] }> = [
    {
      id: 'file',
      label: t.menuFile,
      items: [
        { label: 'New Project', onClick: actions.onNewProject, disabled: !actions.onNewProject },
        { label: 'Import Media…', shortcut: 'Ctrl+I', onClick: actions.onImportMedia },
        { type: 'divider' },
        { label: 'Save Project (.vmproj.json)', onClick: actions.onSaveProjectJSON },
        {
          label: 'Export YouTube Chapters (.txt)',
          disabled: markerCount === 0,
          onClick: actions.onExportChapters,
        },
        { type: 'divider' },
        { label: 'Export Video…', shortcut: 'Ctrl+E', onClick: actions.onExportVideo },
      ],
    },
    {
      id: 'edit',
      label: t.menuEdit,
      items: [
        { label: 'Undo', shortcut: 'Ctrl+Z', disabled: !canUndo, onClick: actions.onUndo },
        { label: 'Redo', shortcut: 'Ctrl+Shift+Z', disabled: !canRedo, onClick: actions.onRedo },
        { type: 'divider' },
        { label: 'Copy Clip', shortcut: 'Ctrl+C', disabled: !hasSelection, onClick: actions.onCopy },
        { label: 'Paste Clip at Playhead', shortcut: 'Ctrl+V', disabled: !hasClipboard, onClick: actions.onPaste },
        { label: 'Duplicate Clip', disabled: !hasSelection, onClick: actions.onDuplicate },
        { type: 'divider' },
        { label: 'Delete Clip', shortcut: 'Del', disabled: !hasSelection, danger: true, onClick: actions.onDelete },
        { label: 'Ripple Delete', disabled: !hasSelection, danger: true, onClick: actions.onRippleDelete },
        { type: 'divider' },
        { label: 'Select All Clips', shortcut: 'Ctrl+A', disabled: clipCount === 0, onClick: actions.onSelectAll },
      ],
    },
    {
      id: 'sequence',
      label: t.menuSequence,
      items: [
        { label: 'Add Video Track (+V)', onClick: () => actions.onAddTrack('video') },
        { label: 'Add Audio Track (+A)', onClick: () => actions.onAddTrack('audio') },
        { label: 'Add Text Track (+T)', onClick: () => actions.onAddTrack('text') },
        { type: 'divider' },
        {
          type: 'submenu',
          label: 'Aspect Ratio',
          children: (['16:9', '9:16', '1:1', '4:5'] as AspectRatio[]).map((ar) => ({
            label: ar === '16:9' ? '16:9 Landscape' : ar === '9:16' ? '9:16 Vertical' : ar === '1:1' ? '1:1 Square' : '4:5 Portrait',
            checked: aspectRatio === ar,
            onClick: () => actions.onChangeAspect(ar),
          })),
        },
        { label: 'Beat-Sync Cuts to Music', disabled: !actions.onBeatSync, onClick: actions.onBeatSync },
        { type: 'divider' },
        { label: 'Fit Timeline to View', shortcut: 'Shift+Z', onClick: actions.onFitTimeline },
      ],
    },
    {
      id: 'clip',
      label: t.menuClip,
      items: [
        { label: 'Split at Playhead', shortcut: 'S', disabled: !hasSelection, onClick: actions.onSplitAtPlayhead },
        { label: 'Insert Freeze Frame (2s)', onClick: actions.onFreezeFrame },
        { label: 'Extract Audio & Link', disabled: !canExtractAudio, onClick: actions.onExtractAudio },
        { type: 'divider' },
        {
          label: isSelectedMuted ? 'Unmute Clip' : 'Mute Clip',
          disabled: !hasSelection,
          onClick: actions.onToggleClipMute,
        },
        {
          label: 'Unlink Clip Group',
          disabled: !isSelectedLinked,
          onClick: actions.onUnlinkClip,
        },
        { type: 'divider' },
        { label: 'Auto Subject Focus', disabled: !hasSelection, onClick: actions.onAutoFocus },
        { label: 'Reset Color Grading', disabled: !hasSelection, onClick: actions.onResetGrading },
      ],
    },
    {
      id: 'markers',
      label: t.menuMarkers,
      items: [
        { label: 'Add Marker at Playhead', shortcut: 'M', onClick: actions.onAddMarker },
        { type: 'divider' },
        { label: 'Jump to Previous Marker', disabled: markerCount === 0, onClick: actions.onJumpPrevMarker },
        { label: 'Jump to Next Marker', disabled: markerCount === 0, onClick: actions.onJumpNextMarker },
        { type: 'divider' },
        { label: 'Export YouTube Chapters (.txt)', disabled: markerCount === 0, onClick: actions.onExportChapters },
        { label: 'Clear All Markers', disabled: markerCount === 0, danger: true, onClick: actions.onClearMarkers },
      ],
    },
    {
      id: 'view',
      label: t.menuView,
      items: [
        { label: 'Select Tool', shortcut: 'V', checked: !razorMode, onClick: () => actions.onSetRazorMode(false) },
        { label: 'Razor Blade Tool', shortcut: 'C', checked: razorMode, onClick: () => actions.onSetRazorMode(true) },
        { type: 'divider' },
        { label: 'Magnetic Snap', shortcut: 'N', checked: snapEnabled, onClick: actions.onToggleSnap },
        { type: 'divider' },
        { label: 'Zoom In Timeline', shortcut: '+', onClick: actions.onZoomIn },
        { label: 'Zoom Out Timeline', shortcut: '−', onClick: actions.onZoomOut },
        { label: 'Fit Timeline to View', shortcut: 'Shift+Z', onClick: actions.onFitTimeline },
      ],
    },
    {
      id: 'window',
      label: t.menuWindow,
      items: [
        { type: 'label', label: 'Workspaces' },
        { label: t.wsEditing, checked: workspace === 'editing', onClick: () => actions.onSetWorkspace('editing') },
        { label: t.wsColor, checked: workspace === 'color', onClick: () => actions.onSetWorkspace('color') },
        { label: t.wsAudio, checked: workspace === 'audio', onClick: () => actions.onSetWorkspace('audio') },
        { label: t.wsTitles, checked: workspace === 'titles', onClick: () => actions.onSetWorkspace('titles') },
        { type: 'divider' },
        { type: 'label', label: 'Panels & Palettes' },
        { label: 'Media & Effects Browser', checked: showLeftPanel, onClick: actions.onToggleLeftPanel },
        { label: 'Properties Inspector', checked: showRightPanel, onClick: actions.onToggleRightPanel },
        { label: 'Audio Mixer & Scopes', checked: showMixerPalette, onClick: actions.onToggleMixerPalette },
        { label: 'Timeline Sequence', checked: showTimelinePanel, onClick: actions.onToggleTimelinePanel },
      ],
    },
    {
      id: 'help',
      label: t.menuHelp,
      items: [
        { label: 'Keyboard Shortcuts', shortcut: '?', onClick: actions.onOpenShortcuts },
        { type: 'divider' },
        { label: 'About VIDEO MASTER', onClick: actions.onOpenAbout },
      ],
    },
  ];

  const handleSelectItem = (item: MenuItemDef) => {
    if (item.disabled || !item.onClick) return;
    item.onClick();
    setOpenMenu(null);
    setOpenSubmenu(null);
  };

  return (
    <div
      ref={barRef}
      role="menubar"
      aria-label="Video Editor Menu Bar"
      className="bg-[#0B0E14] border border-[#222734] border-b-0 rounded-t-xl px-2 h-8 flex items-center justify-between gap-2 select-none relative z-40"
    >
      <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
        {menus.map((menu) => {
          const isOpen = openMenu === menu.id;
          return (
            <div key={menu.id} className="relative">
              <button
                type="button"
                role="menuitem"
                aria-haspopup="true"
                aria-expanded={isOpen}
                onClick={() => {
                  setOpenMenu((prev) => (prev === menu.id ? null : menu.id));
                  setOpenSubmenu(null);
                }}
                onMouseEnter={() => {
                  if (openMenu && openMenu !== menu.id) {
                    setOpenMenu(menu.id);
                    setOpenSubmenu(null);
                  }
                }}
                className={`px-2.5 h-6 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isOpen
                    ? 'bg-[#1D2432] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-[#161B26]'
                }`}
              >
                {menu.label}
              </button>

              {isOpen && (
                <div
                  role="menu"
                  className="absolute left-0 top-[calc(100%+2px)] min-w-[235px] bg-[#131720] border border-[#283044] rounded-lg shadow-2xl py-1 z-50"
                >
                  {menu.items.map((item, idx) => {
                    if (item.type === 'divider') {
                      return <div key={`div_${idx}`} className="my-1 h-px bg-[#232A3B]" />;
                    }
                    if (item.type === 'label') {
                      return (
                        <div
                          key={`lbl_${idx}`}
                          className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500"
                        >
                          {item.label}
                        </div>
                      );
                    }
                    if (item.type === 'submenu' && item.children) {
                      const subOpen = openSubmenu === item.label;
                      return (
                        <div
                          key={`sub_${item.label}`}
                          className="relative"
                          onMouseEnter={() => setOpenSubmenu(item.label || null)}
                          onMouseLeave={() => setOpenSubmenu(null)}
                        >
                          <button
                            type="button"
                            className="w-full px-3 py-1.5 text-[11px] text-slate-200 hover:bg-emerald-500/15 hover:text-white flex items-center justify-between gap-4"
                          >
                            <span className="pl-4">{item.label}</span>
                            <ChevronRight className="w-3 h-3 text-slate-400" />
                          </button>
                          {subOpen && (
                            <div className="absolute left-full top-0 ml-0.5 min-w-[160px] bg-[#131720] border border-[#283044] rounded-lg shadow-2xl py-1 z-50">
                              {item.children.map((child) => (
                                <button
                                  key={child.label}
                                  type="button"
                                  onClick={() => handleSelectItem(child)}
                                  className="w-full px-3 py-1.5 text-[11px] text-slate-200 hover:bg-emerald-500/15 hover:text-white flex items-center gap-2 text-left"
                                >
                                  <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
                                    {child.checked && <Check className="w-3 h-3 text-emerald-400" />}
                                  </span>
                                  <span>{child.label}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <button
                        key={item.label}
                        type="button"
                        role="menuitem"
                        disabled={item.disabled}
                        onClick={() => handleSelectItem(item)}
                        className={`w-full px-3 py-1.5 text-[11px] flex items-center justify-between gap-5 text-left transition-colors ${
                          item.disabled
                            ? 'text-slate-600 cursor-not-allowed'
                            : item.danger
                              ? 'text-rose-400 hover:bg-rose-500/15'
                              : 'text-slate-200 hover:bg-emerald-500/15 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
                            {item.checked && <Check className="w-3 h-3 text-emerald-400" />}
                          </span>
                          <span>{item.label}</span>
                        </span>
                        {item.shortcut && (
                          <span className="font-mono-tabular text-[10px] text-slate-500">
                            {item.shortcut}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2.5 shrink-0 pr-1">
        {toastNote && (
          <span className="hidden lg:inline px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-medium text-emerald-300">
            {toastNote}
          </span>
        )}
        <span className="hidden sm:inline text-[11px] text-slate-500 truncate max-w-[180px]">
          {projectName} · <span className="font-mono-tabular text-slate-400">{aspectRatio}</span>
        </span>
      </div>
    </div>
  );
};
