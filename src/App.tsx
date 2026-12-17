import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Film,
  FolderKanban,
  Home,
  Image as ImageIcon,
  Layers,
  Music,
  Settings,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  AIPlanResult,
  AutoStudioConfig,
  ColorPresetName,
  ExportHistoryItem,
  MediaItem,
  ProjectData,
  StudioView,
  TransitionType,
  VideoTemplate,
} from './types/studio';
import { TEMPLATE_LIBRARY } from './data/templates';
import {
  buildAutoTimelineFromTemplate,
  createDefaultAutoConfig,
  createDefaultEffects,
} from './engine/compositor';
import {
  deleteMediaFromDB,
  deleteProjectFromDB,
  getBuiltInStarterMedia,
  importMediaFiles,
  listExportHistoryFromDB,
  listMediaFromDB,
  listProjectsFromDB,
  saveExportHistoryToDB,
  saveMediaToDB,
  saveProjectToDB,
} from './services/storage';
import { HomeDashboardView, MediaLibraryView, ProjectsManagerView, SettingsAndBlueprintView } from './components/MediaProjectsViews';
import { TemplateBrowser } from './components/TemplateBrowser';
import { AutoStudioWizard } from './components/AutoStudioWizard';
import { ProTimelineEditor } from './components/ProTimelineEditor';
import { AudioStudioView } from './components/AudioStudioView';
import { AIAssistantView } from './components/AIAssistantView';
import { ExportModal } from './components/ExportModal';

export default function App() {
  const [view, setView] = useState<StudioView>('home');
  const [ffmpegAvailable, setFfmpegAvailable] = useState(false);
  const [aiAvailable, setAiAvailable] = useState(false);

  const starterMedia = useMemo(() => getBuiltInStarterMedia(), []);
  const [userMedia, setUserMedia] = useState<MediaItem[]>([]);
  const mediaLibrary = useMemo(() => [...userMedia, ...starterMedia], [userMedia, starterMedia]);

  const mediaMap = useMemo(() => {
    const map = new Map<string, MediaItem>();
    mediaLibrary.forEach((m) => map.set(m.id, m));
    return map;
  }, [mediaLibrary]);

  const initialTemplate = TEMPLATE_LIBRARY[0];
  const initialConfig = createDefaultAutoConfig(initialTemplate);
  const initialSelectedIds = starterMedia.slice(0, 5).map((m) => m.id);

  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>(initialSelectedIds);
  const [project, setProject] = useState<ProjectData>(() =>
    buildAutoTimelineFromTemplate(
      initialTemplate,
      initialConfig,
      starterMedia.slice(0, 5),
      'proj_initial_default',
      'Cinematic Showcase'
    )
  );
  const [savedProjects, setSavedProjects] = useState<ProjectData[]>([]);
  const [exportHistory, setExportHistory] = useState<ExportHistoryItem[]>([]);

  // Undo / Redo Stacks for Pro Editor
  const [undoStack, setUndoStack] = useState<ProjectData[]>([]);
  const [redoStack, setRedoStack] = useState<ProjectData[]>([]);

  // Playback State
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const activeTemplate = useMemo(
    () => TEMPLATE_LIBRARY.find((t) => t.id === project.templateId) || TEMPLATE_LIBRARY[0],
    [project.templateId]
  );

  // Hydrate health capabilities, IndexedDB projects, media, and export history
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        setFfmpegAvailable(Boolean(d.ffmpeg));
        setAiAvailable(Boolean(d.aiAvailable));
      })
      .catch(() => {});

    listMediaFromDB()
      .then((items) => setUserMedia(items))
      .catch(() => {});

    listProjectsFromDB()
      .then((projs) => {
        if (projs.length > 0) {
          setSavedProjects(projs);
          setProject(projs[0]);
          if (projs[0].mediaIds?.length) setSelectedMediaIds(projs[0].mediaIds);
        } else {
          saveProjectToDB(project).catch(() => {});
          setSavedProjects([project]);
        }
      })
      .catch(() => {});

    listExportHistoryFromDB()
      .then((hist) => setExportHistory(hist))
      .catch(() => {});
  }, []);

  // Periodic Autosave to IndexedDB
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveProjectToDB(project).catch(() => {});
      setSavedProjects((prev) => {
        const exists = prev.some((p) => p.id === project.id);
        return exists
          ? prev.map((p) => (p.id === project.id ? project : p))
          : [project, ...prev];
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [project]);

  const handleUpdateProject = (
    updater: (prev: ProjectData) => ProjectData,
    recordHistory = true
  ) => {
    setProject((prev) => {
      if (recordHistory) {
        setUndoStack((u) => [...u.slice(-24), prev]);
        setRedoStack([]);
      }
      return updater(prev);
    });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, project]);
    setProject(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, project]);
    setProject(next);
  };

  const rebuildFromAuto = (tpl: VideoTemplate, cfg: AutoStudioConfig, mediaIds: string[]) => {
    const picked = mediaIds
      .map((id) => mediaMap.get(id))
      .filter((m): m is MediaItem => Boolean(m));
    const customMusic = mediaMap.get(cfg.musicTrackId);
    if (customMusic && !picked.some((p) => p.id === customMusic.id)) {
      picked.push(customMusic);
    }
    const rebuilt = buildAutoTimelineFromTemplate(tpl, cfg, picked, project.id, project.name);
    setProject(rebuilt);
    setCurrentTime(0);
  };

  const handleSelectTemplate = (tpl: VideoTemplate, navigateToAuto = true) => {
    const newConfig = createDefaultAutoConfig(tpl);
    rebuildFromAuto(tpl, newConfig, selectedMediaIds);
    if (navigateToAuto) setView('auto');
  };

  const handleUpdateAutoConfig = (partial: Partial<AutoStudioConfig>) => {
    const nextCfg = { ...project.autoConfig, ...partial };
    rebuildFromAuto(activeTemplate, nextCfg, selectedMediaIds);
  };

  const handleUpdateSelectedMedia = (ids: string[]) => {
    setSelectedMediaIds(ids);
    rebuildFromAuto(activeTemplate, project.autoConfig, ids);
  };

  const handleImportFiles = async (files: FileList | File[]) => {
    const imported = await importMediaFiles(files);
    if (imported.length > 0) {
      setUserMedia((prev) => [...imported, ...prev]);
    }
    return imported;
  };

  const handleApplyAIPlan = (plan: AIPlanResult) => {
    const matchedTemplate =
      TEMPLATE_LIBRARY.find((t) => t.id === plan.templateId) ||
      TEMPLATE_LIBRARY.find((t) => t.category === plan.category) ||
      activeTemplate;

    const validTransitions: TransitionType[] = [
      'crossfade',
      'slide_left',
      'slide_up',
      'zoom_in',
      'wipe_right',
      'glitch',
      'film_burn',
      'split_reveal',
    ];
    const validColors: ColorPresetName[] = [
      'natural',
      'teal_orange',
      'warm_vintage',
      'monochrome',
      'vibrant_social',
      'moody_dark',
    ];

    const nextCfg: AutoStudioConfig = {
      ...createDefaultAutoConfig(matchedTemplate),
      title: plan.title || 'AI Studio Video',
      subtitle: plan.subtitle || '',
      outroText: plan.outroText || 'Created with VIDEO MASTER',
      aspectRatio: ['16:9', '9:16', '1:1', '4:5', '4:3'].includes(plan.aspectRatio)
        ? plan.aspectRatio
        : matchedTemplate.defaultAspectRatio,
      targetDurationSec: Math.min(90, Math.max(8, Number(plan.durationSeconds) || 25)),
      transition: validTransitions.includes(plan.transitionStyle)
        ? plan.transitionStyle
        : matchedTemplate.transition,
      colorPreset: validColors.includes(plan.colorPreset)
        ? plan.colorPreset
        : matchedTemplate.colorPreset,
    };

    const picked = selectedMediaIds
      .map((id) => mediaMap.get(id))
      .filter((m): m is MediaItem => Boolean(m));
    const rebuilt = buildAutoTimelineFromTemplate(
      matchedTemplate,
      nextCfg,
      picked,
      project.id,
      plan.title || project.name
    );
    setProject(rebuilt);
    setCurrentTime(0);
    setView('auto');
  };

  const handleInsertAISubtitles = (
    subtitles: Array<{ startSec: number; endSec: number; text: string }>,
    language: string
  ) => {
    const newClips = subtitles.map((sub, idx) => ({
      id: `clip_sub_${Date.now()}_${idx}`,
      trackId: 'track_text',
      type: 'text' as const,
      label: sub.text,
      startSec: Math.max(0, sub.startSec),
      durationSec: Math.max(1.2, sub.endSec - sub.startSec),
      trimStartSec: 0,
      speed: 1,
      opacity: 1,
      volume: 0,
      fadeInSec: 0.2,
      fadeOutSec: 0.2,
      muted: false,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      flipH: false,
      flipV: false,
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      transitionIn: 'crossfade' as const,
      transitionDurationSec: 0.2,
      motionPreset: 'static' as const,
      effects: createDefaultEffects('natural'),
      textConfig: {
        text: sub.text,
        subtitle: '',
        fontFamily: language === 'Bengali' ? 'Noto Sans Bengali' : 'Plus Jakarta Sans',
        fontSize: 28,
        color: '#FFFFFF',
        gradientEnabled: false,
        gradientEndColor: '#10B981',
        outlineColor: '#000000',
        outlineWidth: 2.5,
        shadowBlur: 10,
        glowColor: '#10B981',
        letterSpacing: 0.5,
        align: 'center' as const,
        x: 50,
        y: 84,
        animation: 'fade_up' as const,
        role: 'caption' as const,
      },
      keyframes: [],
    }));

    handleUpdateProject((prev) => ({
      ...prev,
      clips: [...prev.clips, ...newClips],
      updatedAt: Date.now(),
    }));
    setView('editor');
  };

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F1F3F7] flex flex-col pb-20 md:pb-0">
      {/* Top Bar: Clean 3-Zone Contract */}
      <header className="sticky top-0 z-40 h-14 bg-[#0E1117]/95 backdrop-blur-md border-b border-[#222734] px-4 lg:px-6 flex items-center justify-between gap-8">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            setView('home');
          }}
          className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          VIDEO MASTER
        </a>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400">
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'auto', label: 'Auto Studio' },
              { id: 'templates', label: 'Templates' },
              { id: 'editor', label: 'Pro Editor' },
              { id: 'ai', label: 'AI Director' },
            ] as Array<{ id: StudioView; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                view === item.id
                  ? 'border-emerald-500 text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* Secondary Studio Workspace Sub-Bar (Desktop) */}
      <div className="hidden md:flex items-center justify-between px-4 lg:px-6 py-2 bg-[#11141B] border-b border-[#1D222E] text-xs">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'audio', icon: Music, label: 'Audio Studio' },
              { id: 'media', icon: ImageIcon, label: 'Media Library' },
              { id: 'projects', icon: FolderKanban, label: 'Projects' },
              { id: 'settings', icon: Settings, label: 'Settings & CI' },
            ] as Array<{ id: StudioView; icon: React.FC<{ className?: string }>; label: string }>
          ).map((sub) => {
            const Icon = sub.icon;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => setView(sub.id)}
                className={`px-3 py-1 rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  view === sub.id
                    ? 'bg-[#1D2330] text-emerald-400 font-medium'
                    : 'text-slate-400 hover:text-white hover:bg-[#171B24]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{sub.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-slate-400 font-mono-tabular">
          <span className="truncate max-w-[200px] text-slate-300">{project.name}</span>
          <span aria-hidden="true">·</span>
          <span>{project.aspectRatio}</span>
          <span aria-hidden="true">·</span>
          <span>{project.durationSec.toFixed(1)}s</span>
        </div>
      </div>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 lg:px-6 py-5">
        {view === 'home' && (
          <HomeDashboardView
            projects={savedProjects}
            onNavigate={setView}
            onSelectTemplateAndStart={(tpl) => handleSelectTemplate(tpl, true)}
            onOpenProject={(proj) => {
              setProject(proj);
              if (proj.mediaIds?.length) setSelectedMediaIds(proj.mediaIds);
              setCurrentTime(0);
              setView('editor');
            }}
          />
        )}

        {view === 'templates' && (
          <TemplateBrowser
            selectedTemplateId={project.templateId}
            onSelectTemplate={(tpl) => handleSelectTemplate(tpl, true)}
          />
        )}

        {view === 'auto' && (
          <AutoStudioWizard
            project={project}
            template={activeTemplate}
            config={project.autoConfig}
            mediaLibrary={mediaLibrary}
            mediaMap={mediaMap}
            selectedMediaIds={selectedMediaIds}
            currentTime={currentTime}
            isPlaying={isPlaying}
            onTimeChange={setCurrentTime}
            onPlayingChange={setIsPlaying}
            onChangeTemplate={(tpl) => handleSelectTemplate(tpl, false)}
            onUpdateConfig={handleUpdateAutoConfig}
            onUpdateSelectedMedia={handleUpdateSelectedMedia}
            onImportFiles={handleImportFiles}
            onCreateVideo={() =>
              rebuildFromAuto(activeTemplate, project.autoConfig, selectedMediaIds)
            }
            onOpenProEditor={() => setView('editor')}
            onOpenExport={() => setExportModalOpen(true)}
          />
        )}

        {view === 'editor' && (
          <ProTimelineEditor
            project={project}
            mediaLibrary={mediaLibrary}
            mediaMap={mediaMap}
            currentTime={currentTime}
            isPlaying={isPlaying}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onTimeChange={setCurrentTime}
            onPlayingChange={setIsPlaying}
            onUpdateProject={handleUpdateProject}
            onImportFiles={handleImportFiles}
            onApplyTemplate={(tpl) => handleSelectTemplate(tpl, false)}
            onOpenExport={() => setExportModalOpen(true)}
          />
        )}

        {view === 'audio' && (
          <AudioStudioView
            mediaLibrary={mediaLibrary}
            activeMusicId={project.autoConfig.musicTrackId}
            onSelectProjectMusic={(trackId) => {
              handleUpdateAutoConfig({ musicTrackId: trackId });
            }}
            onAddAudioClipAtPlayhead={(id, label, isCustom, durationSec) => {
              handleUpdateProject((prev) => ({
                ...prev,
                clips: [
                  ...prev.clips,
                  {
                    id: `clip_aud_${crypto.randomUUID()}`,
                    trackId: 'track_audio_sfx',
                    mediaId: isCustom ? id : undefined,
                    audioTrackId: isCustom ? undefined : id,
                    type: 'audio',
                    label,
                    startSec: Number(currentTime.toFixed(2)),
                    durationSec: Math.min(durationSec, Math.max(2, prev.durationSec - currentTime || durationSec)),
                    trimStartSec: 0,
                    speed: 1,
                    opacity: 1,
                    volume: 0.85,
                    fadeInSec: 0.15,
                    fadeOutSec: 0.25,
                    muted: false,
                    transform: { x: 0, y: 0, scale: 1, rotation: 0 },
                    flipH: false,
                    flipV: false,
                    crop: { top: 0, right: 0, bottom: 0, left: 0 },
                    transitionIn: 'crossfade',
                    transitionDurationSec: 0,
                    motionPreset: 'static',
                    effects: createDefaultEffects('natural'),
                    keyframes: [],
                  },
                ],
                updatedAt: Date.now(),
              }));
              setView('editor');
            }}
            onImportFiles={handleImportFiles}
          />
        )}

        {view === 'ai' && (
          <AIAssistantView
            aiAvailable={aiAvailable}
            selectedMedia={selectedMediaIds
              .map((id) => mediaMap.get(id))
              .filter((m): m is MediaItem => Boolean(m))}
            onApplyAIPlan={handleApplyAIPlan}
            onInsertAISubtitles={handleInsertAISubtitles}
          />
        )}

        {view === 'media' && (
          <MediaLibraryView
            mediaLibrary={mediaLibrary}
            onImportFiles={handleImportFiles}
            onToggleFavorite={(id) => {
              setUserMedia((prev) =>
                prev.map((m) => {
                  if (m.id !== id) return m;
                  const updated = { ...m, isFavorite: !m.isFavorite };
                  saveMediaToDB(updated).catch(() => {});
                  return updated;
                })
              );
            }}
            onDeleteMedia={(id) => {
              setUserMedia((prev) => prev.filter((m) => m.id !== id));
              setSelectedMediaIds((prev) => prev.filter((x) => x !== id));
              deleteMediaFromDB(id).catch(() => {});
            }}
          />
        )}

        {view === 'projects' && (
          <ProjectsManagerView
            projects={savedProjects}
            currentProjectId={project.id}
            onCreateNew={() => {
              const newTpl = TEMPLATE_LIBRARY[0];
              const newCfg = createDefaultAutoConfig(newTpl);
              const fresh = buildAutoTimelineFromTemplate(
                newTpl,
                newCfg,
                starterMedia.slice(0, 4),
                undefined,
                `Project ${savedProjects.length + 1}`
              );
              setProject(fresh);
              setSelectedMediaIds(starterMedia.slice(0, 4).map((m) => m.id));
              setCurrentTime(0);
              setView('auto');
            }}
            onOpenProject={(proj) => {
              setProject(proj);
              if (proj.mediaIds?.length) setSelectedMediaIds(proj.mediaIds);
              setCurrentTime(0);
              setView('editor');
            }}
            onDuplicateProject={(proj) => {
              const copy: ProjectData = {
                ...proj,
                id: `proj_${crypto.randomUUID()}`,
                name: `${proj.name} (Copy)`,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              };
              saveProjectToDB(copy).catch(() => {});
              setSavedProjects((prev) => [copy, ...prev]);
            }}
            onRenameProject={(id, name) => {
              setSavedProjects((prev) =>
                prev.map((p) => (p.id === id ? { ...p, name, updatedAt: Date.now() } : p))
              );
              if (project.id === id) {
                setProject((p) => ({ ...p, name, updatedAt: Date.now() }));
              }
            }}
            onDeleteProject={(id) => {
              deleteProjectFromDB(id).catch(() => {});
              setSavedProjects((prev) => prev.filter((p) => p.id !== id));
            }}
            onImportProjectJSON={async (file) => {
              try {
                const text = await file.text();
                const parsed = JSON.parse(text) as ProjectData;
                if (parsed && Array.isArray(parsed.clips) && Array.isArray(parsed.tracks)) {
                  const importedProj = {
                    ...parsed,
                    id: `proj_${crypto.randomUUID()}`,
                    updatedAt: Date.now(),
                  };
                  await saveProjectToDB(importedProj);
                  setSavedProjects((prev) => [importedProj, ...prev]);
                  setProject(importedProj);
                  setView('editor');
                }
              } catch {
                // ignore invalid file
              }
            }}
          />
        )}

        {view === 'settings' && (
          <SettingsAndBlueprintView
            ffmpegAvailable={ffmpegAvailable}
            aiAvailable={aiAvailable}
          />
        )}
      </main>

      {/* Android / Mobile Touch Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-[#0E1117]/95 backdrop-blur-md border-t border-[#222734] grid grid-cols-5 items-center">
        {(
          [
            { id: 'home', icon: Home, label: 'Home' },
            { id: 'templates', icon: Layers, label: 'Templates' },
            { id: 'auto', icon: Wand2, label: 'Create' },
            { id: 'editor', icon: Film, label: 'Editor' },
            { id: 'projects', icon: FolderKanban, label: 'Projects' },
          ] as Array<{ id: StudioView; icon: React.FC<{ className?: string }>; label: string }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = view === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-emerald-400' : 'text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Export Dialog */}
      <ExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        project={project}
        mediaMap={mediaMap}
        ffmpegAvailable={ffmpegAvailable}
        exportHistory={exportHistory}
        onExportComplete={(item) => {
          setExportHistory((prev) => [item, ...prev]);
          saveExportHistoryToDB(item).catch(() => {});
        }}
      />
    </div>
  );
}
