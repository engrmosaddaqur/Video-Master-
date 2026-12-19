import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Cloud,
  CloudOff,
  Download,
  Film,
  FolderKanban,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LogOut,
  Music,
  Settings,
  Sparkles,
  Type,
  Upload,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  AIPlanResult,
  AspectRatio,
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
  captureCanvasThumbnail,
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
import { MediaLibraryView, ProjectsManagerView, SettingsAndBlueprintView } from './components/MediaProjectsViews';
import { AutoStudioWizard } from './components/AutoStudioWizard';
import { ExportModal } from './components/ExportModal';
import { OfflineIndicator, PWAInstallButton } from './hooks/usePWAInstall';
import { StudioTitleBar } from './components/studio/StudioTitleBar';
import {
  EditorLiveCommands,
  EditorLiveState,
  StudioMenuBar,
  StudioSidebarTab,
} from './components/studio/StudioMenuBar';
import { ReferenceStudioWorkbench } from './components/studio/ReferenceStudioWorkbench';
import { StudioLang, TRANSLATIONS } from './i18n/translations';
import { auth, googleProvider } from './firebase';
import {
  deleteBrandKitFromCloud,
  deleteCloudProject,
  deleteCustomTemplateFromCloud,
  ensureUserProfile,
  loadBrandKitsFromCloud,
  loadCloudProjects,
  loadCustomTemplatesFromCloud,
  relinkCloudMediaForProject,
  saveBrandKitToCloud,
  saveCustomTemplateToCloud,
  saveProjectToCloud,
  uploadMediaToCloudStorage,
} from './services/cloudSync';

const TemplateBrowser = React.lazy(() =>
  import('./components/TemplateBrowser').then((m) => ({ default: m.TemplateBrowser }))
);
const AudioStudioView = React.lazy(() =>
  import('./components/AudioStudioView').then((m) => ({ default: m.AudioStudioView }))
);
const AIAssistantView = React.lazy(() =>
  import('./components/AIAssistantView').then((m) => ({ default: m.AIAssistantView }))
);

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

  // Playback & Beat Analysis State
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [beatMarkersSec, setBeatMarkersSec] = useState<number[]>([]);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [showNavBar, setShowNavBar] = useState(true);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [renameTrigger, setRenameTrigger] = useState(0);
  const [lastSavedNote, setLastSavedNote] = useState<string | null>(null);
  const [requestedSidebarTab, setRequestedSidebarTab] = useState<{
    tab: StudioSidebarTab;
    seq: number;
  } | null>(null);
  const [editorCommands, setEditorCommands] = useState<EditorLiveCommands | null>(null);
  const [editorLiveState, setEditorLiveState] = useState<EditorLiveState>({
    hasSelection: false,
    hasClipboard: false,
    canExtractAudio: false,
    isSelectedLinked: false,
    isSelectedMuted: false,
    markerCount: 0,
    clipCount: 0,
    snapEnabled: true,
    razorMode: false,
    showLeftPanel: true,
    showRightPanel: true,
    showMixerPalette: false,
    showTimelinePanel: true,
    workspace: 'editing',
  });
  const globalMediaInputRef = useRef<HTMLInputElement | null>(null);
  const globalProjectInputRef = useRef<HTMLInputElement | null>(null);
  const noteTimerRef = useRef<number | null>(null);

  const flashTitleNote = useCallback((msg: string) => {
    setLastSavedNote(msg);
    if (noteTimerRef.current) window.clearTimeout(noteTimerRef.current);
    noteTimerRef.current = window.setTimeout(() => setLastSavedNote(null), 2600);
  }, []);

  const handleRegisterEditorCommands = useCallback((cmds: EditorLiveCommands | null) => {
    setEditorCommands(cmds);
  }, []);

  const handleEditorLiveStateChange = useCallback((state: EditorLiveState) => {
    setEditorLiveState(state);
  }, []);

  const handleOpenSidebarTab = useCallback(
    (tab: StudioSidebarTab) => {
      setRequestedSidebarTab((prev) => ({ tab, seq: (prev?.seq ?? 0) + 1 }));
      setView((curr) => (curr === 'home' || curr === 'editor' ? curr : 'editor'));
    },
    []
  );

  const allTemplates = useMemo(
    () => [...customTemplates, ...TEMPLATE_LIBRARY],
    [customTemplates]
  );

  const handleQuickCreatePreset = useCallback(
    (preset: 'slideshow' | 'montage' | 'social') => {
      const targetAspect: AspectRatio = preset === 'social' ? '9:16' : '16:9';
      const keyword =
        preset === 'slideshow'
          ? 'slideshow'
          : preset === 'montage'
            ? 'cinematic'
            : 'social';
      const matched =
        allTemplates.find(
          (tpl) =>
            tpl.category.toLowerCase().includes(keyword) ||
            tpl.name.toLowerCase().includes(keyword) ||
            tpl.defaultAspectRatio === targetAspect
        ) || TEMPLATE_LIBRARY[0];

      const picked = selectedMediaIds
        .map((id) => mediaMap.get(id))
        .filter((m): m is MediaItem => Boolean(m));
      const mediaForCreate = picked.length > 0 ? picked : starterMedia.slice(0, 5);
      const nextCfg: AutoStudioConfig = {
        ...createDefaultAutoConfig(matched),
        aspectRatio: targetAspect,
        targetDurationSec: preset === 'social' ? 20 : 30,
      };
      const rebuilt = buildAutoTimelineFromTemplate(
        matched,
        nextCfg,
        mediaForCreate,
        project.id,
        preset === 'slideshow'
          ? 'Photo Slideshow'
          : preset === 'montage'
            ? 'Video Montage'
            : 'Social Media Video'
      );
      setProject(rebuilt);
      saveProjectToDB(rebuilt).catch(() => {});
      setCurrentTime(0);
      setIsPlaying(false);
      setView('editor');
      flashTitleNote(`Created ${rebuilt.name}`);
    },
    [allTemplates, selectedMediaIds, mediaMap, starterMedia, project.id, flashTitleNote]
  );

  const handleOpenExportWithThumb = useCallback(() => {
    const thumb = captureCanvasThumbnail(
      project,
      mediaMap,
      Math.min(currentTime || 0.8, project.durationSec),
      320,
      180
    );
    if (thumb) {
      setProject((prev) => {
        const updated = { ...prev, thumbnailDataUrl: thumb };
        saveProjectToDB(updated).catch(() => {});
        return updated;
      });
    }
    setExportModalOpen(true);
  }, [project, mediaMap, currentTime]);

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
          const [remoteProjects, remoteKits, remoteTemplates] = await Promise.all([
            loadCloudProjects(user),
            loadBrandKitsFromCloud(user).catch(() => []),
            loadCustomTemplatesFromCloud(user).catch(() => []),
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
          if (remoteTemplates.length > 0) {
            setCustomTemplates((localPrev) => {
              const map = new Map<string, VideoTemplate>();
              localPrev.forEach((tpl) => map.set(tpl.id, tpl));
              remoteTemplates.forEach((rt) => map.set(rt.id, rt));
              const merged = Array.from(map.values());
              try {
                localStorage.setItem(CUSTOM_TEMPLATES_STORAGE_KEY, JSON.stringify(merged));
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
    if (cloudUser && cloudUser.emailVerified) {
      imported.forEach((tpl) => {
        saveCustomTemplateToCloud(cloudUser, tpl).catch(() => {});
      });
    }
  };

  const handleDeleteCustomTemplate = (templateId: string) => {
    setCustomTemplates((prev) => {
      const next = prev.filter((t) => t.id !== templateId);
      try {
        localStorage.setItem(CUSTOM_TEMPLATES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
    if (cloudUser && cloudUser.emailVerified) {
      deleteCustomTemplateFromCloud(cloudUser, templateId).catch(() => {});
    }
  };

  const handleUpdateMediaWaveform = (mediaId: string, peaks: number[]) => {
    setUserMedia((prev) =>
      prev.map((m) => {
        if (m.id !== mediaId) return m;
        const updated = { ...m, waveform: peaks };
        saveMediaToDB(updated).catch(() => {});
        return updated;
      })
    );
  };

  const handleRelinkMissingMedia = async (files: FileList) => {
    const imported = await handleImportFiles(files);
    if (imported.length === 0) return;
    handleUpdateProject((prev) => {
      const byName = new Map(imported.map((m) => [m.name.toLowerCase(), m]));
      const nextClips = prev.clips.map((c) => {
        if (!c.mediaId || mediaMap.has(c.mediaId)) return c;
        const targetName = (prev.cloudMediaLinks?.[c.mediaId]?.name || c.label).toLowerCase();
        const match = byName.get(targetName) || imported.find((m) => targetName.includes(m.name.toLowerCase()));
        return match ? { ...c, mediaId: match.id } : c;
      });
      return { ...prev, clips: nextClips, updatedAt: Date.now() };
    });
  };

  const handleOpenProjectWithRelink = (proj: ProjectData) => {
    setProject(proj);
    if (proj.mediaIds?.length) setSelectedMediaIds(proj.mediaIds);
    setCurrentTime(0);
    setView('editor');
    if (proj.cloudMediaLinks && Object.keys(proj.cloudMediaLinks).length > 0) {
      relinkCloudMediaForProject(proj, mediaLibrary, async (item) => {
        await saveMediaToDB(item);
        setUserMedia((prev) => (prev.some((m) => m.id === item.id) ? prev : [item, ...prev]));
      }).catch(() => {});
    }
  };

  const handleBeatSyncProject = (beatsSec: number[]) => {
    setBeatMarkersSec(beatsSec);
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
    setProject((prev) => ({
      ...prev,
      cloudMediaLinks: {
        ...(prev.cloudMediaLinks || {}),
        [item.id]: {
          url: downloadUrl,
          name: item.name,
          type: item.type,
          mimeType: item.mimeType || 'application/octet-stream',
        },
      },
      updatedAt: Date.now(),
    }));
  };

  const handleGlobalNewProject = () => {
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
    setIsPlaying(false);
    setUndoStack([]);
    setRedoStack([]);
    saveProjectToDB(fresh).catch(() => {});
    setSavedProjects((prev) => [fresh, ...prev]);
    flashTitleNote('New project created');
  };

  const handleGlobalSaveProject = () => {
    const updated = { ...project, updatedAt: Date.now() };
    setProject(updated);
    saveProjectToDB(updated).catch(() => {});
    setSavedProjects((prev) => [updated, ...prev.filter((p) => p.id !== updated.id)]);
    if (cloudUser && cloudUser.emailVerified) {
      handleManualCloudSync();
    }
    flashTitleNote('Saved');
  };

  const handleGlobalSaveProjectAs = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/\s+/g, '_')}.vmproj.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    flashTitleNote('Exported .vmproj.json');
  };

  const handleGlobalDuplicateProject = () => {
    const copy: ProjectData = {
      ...project,
      id: `proj_${crypto.randomUUID()}`,
      name: `${project.name} (Copy)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    saveProjectToDB(copy).catch(() => {});
    setSavedProjects((prev) => [copy, ...prev]);
    setProject(copy);
    flashTitleNote('Duplicated project');
  };

  const handleGlobalRenameProject = (nextName: string) => {
    const updated = { ...project, name: nextName, updatedAt: Date.now() };
    setProject(updated);
    saveProjectToDB(updated).catch(() => {});
    setSavedProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    flashTitleNote('Renamed');
  };

  const handleGlobalToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleImportProjectFileObj = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ProjectData;
      if (parsed && Array.isArray(parsed.clips) && Array.isArray(parsed.tracks)) {
        const importedProj: ProjectData = {
          ...parsed,
          id: `proj_${crypto.randomUUID()}`,
          updatedAt: Date.now(),
        };
        await saveProjectToDB(importedProj);
        setSavedProjects((prev) => [importedProj, ...prev]);
        setProject(importedProj);
        setView('editor');
        flashTitleNote(`Opened ${importedProj.name}`);
      }
    } catch {
      flashTitleNote('Invalid project file');
    }
  };

  // Global Desktop Keyboard Shortcuts (Ctrl+S, Ctrl+Shift+S, Ctrl+Alt+N, F2, F11, ? outside editor)
  const shortcutRef = useRef({
    view,
    handleGlobalSaveProject,
    handleGlobalSaveProjectAs,
    handleGlobalNewProject,
    handleGlobalToggleFullscreen,
  });
  shortcutRef.current = {
    view,
    handleGlobalSaveProject,
    handleGlobalSaveProjectAs,
    handleGlobalNewProject,
    handleGlobalToggleFullscreen,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      const s = shortcutRef.current;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (e.shiftKey) s.handleGlobalSaveProjectAs();
        else s.handleGlobalSaveProject();
      } else if ((e.metaKey || e.ctrlKey) && e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        s.handleGlobalNewProject();
      } else if (e.key === 'F2') {
        e.preventDefault();
        setRenameTrigger((n) => n + 1);
      } else if (e.key === 'F11') {
        e.preventDefault();
        s.handleGlobalToggleFullscreen();
      } else if ((e.key === '?' || (e.shiftKey && e.key === '/')) && s.view !== 'editor' && s.view !== 'home') {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="min-h-screen bg-[#060B16] text-[#F1F5FF] flex flex-col pb-20 md:pb-0">
      <OfflineIndicator />

      {/* Sticky Desktop NLE Window Chrome: Title Bar + Global Menu Bar + 8-Button Ribbon Bar */}
      <header className="sticky top-0 z-40 flex flex-col bg-[#070E1E]/95 backdrop-blur-md">
        <StudioTitleBar
          projectName={project.name}
          aspectRatio={project.aspectRatio}
          durationSec={project.durationSec}
          cloudUserEmail={cloudUser?.email || null}
          cloudUserName={cloudUser?.displayName || null}
          cloudSyncing={cloudSyncing}
          cloudStatus={cloudStatus}
          lastSavedNote={lastSavedNote}
          renameTrigger={renameTrigger}
          lang={lang}
          onRenameProject={handleGlobalRenameProject}
          onSaveProject={handleGlobalSaveProject}
          onToggleLanguage={handleToggleLanguage}
          onSignInGoogle={handleSignInGoogle}
          onSignOutGoogle={handleSignOutGoogle}
          onManualCloudSync={handleManualCloudSync}
          onOpenSettings={() => setView('settings')}
          onGoHome={() => setView('home')}
          onToggleNavBar={() => setShowNavBar((v) => !v)}
          onOpenShortcuts={() => setShowShortcutsModal(true)}
          onOpenExport={handleOpenExportWithThumb}
        />

        <StudioMenuBar
          activeView={view}
          recentProjects={savedProjects}
          currentProjectId={project.id}
          aspectRatio={project.aspectRatio}
          fps={project.fps}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          showNavBar={showNavBar}
          editorState={editorLiveState}
          editorCommands={editorCommands}
          lang={lang}
          onNavigate={setView}
          onOpenSidebarTab={handleOpenSidebarTab}
          onNewProject={handleGlobalNewProject}
          onOpenProject={handleOpenProjectWithRelink}
          onOpenProjectFile={() => globalProjectInputRef.current?.click()}
          onDuplicateProject={handleGlobalDuplicateProject}
          onRenameProject={() => setRenameTrigger((n) => n + 1)}
          onSaveProject={handleGlobalSaveProject}
          onSaveProjectAs={handleGlobalSaveProjectAs}
          onImportMediaGlobal={() => globalMediaInputRef.current?.click()}
          onExportVideo={() => setExportModalOpen(true)}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onChangeAspect={(aspect: AspectRatio) => {
            handleUpdateProject((prev) => ({
              ...prev,
              aspectRatio: aspect,
              autoConfig: { ...prev.autoConfig, aspectRatio: aspect },
              updatedAt: Date.now(),
            }));
            flashTitleNote(`Aspect ${aspect}`);
          }}
          onChangeFps={(fps: ProjectData['fps']) => {
            handleUpdateProject((prev) => ({ ...prev, fps, updatedAt: Date.now() }));
            flashTitleNote(`Frame rate ${fps} fps`);
          }}
          onToggleNavBar={() => setShowNavBar((v) => !v)}
          onToggleFullscreen={handleGlobalToggleFullscreen}
          onOpenShortcuts={() => setShowShortcutsModal(true)}
          onOpenAbout={() => setShowAboutModal(true)}
          onToast={flashTitleNote}
        />

        {showNavBar && (
          <div className="hidden md:flex items-center gap-1 px-2 h-11 bg-gradient-to-b from-[#0A1326] to-[#070E1C] border-b border-[#1A2A4A] shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
            <nav className="flex-1 grid grid-cols-8 gap-1.5 min-w-0">
              {(
                [
                  {
                    id: 'home',
                    label: t.navHome,
                    icon: Home,
                    iconColor: 'text-white',
                    active: view === 'home',
                    onClick: () => {
                      setView('home');
                      setRequestedSidebarTab((p) => ({ tab: 'media', seq: (p?.seq ?? 0) + 1 }));
                    },
                  },
                  {
                    id: 'auto',
                    label: 'Auto Create',
                    icon: Zap,
                    iconColor: 'text-amber-400',
                    active: view === 'auto',
                    onClick: () => setView('auto'),
                  },
                  {
                    id: 'templates',
                    label: t.navTemplates,
                    icon: LayoutGrid,
                    iconColor: 'text-slate-300',
                    active: view === 'templates',
                    onClick: () => setView('templates'),
                  },
                  {
                    id: 'editor',
                    label: 'Video Editor',
                    icon: Film,
                    iconColor: 'text-sky-400',
                    active: view === 'editor' && requestedSidebarTab?.tab !== 'text',
                    onClick: () => setView('editor'),
                  },
                  {
                    id: 'audio',
                    label: 'Audio Studio',
                    icon: Music,
                    iconColor: 'text-violet-400',
                    active: view === 'audio',
                    onClick: () => setView('audio'),
                  },
                  {
                    id: 'text',
                    label: 'Text & Animation',
                    icon: Type,
                    iconColor: 'text-rose-400',
                    active: view === 'editor' && requestedSidebarTab?.tab === 'text',
                    onClick: () => handleOpenSidebarTab('text'),
                  },
                  {
                    id: 'ai',
                    label: 'AI Assistant',
                    icon: Bot,
                    iconColor: 'text-cyan-400',
                    active: view === 'ai',
                    onClick: () => setView('ai'),
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className={`h-8 rounded-lg flex items-center justify-center gap-2 text-[12px] font-semibold tracking-tight transition-all border whitespace-nowrap overflow-hidden px-2 ${
                      item.active
                        ? 'bg-gradient-to-b from-[#1F9BFF] via-[#0E74FF] to-[#0854D6] border-[#5BB4FF]/70 text-white shadow-[0_0_16px_rgba(20,130,255,0.55),inset_0_1px_0_rgba(255,255,255,0.35)]'
                        : 'bg-gradient-to-b from-[#101C36] to-[#0A1326] border-[#1F3158]/80 text-slate-100 hover:border-[#3A63B0] hover:from-[#162749] hover:to-[#0F1B35]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${item.active ? 'text-white' : item.iconColor}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={handleOpenExportWithThumb}
                className="h-8 rounded-lg flex items-center justify-center gap-2 text-[12px] font-bold tracking-tight transition-all border border-[#56EE8B]/60 bg-gradient-to-b from-[#2AD167] via-[#17B351] to-[#0C8A3B] text-white shadow-[0_0_16px_rgba(22,180,85,0.45),inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-110 whitespace-nowrap overflow-hidden px-2"
              >
                <Upload className="w-4 h-4 shrink-0 text-white" />
                <span className="truncate">{t.exportBtn}</span>
              </button>
            </nav>

            <div className="hidden xl:flex items-center shrink-0 pl-1">
              <PWAInstallButton />
            </div>
          </div>
        )}

        {/* Hidden Global File Inputs for File → Open / Import Media */}
        <input
          ref={globalMediaInputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*"
          className="hidden"
          onChange={async (e) => {
            if (!e.target.files || e.target.files.length === 0) return;
            const added = await handleImportFiles(e.target.files);
            e.target.value = '';
            flashTitleNote(`Imported ${added.length} file${added.length === 1 ? '' : 's'}`);
          }}
        />
        <input
          ref={globalProjectInputRef}
          type="file"
          accept=".json,.vmproj.json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            await handleImportProjectFileObj(file);
            e.target.value = '';
          }}
        />
      </header>

      {/* Main Content Container */}
      <main
        className={`flex-1 w-full mx-auto ${
          view === 'home' || view === 'editor'
            ? 'max-w-full px-2 lg:px-2.5 py-2'
            : 'max-w-[1440px] px-4 lg:px-6 py-4'
        }`}
      >
        {(view === 'home' || view === 'editor') && (
          <ReferenceStudioWorkbench
            project={project}
            recentProjects={savedProjects}
            mediaLibrary={mediaLibrary}
            mediaMap={mediaMap}
            currentTime={currentTime}
            isPlaying={isPlaying}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            ffmpegAvailable={ffmpegAvailable}
            beatMarkersSec={beatMarkersSec}
            lang={lang}
            initialSidebarTab="media"
            requestedSidebarTab={requestedSidebarTab}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onTimeChange={setCurrentTime}
            onPlayingChange={setIsPlaying}
            onUpdateProject={handleUpdateProject}
            onImportFiles={handleImportFiles}
            onApplyTemplate={(tpl) => handleSelectTemplate(tpl, false)}
            onOpenProject={handleOpenProjectWithRelink}
            onNewProject={handleGlobalNewProject}
            onQuickCreate={handleQuickCreatePreset}
            onOpenTemplatesPage={() => setView('templates')}
            onOpenProjectsPage={() => setView('projects')}
            onBeatSyncTimeline={handleBeatSyncActiveMusic}
            onRegisterCommands={handleRegisterEditorCommands}
            onLiveStateChange={handleEditorLiveStateChange}
            onOpenExport={handleOpenExportWithThumb}
            onToast={flashTitleNote}
          />
        )}

        <Suspense
          fallback={
            <div className="py-20 flex items-center justify-center text-sm text-slate-400">
              Loading studio workspace...
            </div>
          }
        >
        {view === 'templates' && (
          <TemplateBrowser
            selectedTemplateId={project.templateId}
            customTemplates={customTemplates}
            lang={lang}
            onSelectTemplate={(tpl) => handleSelectTemplate(tpl, true)}
            onImportTemplatePack={handleImportTemplatePack}
            onDeleteCustomTemplate={handleDeleteCustomTemplate}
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



        {view === 'audio' && (
          <AudioStudioView
            mediaLibrary={mediaLibrary}
            activeMusicId={project.autoConfig.musicTrackId}
            aiAvailable={aiAvailable}
            lang={lang}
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
        </Suspense>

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
            onOpenProject={handleOpenProjectWithRelink}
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
      {/* Global Keyboard Shortcuts Modal */}
      {showShortcutsModal && (
        <div
          className="fixed inset-0 z-[90] bg-black/70 flex items-center justify-center p-4"
          onClick={() => setShowShortcutsModal(false)}
        >
          <div
            className="w-full max-w-md bg-[#13161D] border border-[#252B3B] rounded-2xl p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white">Keyboard Shortcuts</h3>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                ['Ctrl / Cmd + S', 'Save project'],
                ['Ctrl + Shift + S', 'Save as .vmproj.json'],
                ['Ctrl + Alt + N', 'New project'],
                ['F2 / F11', 'Rename / Fullscreen'],
                ['Space / J K L', 'Play / -2s Stop +2s'],
                ['V / C', 'Select / Razor tool'],
                ['S / M / N', 'Split / Marker / Snap'],
                ['Ctrl + X / C / V', 'Cut / Copy / Paste'],
                ['Ctrl + D / A', 'Duplicate / Select all'],
                ['Del / Backspace', 'Delete clip (+linked)'],
                ['Ctrl + Z / Shift+Z', 'Undo / Redo'],
                ['Ctrl + I / E', 'Import / Export video'],
                ['Shift + Z', 'Fit timeline to view'],
                ['?', 'Toggle shortcuts'],
              ].map(([key, desc]) => (
                <div key={key} className="bg-[#0B0D11] border border-[#1E2430] rounded-lg p-2">
                  <div className="font-mono-tabular text-[11px] font-semibold text-emerald-400">{key}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Global About VIDEO MASTER Modal */}
      {showAboutModal && (
        <div
          className="fixed inset-0 z-[90] bg-black/70 flex items-center justify-center p-4"
          onClick={() => setShowAboutModal(false)}
        >
          <div
            className="w-full max-w-sm bg-[#13161D] border border-[#252B3B] rounded-2xl p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-white">VIDEO MASTER</h3>
              <button
                type="button"
                onClick={() => setShowAboutModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Create Videos. Instantly. Professionally. Desktop-grade non-linear video studio with
              WebGL2 GPU transitions, real-time audio mixer, templates, and MP4 export.
            </p>
            <div className="mt-4 pt-3 border-t border-[#222734] text-[11px] text-slate-400 flex flex-col gap-1 font-mono-tabular">
              <div>Version: 1.0</div>
              <div>Developer: Mosaddaq</div>
              <div>Backend FFmpeg: {ffmpegAvailable ? 'Available' : 'Browser fallback'}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
