import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { AspectRatio, ProjectData } from '../../types/studio';
import { StudioLang, TRANSLATIONS } from '../../i18n/translations';
import { EditorWorkspace } from '../editor/EditorMenuBar';

export type StudioViewId =
  | 'home'
  | 'auto'
  | 'templates'
  | 'editor'
  | 'ai'
  | 'audio'
  | 'media'
  | 'projects'
  | 'settings';

export type StudioSidebarTab =
  | 'media'
  | 'templates'
  | 'effects'
  | 'transitions'
  | 'text'
  | 'audio'
  | 'stickers'
  | 'overlays'
  | 'backgrounds';

export interface EditorLiveState {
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
}

export interface EditorLiveCommands {
  importMedia: () => void;
  exportChapters: () => void;
  copy: () => void;
  cut: () => void;
  paste: () => void;
  duplicate: () => void;
  deleteClip: () => void;
  rippleDelete: () => void;
  selectAll: () => void;
  deselectAll: () => void;
  addTrack: (type: 'video' | 'audio' | 'text') => void;
  beatSync?: () => void;
  fitTimeline: () => void;
  splitAtPlayhead: () => void;
  freezeFrame: () => void;
  extractAudio: () => void;
  toggleClipMute: () => void;
  unlinkClip: () => void;
  autoFocus: () => void;
  resetGrading: () => void;
  addMarker: () => void;
  jumpPrevMarker: () => void;
  jumpNextMarker: () => void;
  clearMarkers: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  toggleSnap: () => void;
  setRazorMode: (active: boolean) => void;
  setWorkspace: (ws: EditorWorkspace) => void;
  setSidebarTab: (tab: StudioSidebarTab) => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
  toggleMixerPalette: () => void;
  toggleTimelinePanel: () => void;
}

interface StudioMenuBarProps {
  activeView: StudioViewId;
  recentProjects: ProjectData[];
  currentProjectId: string;
  aspectRatio: AspectRatio;
  fps: number;
  canUndo: boolean;
  canRedo: boolean;
  showNavBar: boolean;
  editorState: EditorLiveState;
  editorCommands: EditorLiveCommands | null;
  lang: StudioLang;
  onNavigate: (view: StudioViewId) => void;
  onOpenSidebarTab: (tab: StudioSidebarTab) => void;
  onNewProject: () => void;
  onOpenProject: (proj: ProjectData) => void;
  onOpenProjectFile: () => void;
  onDuplicateProject: () => void;
  onRenameProject: () => void;
  onSaveProject: () => void;
  onSaveProjectAs: () => void;
  onImportMediaGlobal: () => void;
  onExportVideo: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onChangeAspect: (aspect: AspectRatio) => void;
  onChangeFps: (fps: ProjectData['fps']) => void;
  onToggleNavBar: () => void;
  onToggleFullscreen: () => void;
  onOpenShortcuts: () => void;
  onOpenAbout: () => void;
  onToast: (msg: string) => void;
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

export const StudioMenuBar: React.FC<StudioMenuBarProps> = ({
  activeView,
  recentProjects,
  currentProjectId,
  aspectRatio,
  fps,
  canUndo,
  canRedo,
  showNavBar,
  editorState,
  editorCommands,
  lang,
  onNavigate,
  onOpenSidebarTab,
  onNewProject,
  onOpenProject,
  onOpenProjectFile,
  onDuplicateProject,
  onRenameProject,
  onSaveProject,
  onSaveProjectAs,
  onImportMediaGlobal,
  onExportVideo,
  onUndo,
  onRedo,
  onChangeAspect,
  onChangeFps,
  onToggleNavBar,
  onToggleFullscreen,
  onOpenShortcuts,
  onOpenAbout,
  onToast,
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

  const inWorkbench = (activeView === 'home' || activeView === 'editor') && Boolean(editorCommands);

  const runCmd = (fn: (cmd: EditorLiveCommands) => void, hint?: string) => {
    if (editorCommands) {
      fn(editorCommands);
      return;
    }
    onNavigate('editor');
    if (hint) onToast(hint);
  };

  const menus: Array<{ id: string; label: string; items: MenuItemDef[] }> = [
    {
      id: 'file',
      label: t.menuFile,
      items: [
        { label: 'New Project', shortcut: 'Ctrl+Alt+N', onClick: onNewProject },
        {
          type: 'submenu',
          label: 'Open Project',
          children: [
            { label: 'Open File (.vmproj.json)…', onClick: onOpenProjectFile },
            ...(recentProjects.length > 0 ? [{ type: 'divider' as const }] : []),
            ...recentProjects.slice(0, 6).map((p) => ({
              label: p.name,
              checked: p.id === currentProjectId,
              onClick: () => onOpenProject(p),
            })),
            { type: 'divider' },
            { label: 'Manage All Projects…', onClick: () => onNavigate('projects') },
          ],
        },
        { label: 'Duplicate Project', onClick: onDuplicateProject },
        { label: 'Rename Project…', shortcut: 'F2', onClick: onRenameProject },
        { type: 'divider' },
        { label: 'Save Project', shortcut: 'Ctrl+S', onClick: onSaveProject },
        { label: 'Save As (.vmproj.json)…', shortcut: 'Ctrl+Shift+S', onClick: onSaveProjectAs },
        { type: 'divider' },
        {
          label: 'Import Media…',
          shortcut: 'Ctrl+I',
          onClick: () => (editorCommands ? editorCommands.importMedia() : onImportMediaGlobal()),
        },
        { label: 'Export Video…', shortcut: 'Ctrl+E', onClick: onExportVideo },
        { type: 'divider' },
        { label: 'Settings & Preferences…', onClick: () => onNavigate('settings') },
      ],
    },
    {
      id: 'edit',
      label: t.menuEdit,
      items: [
        { label: 'Undo', shortcut: 'Ctrl+Z', disabled: !canUndo, onClick: onUndo },
        { label: 'Redo', shortcut: 'Ctrl+Shift+Z', disabled: !canRedo, onClick: onRedo },
        { type: 'divider' },
        {
          label: 'Cut Clip',
          shortcut: 'Ctrl+X',
          disabled: !inWorkbench || !editorState.hasSelection,
          onClick: () => editorCommands?.cut(),
        },
        {
          label: 'Copy Clip',
          shortcut: 'Ctrl+C',
          disabled: !inWorkbench || !editorState.hasSelection,
          onClick: () => editorCommands?.copy(),
        },
        {
          label: 'Paste at Playhead',
          shortcut: 'Ctrl+V',
          disabled: !inWorkbench || !editorState.hasClipboard,
          onClick: () => editorCommands?.paste(),
        },
        {
          label: 'Duplicate Clip',
          shortcut: 'Ctrl+D',
          disabled: !inWorkbench || !editorState.hasSelection,
          onClick: () => editorCommands?.duplicate(),
        },
        { type: 'divider' },
        {
          label: 'Split at Playhead',
          shortcut: 'S',
          disabled: !inWorkbench || !editorState.hasSelection,
          onClick: () => editorCommands?.splitAtPlayhead(),
        },
        {
          label: 'Delete Clip',
          shortcut: 'Del',
          disabled: !inWorkbench || !editorState.hasSelection,
          danger: true,
          onClick: () => editorCommands?.deleteClip(),
        },
        {
          label: 'Ripple Delete',
          disabled: !inWorkbench || !editorState.hasSelection,
          danger: true,
          onClick: () => editorCommands?.rippleDelete(),
        },
        { type: 'divider' },
        {
          label: 'Select All Clips',
          shortcut: 'Ctrl+A',
          disabled: !inWorkbench || editorState.clipCount === 0,
          onClick: () => editorCommands?.selectAll(),
        },
        {
          label: 'Deselect All',
          disabled: !inWorkbench || !editorState.hasSelection,
          onClick: () => editorCommands?.deselectAll(),
        },
      ],
    },
    {
      id: 'project',
      label: 'Project',
      items: [
        { label: 'All Projects & Cloud Sync', onClick: () => onNavigate('projects') },
        { type: 'divider' },
        {
          type: 'submenu',
          label: 'Aspect Ratio',
          children: (['16:9', '9:16', '1:1', '4:5'] as AspectRatio[]).map((ar) => ({
            label:
              ar === '16:9'
                ? '16:9 Landscape'
                : ar === '9:16'
                  ? '9:16 Vertical'
                  : ar === '1:1'
                    ? '1:1 Square'
                    : '4:5 Portrait',
            checked: aspectRatio === ar,
            onClick: () => onChangeAspect(ar),
          })),
        },
        {
          type: 'submenu',
          label: 'Frame Rate',
          children: ([24, 25, 30, 50, 60] as ProjectData['fps'][]).map((rate) => ({
            label: `${rate} FPS`,
            checked: fps === rate,
            onClick: () => onChangeFps(rate),
          })),
        },
        { type: 'divider' },
        { label: 'Add Video Track (+V)', onClick: () => runCmd((c) => c.addTrack('video')) },
        { label: 'Add Audio Track (+A)', onClick: () => runCmd((c) => c.addTrack('audio')) },
        { label: 'Add Text Track (+T)', onClick: () => runCmd((c) => c.addTrack('text')) },
        { type: 'divider' },
        { label: 'Add Marker at Playhead', shortcut: 'M', disabled: !inWorkbench, onClick: () => editorCommands?.addMarker() },
        { label: 'Clear All Markers', disabled: !inWorkbench || editorState.markerCount === 0, danger: true, onClick: () => editorCommands?.clearMarkers() },
      ],
    },
    {
      id: 'media',
      label: 'Media',
      items: [
        { label: 'Open Media Library', onClick: () => onOpenSidebarTab('media') },
        { label: 'Full Media Manager…', onClick: () => onNavigate('media') },
        { type: 'divider' },
        {
          label: 'Import Photos, Video or Audio…',
          shortcut: 'Ctrl+I',
          onClick: () => (editorCommands ? editorCommands.importMedia() : onImportMediaGlobal()),
        },
        { label: 'Insert Freeze Frame (2s)', disabled: !inWorkbench, onClick: () => editorCommands?.freezeFrame() },
        { label: 'Browse Backgrounds', onClick: () => onOpenSidebarTab('backgrounds') },
        { label: 'Browse Stickers', onClick: () => onOpenSidebarTab('stickers') },
        { label: 'Browse Overlays', onClick: () => onOpenSidebarTab('overlays') },
      ],
    },
    {
      id: 'effects',
      label: 'Effects',
      items: [
        { label: 'Browse Visual Effects & LUTs', onClick: () => onOpenSidebarTab('effects') },
        { label: 'Browse Overlays & Particles', onClick: () => onOpenSidebarTab('overlays') },
        { type: 'divider' },
        { label: 'Auto Subject Focus', disabled: !inWorkbench || !editorState.hasSelection, onClick: () => editorCommands?.autoFocus() },
        { label: 'Reset Color Grading', disabled: !inWorkbench || !editorState.hasSelection, onClick: () => editorCommands?.resetGrading() },
      ],
    },
    {
      id: 'transitions',
      label: 'Transitions',
      items: [
        { label: 'Open Transitions Library (16 GPU)', onClick: () => onOpenSidebarTab('transitions') },
        { label: 'Open Templates Library (120+)', onClick: () => onOpenSidebarTab('templates') },
      ],
    },
    {
      id: 'audio',
      label: 'Audio',
      items: [
        { label: 'Browse Music & SFX', onClick: () => onOpenSidebarTab('audio') },
        { label: 'Open Full Audio Studio…', onClick: () => onNavigate('audio') },
        { type: 'divider' },
        { label: 'Extract Audio from Video', disabled: !inWorkbench || !editorState.canExtractAudio, onClick: () => editorCommands?.extractAudio() },
        { label: editorState.isSelectedMuted ? 'Unmute Selected Clip' : 'Mute Selected Clip', disabled: !inWorkbench || !editorState.hasSelection, onClick: () => editorCommands?.toggleClipMute() },
        { label: 'Unlink Audio/Video Group', disabled: !inWorkbench || !editorState.isSelectedLinked, onClick: () => editorCommands?.unlinkClip() },
        { type: 'divider' },
        { label: 'Beat-Sync Cuts to Music', disabled: !inWorkbench || !editorCommands?.beatSync, onClick: () => editorCommands?.beatSync?.() },
        { label: 'Toggle Audio Mixer Palette', disabled: !inWorkbench, checked: inWorkbench && editorState.showMixerPalette, onClick: () => editorCommands?.toggleMixerPalette() },
      ],
    },
    {
      id: 'text',
      label: 'Text',
      items: [
        { label: 'Open Text & Titles Panel', onClick: () => onOpenSidebarTab('text') },
        { label: 'Add Text Track (+T)', onClick: () => runCmd((c) => c.addTrack('text')) },
        { label: 'Browse Stickers & Emojis', onClick: () => onOpenSidebarTab('stickers') },
      ],
    },
    {
      id: 'view',
      label: t.menuView,
      items: [
        { label: 'Select Tool', shortcut: 'V', checked: inWorkbench && !editorState.razorMode, disabled: !inWorkbench, onClick: () => editorCommands?.setRazorMode(false) },
        { label: 'Razor Blade Tool', shortcut: 'C', checked: inWorkbench && editorState.razorMode, disabled: !inWorkbench, onClick: () => editorCommands?.setRazorMode(true) },
        { label: 'Magnetic Snap', shortcut: 'N', checked: inWorkbench && editorState.snapEnabled, disabled: !inWorkbench, onClick: () => editorCommands?.toggleSnap() },
        { type: 'divider' },
        { label: 'Zoom In Timeline', shortcut: '+', disabled: !inWorkbench, onClick: () => editorCommands?.zoomIn() },
        { label: 'Zoom Out Timeline', shortcut: '−', disabled: !inWorkbench, onClick: () => editorCommands?.zoomOut() },
        { label: 'Fit Timeline to View', shortcut: 'Shift+Z', disabled: !inWorkbench, onClick: () => editorCommands?.fitTimeline() },
        { type: 'divider' },
        { label: 'Show Browser Panel', checked: inWorkbench && editorState.showLeftPanel, disabled: !inWorkbench, onClick: () => editorCommands?.toggleLeftPanel() },
        { label: 'Show Properties Panel', checked: inWorkbench && editorState.showRightPanel, disabled: !inWorkbench, onClick: () => editorCommands?.toggleRightPanel() },
        { label: 'Show Audio Mixer & Scopes', checked: inWorkbench && editorState.showMixerPalette, disabled: !inWorkbench, onClick: () => editorCommands?.toggleMixerPalette() },
        { label: 'Show Timeline Sequence', checked: inWorkbench && editorState.showTimelinePanel, disabled: !inWorkbench, onClick: () => editorCommands?.toggleTimelinePanel() },
        { label: 'Show Navigation Ribbon', checked: showNavBar, onClick: onToggleNavBar },
        { type: 'divider' },
        { label: 'Toggle Fullscreen', shortcut: 'F11', onClick: onToggleFullscreen },
      ],
    },
    {
      id: 'export',
      label: t.exportBtn,
      items: [
        { label: 'Export Video (MP4 / WebM)…', shortcut: 'Ctrl+E', onClick: onExportVideo },
        { label: 'Save Project (.vmproj.json)…', shortcut: 'Ctrl+Shift+S', onClick: onSaveProjectAs },
        { label: 'Export YouTube Chapters (.txt)', disabled: !inWorkbench || editorState.markerCount === 0, onClick: () => editorCommands?.exportChapters() },
      ],
    },
    {
      id: 'help',
      label: t.menuHelp,
      items: [
        { label: 'Keyboard Shortcuts', shortcut: '?', onClick: onOpenShortcuts },
        { label: 'AI Assistant', onClick: () => onNavigate('ai') },
        { label: 'Settings & Packaging', onClick: () => onNavigate('settings') },
        { type: 'divider' },
        { label: 'About VIDEO MASTER', onClick: onOpenAbout },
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
      aria-label="Global Studio Menu Bar"
      className="h-7 bg-[#091224] border-b border-[#182542] px-2 flex items-center justify-between gap-2 select-none relative z-50 overflow-visible"
    >
      <div className="flex items-center gap-0.5 flex-wrap overflow-visible">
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
                    ? 'bg-[#17284D] text-white'
                    : 'text-slate-200/90 hover:text-white hover:bg-[#13213F]'
                }`}
              >
                {menu.label}
              </button>

              {isOpen && (
                <div
                  role="menu"
                  className="absolute left-0 top-[calc(100%+2px)] min-w-[240px] bg-[#0F1930] border border-[#243963] rounded-lg shadow-2xl py-1 z-[75]"
                >
                  {menu.items.map((item, idx) => {
                    if (item.type === 'divider') {
                      return <div key={`div_${idx}`} className="my-1 h-px bg-[#1E2E52]" />;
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
                            className="w-full px-3 py-1.5 text-[11px] text-slate-200 hover:bg-[#0E6CFF]/20 hover:text-white flex items-center justify-between gap-4"
                          >
                            <span className="flex items-center gap-2">
                              <span className="w-3.5 h-3.5 shrink-0" />
                              <span>{item.label}</span>
                            </span>
                            <ChevronRight className="w-3 h-3 text-slate-400" />
                          </button>
                          {subOpen && (
                            <div className="absolute left-full top-0 ml-0.5 min-w-[200px] bg-[#0F1930] border border-[#243963] rounded-lg shadow-2xl py-1 z-[85]">
                              {item.children.map((child, ci) =>
                                child.type === 'divider' ? (
                                  <div key={`sdiv_${ci}`} className="my-1 h-px bg-[#1E2E52]" />
                                ) : (
                                  <button
                                    key={`${child.label}_${ci}`}
                                    type="button"
                                    disabled={child.disabled}
                                    onClick={() => handleSelectItem(child)}
                                    className={`w-full px-3 py-1.5 text-[11px] flex items-center justify-between gap-4 text-left ${
                                      child.disabled
                                        ? 'text-slate-600 cursor-not-allowed'
                                        : 'text-slate-200 hover:bg-[#0E6CFF]/20 hover:text-white'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
                                        {child.checked && <Check className="w-3 h-3 text-[#2CA0FF]" />}
                                      </span>
                                      <span className="truncate">{child.label}</span>
                                    </span>
                                    {child.shortcut && (
                                      <span className="font-mono-tabular text-[10px] text-slate-500 shrink-0">
                                        {child.shortcut}
                                      </span>
                                    )}
                                  </button>
                                )
                              )}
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
                              : 'text-slate-200 hover:bg-[#0E6CFF]/20 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
                            {item.checked && <Check className="w-3 h-3 text-[#2CA0FF]" />}
                          </span>
                          <span>{item.label}</span>
                        </span>
                        {item.shortcut && (
                          <span className="font-mono-tabular text-[10px] text-slate-500 shrink-0">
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
    </div>
  );
};
