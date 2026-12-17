import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  Film,
  FolderKanban,
  Home,
  Image as ImageIcon,
  Layers,
  LogOut,
  Music,
  Settings,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  AIPlanResult,
  AutoStudioConfig,
  BrandKit,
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
import { analyzeAudioBeats, snapVisualClipsToBeats } from './engine/beatSync';
import { getBuiltInAudioBuffer } from './data/audioLibrary';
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
import { OfflineIndicator, PWAInstallButton } from './hooks/usePWAInstall';
import { StudioLang, TRANSLATIONS } from './i18n/translations';
import { auth, googleProvider } from './firebase';
import {
  deleteBrandKitFromCloud,
  deleteCloudProject,
  ensureUserProfile,
  loadBrandKitsFromCloud,
  loadCloudProjects,
  saveBrandKitToCloud,
  saveProjectToCloud,
  uploadMediaToCloudStorage,
} from './services/cloudSync';

const CUSTOM_TEMPLATES_STORAGE_KEY = 'video_master_custom_templates_v1';
const BRAND_KITS_STORAGE_KEY = 'video_master_brand_kits_v1';
const STUDIO_LANG_STORAGE_KEY = 'video_master_lang_v1';

export default function App() {
  const [view, setView] = useState<StudioView>('home');
  const [ffmpegAvailable, setFfmpegAvailable] = useState(false);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);
  const lastCloudSyncHashRef = useRef<string>('');
  const [lang, setLang] = useState<StudioLang>(() => {
    try {
      return localStorage.getItem(STUDIO_LANG_STORAGE_KEY) === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });
  const t = TRANSLATIONS[lang];

  const [brandKits, setBrandKits] = useState<BrandKit[]>(() => {
    try {
      const raw = localStorage.getItem(BRAND_KITS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [customTemplates, setCustomTemplates] = useState<VideoTemplate[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_TEMPLATES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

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

  const allTemplates = useMemo(
    () => [...customTemplates, ...TEMPLATE_LIBRARY],
    [customTemplates]
  );

  const activeTemplate = useMemo(
    () => allTemplates.find((t) => t.id === project.templateId) || TEMPLATE_LIBRARY[0],
    [allTemplates, project.templateId]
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

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setCloudUser(user);
      setAuthReady(true);
      if (user && user.emailVerified) {
        setCloudSyncing(true);
        try {
          await ensureUserProfile(user);
          const [remoteProjects, remoteKits] = await Promise.all([
            loadCloudProjects(user),
            loadBrandKitsFromCloud(user).catch(() => []),
          ]);
          if (remoteProjects.length > 0) {
            setSavedProjects((localPrev) => {
              const map = new Map<string, ProjectData>();
              localPrev.forEach((p) => map.set(p.id, p));
              remoteProjects.forEach((rp) => {
                const existing = map.get(rp.id);
                if (!existing || rp.updatedAt >= existing.updatedAt) {
                  map.set(rp.id, rp);
                }
              });
              return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
            });
          }
          if (remoteKits.length > 0) {
            setBrandKits((localPrev) => {
              const map = new Map<string, BrandKit>();
              localPrev.forEach((k) => map.set(k.id, k));
              remoteKits.forEach((rk) => map.set(rk.id, rk));
              const merged = Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
              try {
                localStorage.setItem(BRAND_KITS_STORAGE_KEY, JSON.stringify(merged));
              } catch {
                // ignore
              }
              return merged;
            });
          }
          setCloudStatus('Synced');
        } catch (err: unknown) {
          setCloudStatus(err instanceof Error ? err.message : 'Cloud sync error');
        } finally {
          setCloudSyncing(false);
        }
      } else {
        setCloudStatus(null);
      }
    });

    return () => unsubscribeAuth();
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

  // Quota-efficient debounced Cloud Sync (only when signed in & changed after 3s idle)
  useEffect(() => {
    if (!authReady || !cloudUser || !cloudUser.emailVerified) return;
    const syncKey = `${project.id}:${project.updatedAt}:${project.clips.length}:${project.name}`;
    if (syncKey === lastCloudSyncHashRef.current) return;

    const timer = window.setTimeout(async () => {
      setCloudSyncing(true);
      try {
        await saveProjectToCloud(cloudUser, project);
        lastCloudSyncHashRef.current = syncKey;
        setCloudStatus('Synced');
      } catch {
        setCloudStatus('Sync failed');
      } finally {
        setCloudSyncing(false);
      }
    }, 3000);

    return () => clearTimeout(timer);
  }, [authReady, cloudUser, project]);

  const handleSignInGoogle = async () => {
    setCloudStatus(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setCloudStatus('Sign-in cancelled');
    }
  };

  const handleSignOutGoogle = async () => {
    await signOut(auth);
    lastCloudSyncHashRef.current = '';
    setCloudStatus(null);
  };

  const handleManualCloudSync = async () => {
    if (!cloudUser || !cloudUser.emailVerified) return;
    setCloudSyncing(true);
    try {
      await saveProjectToCloud(cloudUser, project);
      const remoteProjects = await loadCloudProjects(cloudUser);
      if (remoteProjects.length > 0) {
        setSavedProjects((localPrev) => {
          const map = new Map<string, ProjectData>();
          localPrev.forEach((p) => map.set(p.id, p));
          remoteProjects.forEach((rp) => {
            const existing = map.get(rp.id);
            if (!existing || rp.updatedAt >= existing.updatedAt) {
              map.set(rp.id, rp);
            }
          });
          return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
        });
      }
      setCloudStatus('Synced');
    } finally {
      setCloudSyncing(false);
    }
  };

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

  const handleImportTemplatePack = (imported: VideoTemplate[]) => {
    setCustomTemplates((prev) => {
      const next = [...imported, ...prev];
      try {
        localStorage.setItem(CUSTOM_TEMPLATES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  };

  const handleBeatSyncProject = (beatsSec: number[]) => {
    handleUpdateProject((prev) => snapVisualClipsToBeats(prev, beatsSec, 2));
    setCurrentTime(0);
  };

  const handleBeatSyncActiveMusic = async (): Promise<{ bpm: number; cuts: number }> => {
    const musicClip = project.clips.find((c) => c.type === 'audio' && c.trackId === 'track_audio_music');
    let buffer: AudioBuffer | null = null;
    if (musicClip?.mediaId) {
      const media = mediaMap.get(musicClip.mediaId);
      if (media) {
        const ctx = new AudioContext();
        try {
          const resp = await fetch(media.url);
          const arr = await resp.arrayBuffer();
          buffer = await ctx.decodeAudioData(arr);
        } finally {
          ctx.close().catch(() => {});
        }
      }
    } else {
      const trackId = musicClip?.audioTrackId || project.autoConfig.musicTrackId;
      buffer = await getBuiltInAudioBuffer(trackId, 44100);
    }

    if (!buffer) return { bpm: 110, cuts: 0 };
    const analysis = analyzeAudioBeats(buffer);
    handleBeatSyncProject(analysis.beatsSec);
    return { bpm: analysis.bpm, cuts: analysis.beatsSec.length };
  };

  const handleToggleLanguage = () => {
    setLang((prev) => {
      const next: StudioLang = prev === 'en' ? 'bn' : 'en';
      try {
        localStorage.setItem(STUDIO_LANG_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSaveBrandKit = (kit: BrandKit) => {
    setBrandKits((prev) => {
      const next = [kit, ...prev.filter((k) => k.id !== kit.id)];
      try {
        localStorage.setItem(BRAND_KITS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (cloudUser && cloudUser.emailVerified) {
      saveBrandKitToCloud(cloudUser, kit).catch(() => {});
    }
  };

  const handleDeleteBrandKit = (id: string) => {
    setBrandKits((prev) => {
      const next = prev.filter((k) => k.id !== id);
      try {
        localStorage.setItem(BRAND_KITS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (cloudUser && cloudUser.emailVerified) {
      deleteBrandKitFromCloud(cloudUser, id).catch(() => {});
    }
  };

  const handleApplyBrandKit = (kit: BrandKit) => {
    handleUpdateAutoConfig({
      watermarkText: kit.watermarkText,
      showWatermark: true,
      logoPosition: kit.logoPosition,
      fontFamily: kit.fontFamily,
      textColor: kit.accentColor,
    });
  };

  const handleUploadMediaToCloud = async (item: MediaItem) => {
    if (!cloudUser) throw new Error('Sign in with Google first to upload media.');
    const downloadUrl = await uploadMediaToCloudStorage(cloudUser, item);
    setUserMedia((prev) =>
      prev.map((m) => {
        if (m.id !== item.id) return m;
        const updated = { ...m, cloudUrl: downloadUrl };
        saveMediaToDB(updated).catch(() => {});
        return updated;
      })
    );
  };

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F1F3F7] flex flex-col pb-20 md:pb-0">
      <OfflineIndicator />

      {/* Top Bar: Clean 3-Zone Contract */}
      <header className="sticky top-0 z-40 h-14 bg-[#0E1117]/95 backdrop-blur-md border-b border-[#222734] px-4 lg:px-6 flex items-center justify-between gap-6">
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
              { id: 'home', label: t.navHome },
              { id: 'auto', label: t.navAuto },
              { id: 'templates', label: t.navTemplates },
              { id: 'editor', label: t.navEditor },
              { id: 'ai', label: t.navAI },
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

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />

          <button
            type="button"
            onClick={handleToggleLanguage}
            title="Switch Studio UI Language (English / বাংলা)"
            className="px-2.5 py-1.5 bg-[#171C26] hover:bg-[#1F2633] border border-[#262E3F] text-xs font-medium text-slate-200 rounded-lg whitespace-nowrap shrink-0"
          >
            {lang === 'en' ? 'বাংলা' : 'EN'}
          </button>

          {cloudUser ? (
            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleManualCloudSync}
                disabled={cloudSyncing}
                title={cloudUser.email || 'Cloud Sync'}
                className="px-3 py-1.5 bg-[#171C26] hover:bg-[#1F2633] border border-[#262E3F] text-xs text-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                <span>{cloudSyncing ? t.syncing : cloudStatus || t.cloudReady}</span>
              </button>
              <button
                type="button"
                onClick={handleSignOutGoogle}
                title="Sign out"
                className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-[#171C26]"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignInGoogle}
              className="px-3 py-1.5 bg-[#171C26] hover:bg-[#1F2633] border border-[#262E3F] text-xs font-medium text-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <CloudOff className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden sm:inline">{t.signInSync}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.exportBtn}</span>
          </button>
        </div>
      </header>

      {/* Secondary Studio Workspace Sub-Bar (Desktop) */}
      <div className="hidden md:flex items-center justify-between px-4 lg:px-6 py-2 bg-[#11141B] border-b border-[#1D222E] text-xs">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'audio', icon: Music, label: t.navAudio },
              { id: 'media', icon: ImageIcon, label: t.navMedia },
              { id: 'projects', icon: FolderKanban, label: t.navProjects },
              { id: 'settings', icon: Settings, label: t.navSettings },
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
            lang={lang}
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
            customTemplates={customTemplates}
            onSelectTemplate={(tpl) => handleSelectTemplate(tpl, true)}
            onImportTemplatePack={handleImportTemplatePack}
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
            lang={lang}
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
            onBeatSyncTimeline={handleBeatSyncActiveMusic}
            onOpenExport={() => setExportModalOpen(true)}
          />
        )}

        {view === 'audio' && (
          <AudioStudioView
            mediaLibrary={mediaLibrary}
            activeMusicId={project.autoConfig.musicTrackId}
            aiAvailable={aiAvailable}
            onSelectProjectMusic={(trackId) => {
              handleUpdateAutoConfig({ musicTrackId: trackId });
            }}
            onBeatSyncProject={(beatsSec) => handleBeatSyncProject(beatsSec)}
            onInsertTranscribedSubtitles={handleInsertAISubtitles}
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
            lang={lang}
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
            cloudSignedIn={Boolean(cloudUser && cloudUser.emailVerified)}
            lang={lang}
            onImportFiles={handleImportFiles}
            onUploadMediaToCloud={handleUploadMediaToCloud}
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
            cloudUserEmail={cloudUser?.email || null}
            cloudSyncing={cloudSyncing}
            lang={lang}
            onSignInGoogle={handleSignInGoogle}
            onSyncNow={handleManualCloudSync}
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
              if (cloudUser && cloudUser.emailVerified) {
                deleteCloudProject(id).catch(() => {});
              }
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
            cloudUserEmail={cloudUser?.email || null}
            brandKits={brandKits}
            lang={lang}
            onSaveBrandKit={handleSaveBrandKit}
            onDeleteBrandKit={handleDeleteBrandKit}
            onApplyBrandKit={handleApplyBrandKit}
            onSignInGoogle={handleSignInGoogle}
            onSignOutGoogle={handleSignOutGoogle}
          />
        )}
      </main>

      {/* Android / Mobile Touch Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-[#0E1117]/95 backdrop-blur-md border-t border-[#222734] grid grid-cols-5 items-center">
        {(
          [
            { id: 'home', icon: Home, label: t.navHome },
            { id: 'templates', icon: Layers, label: t.navTemplates },
            { id: 'auto', icon: Wand2, label: t.navAuto },
            { id: 'editor', icon: Film, label: t.navEditor },
            { id: 'projects', icon: FolderKanban, label: t.navProjects },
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
        lang={lang}
        onExportComplete={(item) => {
          setExportHistory((prev) => [item, ...prev]);
          saveExportHistoryToDB(item).catch(() => {});
        }}
      />
    </div>
  );
}
