import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  Film,
  FolderOpen,
  Heart,
  Image as ImageIcon,
  LogOut,
  Music,
  Palette,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { BrandKit, MediaItem, ProjectData, StudioView, VideoTemplate } from '../types/studio';
import { TEMPLATE_LIBRARY } from '../data/templates';
import { StudioLang, TRANSLATIONS } from '../i18n/translations';

interface HomeDashboardProps {
  projects: ProjectData[];
  lang?: StudioLang;
  onNavigate: (view: StudioView) => void;
  onSelectTemplateAndStart: (tpl: VideoTemplate) => void;
  onOpenProject: (proj: ProjectData) => void;
}

export const HomeDashboardView: React.FC<HomeDashboardProps> = ({
  projects,
  lang = 'en',
  onNavigate,
  onSelectTemplateAndStart,
  onOpenProject,
}) => {
  const t = TRANSLATIONS[lang];
  const recommended = TEMPLATE_LIBRARY.filter((t) => t.isRecommended).slice(0, 4);
  const trending = TEMPLATE_LIBRARY.filter((t) => t.isTrending).slice(0, 4);
  const slideshow = TEMPLATE_LIBRARY.filter((t) => t.category === 'slideshow').slice(0, 4);
  const social = TEMPLATE_LIBRARY.filter((t) => t.category === 'social').slice(0, 4);
  const cinematic = TEMPLATE_LIBRARY.filter((t) => t.category === 'cinematic').slice(0, 4);

  const renderTemplateRow = (title: string, items: VideoTemplate[], onViewAll: () => void) => (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-white">{title}</h2>
        <button
          type="button"
          onClick={onViewAll}
          className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
        >
          {t.viewAll}
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {items.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => onSelectTemplateAndStart(tpl)}
            className="group text-left bg-[#13161D] border border-[#222734] hover:border-emerald-500/70 rounded-xl overflow-hidden transition-colors"
          >
            <div className="relative aspect-video bg-[#0B0D11] overflow-hidden">
              <img
                src={tpl.previewImage}
                alt={tpl.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <div className="absolute bottom-2.5 left-3 right-3">
                <div className="text-[11px] text-slate-300 font-mono-tabular">
                  {tpl.subCategory} · {tpl.defaultAspectRatio} · {tpl.defaultDurationSec}s
                </div>
                <div className="text-sm font-semibold text-white truncate">{tpl.name}</div>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );

  return (
    <div className="flex flex-col gap-7">
      {/* Quick Create Hero Workspace Strip */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch bg-[#13161D] border border-[#222734] rounded-2xl overflow-hidden">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-emerald-400 mb-2">{t.heroEyebrow}</p>
            <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-tight text-balance">
              {t.heroTitle}
            </h1>
            <p className="text-sm text-slate-400 mt-3 leading-relaxed">
              {t.heroSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('auto')}
              className="min-h-[44px] px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-xl flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Wand2 className="w-4 h-4" />
              <span>{t.quickCreate}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('editor')}
              className="min-h-[44px] px-4 py-2.5 bg-[#1B202C] hover:bg-[#232A3A] text-white text-xs font-semibold rounded-xl border border-[#2A3142] flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Film className="w-4 h-4 text-emerald-400" />
              <span>{t.proEditor}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('ai')}
              className="min-h-[44px] px-4 py-2.5 bg-[#1B202C] hover:bg-[#232A3A] text-white text-xs font-semibold rounded-xl border border-[#2A3142] flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>{t.aiDirector}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] bg-[#0B0D11]">
          <img
            src={TEMPLATE_LIBRARY[0].previewImage}
            alt="VIDEO MASTER Studio Showcase"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#13161D] via-transparent to-transparent hidden lg:block" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs text-slate-200">
            <span>
              {TEMPLATE_LIBRARY.length} {t.builtInTemplatesLabel}
            </span>
            <span className="font-mono-tabular">{t.exportRangeLabel}</span>
          </div>
        </div>
      </section>

      {/* Recent Projects */}
      {projects.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">{t.recentProjects}</h2>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
            >
              {t.manageAll}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {projects.slice(0, 4).map((proj) => (
              <button
                key={proj.id}
                type="button"
                onClick={() => onOpenProject(proj)}
                className="text-left p-3.5 bg-[#13161D] border border-[#222734] hover:border-emerald-500/60 rounded-xl flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">{proj.name}</div>
                  <div className="text-xs text-slate-400 font-mono-tabular mt-0.5">
                    {proj.aspectRatio} · {proj.durationSec.toFixed(1)}s · {proj.clips.length} clips
                  </div>
                </div>
                <Play className="w-4 h-4 text-emerald-400 shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      {renderTemplateRow(t.recommendedTemplates, recommended, () => onNavigate('templates'))}
      {renderTemplateRow(t.trendingStyles, trending, () => onNavigate('templates'))}
      {renderTemplateRow(t.photoSlideshow, slideshow, () => onNavigate('templates'))}
      {renderTemplateRow(t.socialMediaVideos, social, () => onNavigate('templates'))}
      {renderTemplateRow(t.cinematicVideos, cinematic, () => onNavigate('templates'))}
    </div>
  );
};

interface MediaLibraryViewProps {
  mediaLibrary: MediaItem[];
  cloudSignedIn?: boolean;
  lang?: StudioLang;
  onImportFiles: (files: FileList | File[]) => Promise<MediaItem[]>;
  onToggleFavorite: (id: string) => void;
  onDeleteMedia: (id: string) => void;
  onUploadMediaToCloud?: (item: MediaItem) => Promise<void>;
}

export const MediaLibraryView: React.FC<MediaLibraryViewProps> = ({
  mediaLibrary,
  cloudSignedIn,
  lang = 'en',
  onImportFiles,
  onToggleFavorite,
  onDeleteMedia,
  onUploadMediaToCloud,
}) => {
  const t = TRANSLATIONS[lang];
  const [filter, setFilter] = useState<'all' | 'image' | 'video' | 'audio' | 'favorites'>('all');
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = mediaLibrary.filter((m) => {
    if (filter === 'favorites') return m.isFavorite;
    if (filter !== 'all') return m.type === filter;
    return true;
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            {t.mediaLibraryTitle}
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">{t.mediaLibrarySubtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[42px] px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" />
            <span>{t.importMediaBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="min-h-[42px] px-3.5 py-2 bg-[#1B202C] hover:bg-[#242B3B] text-white text-xs font-semibold rounded-lg border border-[#2A3142] flex items-center gap-1.5"
          >
            <Camera className="w-4 h-4 text-emerald-400" />
            <span>{t.captureBtn}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*,audio/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) onImportFiles(e.target.files);
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*,video/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) onImportFiles(e.target.files);
            }}
          />
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto">
        {(
          [
            { id: 'all', label: `${t.filterAll} (${mediaLibrary.length})` },
            { id: 'image', label: t.filterPhotos },
            { id: 'video', label: t.filterVideos },
            { id: 'audio', label: t.filterAudio },
            { id: 'favorites', label: t.filterFavorites },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
              filter === tab.id
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'bg-[#13161D] text-slate-300 border border-[#222734]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {cloudError && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {cloudError}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="bg-[#13161D] border border-[#222734] rounded-xl overflow-hidden flex flex-col"
          >
            <div className="relative aspect-video bg-[#0B0D11]">
              {item.thumbnailUrl ? (
                <img src={item.thumbnailUrl} alt={item.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-500">
                  {item.type === 'audio' ? (
                    <Music className="w-6 h-6" />
                  ) : item.type === 'video' ? (
                    <Film className="w-6 h-6" />
                  ) : (
                    <ImageIcon className="w-6 h-6" />
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => onToggleFavorite(item.id)}
                className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-black/60 text-white hover:text-rose-400"
                title="Favorite"
              >
                <Heart
                  className={`w-3.5 h-3.5 ${item.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`}
                />
              </button>
              {item.cloudUrl && (
                <span
                  title="Backed up to Firebase Storage"
                  className="absolute top-1.5 left-1.5 p-1 rounded-md bg-emerald-500/90 text-slate-950"
                >
                  <CheckCircle2 className="w-3 h-3" />
                </span>
              )}
            </div>

            <div className="p-2.5 flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <div className="text-xs font-medium text-white truncate">{item.name}</div>
                <div className="text-[10px] text-slate-400 font-mono-tabular mt-0.5">
                  {item.type.toUpperCase()} · {(item.sizeBytes / 1024).toFixed(0)} KB
                </div>
              </div>
              {!item.isBuiltIn && (
                <div className="flex items-center gap-0.5 shrink-0">
                  {cloudSignedIn && onUploadMediaToCloud && !item.cloudUrl && (
                    <button
                      type="button"
                      disabled={uploadingId === item.id}
                      onClick={async () => {
                        setCloudError(null);
                        setUploadingId(item.id);
                        try {
                          await onUploadMediaToCloud(item);
                        } catch (err: unknown) {
                          setCloudError(
                            err instanceof Error
                              ? err.message
                              : 'Cloud upload failed. Ensure Firebase Storage is enabled.'
                          );
                        } finally {
                          setUploadingId(null);
                        }
                      }}
                      className="p-1 text-slate-400 hover:text-emerald-400 disabled:opacity-40"
                      title="Backup to Cloud Storage"
                    >
                      <Cloud className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteMedia(item.id)}
                    className="p-1 text-slate-400 hover:text-rose-400 shrink-0"
                    title="Delete Asset"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface ProjectsManagerProps {
  projects: ProjectData[];
  currentProjectId: string;
  cloudUserEmail?: string | null;
  cloudSyncing?: boolean;
  lang?: StudioLang;
  onSignInGoogle?: () => void;
  onSyncNow?: () => void;
  onCreateNew: () => void;
  onOpenProject: (proj: ProjectData) => void;
  onDuplicateProject: (proj: ProjectData) => void;
  onRenameProject: (id: string, name: string) => void;
  onDeleteProject: (id: string) => void;
  onImportProjectJSON: (file: File) => void;
}

export const ProjectsManagerView: React.FC<ProjectsManagerProps> = ({
  projects,
  currentProjectId,
  cloudUserEmail,
  cloudSyncing,
  lang = 'en',
  onSignInGoogle,
  onSyncNow,
  onCreateNew,
  onOpenProject,
  onDuplicateProject,
  onRenameProject,
  onDeleteProject,
  onImportProjectJSON,
}) => {
  const t = TRANSLATIONS[lang];
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const exportProjectFile = (proj: ProjectData) => {
    const blob = new Blob([JSON.stringify(proj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${proj.name.replace(/\s+/g, '_')}.vmproj.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            {t.projectsTitle}
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {cloudUserEmail
              ? `${cloudUserEmail} · ${t.projectsCloudSubtitle}`
              : t.projectsLocalSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cloudUserEmail ? (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={cloudSyncing}
              className="min-h-[42px] px-4 py-2 bg-[#1B202C] hover:bg-[#242B3B] text-emerald-400 text-xs font-semibold rounded-lg border border-[#2A3142] flex items-center gap-1.5"
            >
              <Cloud className="w-4 h-4" />
              <span>{cloudSyncing ? t.syncing : t.syncCloudBtn}</span>
            </button>
          ) : (
            onSignInGoogle && (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="min-h-[42px] px-4 py-2 bg-[#1B202C] hover:bg-[#242B3B] text-emerald-400 text-xs font-semibold rounded-lg border border-[#2A3142] flex items-center gap-1.5"
              >
                <Cloud className="w-4 h-4" />
                <span>{t.connectCloudBtn}</span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="min-h-[42px] px-4 py-2 bg-[#1B202C] hover:bg-[#242B3B] text-white text-xs font-semibold rounded-lg border border-[#2A3142] flex items-center gap-1.5"
          >
            <FolderOpen className="w-4 h-4 text-emerald-400" />
            <span>{t.openProjectFileBtn}</span>
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,.vmproj.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportProjectJSON(f);
            }}
          />

          <button
            type="button"
            onClick={onCreateNew}
            className="min-h-[42px] px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{t.newProjectBtn}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map((proj) => {
          const isCurrent = proj.id === currentProjectId;
          return (
            <div
              key={proj.id}
              className={`bg-[#13161D] border rounded-xl p-4 flex flex-col justify-between gap-4 ${
                isCurrent ? 'border-emerald-500' : 'border-[#222734]'
              }`}
            >
              <div>
                {editingId === proj.id ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="flex-1 bg-[#0B0D11] border border-emerald-500 rounded px-2 py-1 text-sm text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (editName.trim()) onRenameProject(proj.id, editName.trim());
                        setEditingId(null);
                      }}
                      className="px-2.5 py-1 bg-emerald-500 text-slate-950 text-xs font-semibold rounded"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <h3
                      onDoubleClick={() => {
                        setEditingId(proj.id);
                        setEditName(proj.name);
                      }}
                      className="text-sm font-semibold text-white cursor-pointer"
                      title="Double-click to rename"
                    >
                      {proj.name}
                    </h3>
                    {isCurrent && (
                      <span className="text-[11px] font-medium text-emerald-400 shrink-0">
                        Active
                      </span>
                    )}
                  </div>
                )}

                <div className="text-xs text-slate-400 font-mono-tabular mt-1.5">
                  {proj.aspectRatio} · {proj.durationSec.toFixed(1)}s · {proj.clips.length} clips
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Updated {new Date(proj.updatedAt).toLocaleString()}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#1E2430]">
                <button
                  type="button"
                  onClick={() => onOpenProject(proj)}
                  className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg"
                >
                  Open
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(proj.id);
                      setEditName(proj.name);
                    }}
                    className="px-2 py-1 text-xs text-slate-300 hover:text-white"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateProject(proj)}
                    className="p-1.5 text-slate-300 hover:text-white"
                    title="Duplicate"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => exportProjectFile(proj)}
                    className="p-1.5 text-slate-300 hover:text-emerald-400"
                    title="Save .vmproj.json"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {projects.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteProject(proj.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-400"
                      title="Delete Project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface SettingsViewProps {
  ffmpegAvailable: boolean;
  aiAvailable: boolean;
  cloudUserEmail?: string | null;
  brandKits: BrandKit[];
  lang?: StudioLang;
  onSaveBrandKit: (kit: BrandKit) => void;
  onDeleteBrandKit: (id: string) => void;
  onApplyBrandKit: (kit: BrandKit) => void;
  onSignInGoogle?: () => void;
  onSignOutGoogle?: () => void;
}

export const SettingsAndBlueprintView: React.FC<SettingsViewProps> = ({
  ffmpegAvailable,
  aiAvailable,
  cloudUserEmail,
  brandKits,
  lang = 'en',
  onSaveBrandKit,
  onDeleteBrandKit,
  onApplyBrandKit,
  onSignInGoogle,
  onSignOutGoogle,
}) => {
  const t = TRANSLATIONS[lang];
  const [kitName, setKitName] = useState('Studio Brand');
  const [kitWatermark, setKitWatermark] = useState('VIDEO MASTER');
  const [kitAccent, setKitAccent] = useState('#10B981');
  const [kitFont, setKitFont] = useState('Plus Jakarta Sans');
  const [kitPos, setKitPos] = useState<BrandKit['logoPosition']>('bottom-right');
  const [appliedKitId, setAppliedKitId] = useState<string | null>(null);
  const downloadWorkflow = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const androidYml = `name: Build Android APK & AAB
on:
  push:
    branches: [main]
    tags: ['v*']
  workflow_dispatch:
jobs:
  build-android:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'
      - uses: android-actions/setup-android@v3
      - run: npm ci && npm run build
      - run: |
          npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
          if [ ! -d android ]; then npx cap add android; fi
          npx cap sync android
      - working-directory: android
        run: chmod +x gradlew && (./gradlew assembleRelease bundleRelease || ./gradlew assembleDebug)
      - uses: actions/upload-artifact@v4
        with:
          name: video-master-android
          path: |
            android/app/build/outputs/apk/
            android/app/build/outputs/bundle/
`;

  const windowsYml = `name: Build Windows Desktop EXE
on:
  push:
    branches: [main]
    tags: ['v*']
  workflow_dispatch:
jobs:
  build-windows:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'
      - run: npm ci && npm test && npm run build
      - run: npx --yes electron-builder --win dir --x64 --config.appId=com.mosaddaq.videomaster --config.productName="VIDEO MASTER" --config.directories.output=release --config.extraMetadata.main=electron/main.cjs
      - run: choco install innosetup -y && & "C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe" installer\\video-master.iss
      - uses: actions/upload-artifact@v4
        with:
          name: video-master-windows-exe
          path: release/*.exe
`;

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
          {t.settingsTitle}
        </h1>
        <p className="text-sm text-slate-400 mt-0.5">
          VIDEO MASTER v1.0 · Developer: Mosaddaq
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-[#13161D] border border-[#222734] rounded-xl p-4">
          <div className="text-xs text-slate-400">Video Rendering & Encoding</div>
          <div className="text-sm font-semibold text-white mt-1">
            {ffmpegAvailable
              ? 'FFmpeg H.264 / H.265 / MOV & Turbo Render Active'
              : 'Browser WebCodecs MP4 & WebM Pipeline Active'}
          </div>
          <p className="text-xs text-slate-400 mt-1.5">
            Supports WebGL2 GPU shader FX, hardware WebCodecs MP4, and Offline Audio WAV muxing.
          </p>
        </div>

        <div className="bg-[#13161D] border border-[#222734] rounded-xl p-4">
          <div className="text-xs text-slate-400">AI Studio Engine</div>
          <div className="text-sm font-semibold text-white mt-1">
            {aiAvailable ? 'Gemini Interactions, TTS & Transcribe Connected' : 'Offline Mode (API Key Optional)'}
          </div>
          <p className="text-xs text-slate-400 mt-1.5">
            All template creation, Beat-Sync, multi-track editing, Audio Studio, and video export work 100% offline.
          </p>
        </div>

        <div className="bg-[#13161D] border border-[#222734] rounded-xl p-4 sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs text-slate-400">Firebase Authentication & Cloud Sync</div>
            <div className="text-sm font-semibold text-white mt-1">
              {cloudUserEmail ? `Connected: ${cloudUserEmail}` : 'Not Signed In (Local IndexedDB Only)'}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Sign in with Google to synchronize projects securely across Android, Tablet, and Windows Desktop.
            </p>
          </div>
          {cloudUserEmail ? (
            <button
              type="button"
              onClick={onSignOutGoogle}
              className="px-4 py-2 bg-[#1B202C] hover:bg-[#242B3B] text-slate-200 text-xs font-semibold rounded-lg border border-[#2A3142] flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg flex items-center gap-1.5"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Sign In with Google</span>
            </button>
          )}
        </div>
      </div>

      {/* Creator Brand Kits */}
      <div className="bg-[#13161D] border border-[#222734] rounded-xl p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">{t.brandKitsHeading}</h2>
          </div>
          <span className="text-xs text-slate-400">
            {cloudUserEmail ? 'Synced to Firestore' : 'Saved Locally'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5 text-xs">
          <input
            type="text"
            value={kitName}
            onChange={(e) => setKitName(e.target.value)}
            placeholder="Kit Name"
            className="bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-2 text-white"
          />
          <input
            type="text"
            value={kitWatermark}
            onChange={(e) => setKitWatermark(e.target.value)}
            placeholder="Watermark Text"
            className="bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-2 text-white"
          />
          <select
            value={kitFont}
            onChange={(e) => setKitFont(e.target.value)}
            className="bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-2 text-white"
          >
            <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
            <option value="Noto Sans Bengali">Noto Sans Bengali</option>
            <option value="Hind Siliguri">Hind Siliguri</option>
            <option value="JetBrains Mono">JetBrains Mono</option>
          </select>
          <select
            value={kitPos}
            onChange={(e) => setKitPos(e.target.value as BrandKit['logoPosition'])}
            className="bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-2 text-white"
          >
            <option value="bottom-right">Bottom Right</option>
            <option value="bottom-left">Bottom Left</option>
            <option value="top-right">Top Right</option>
            <option value="top-left">Top Left</option>
          </select>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={kitAccent}
              onChange={(e) => setKitAccent(e.target.value)}
              className="w-10 h-9 bg-[#0B0D11] border border-[#252B3B] rounded-lg"
            />
            <button
              type="button"
              onClick={() => {
                if (!kitName.trim()) return;
                onSaveBrandKit({
                  id: `kit_${crypto.randomUUID()}`,
                  name: kitName.trim(),
                  watermarkText: kitWatermark.trim() || 'VIDEO MASTER',
                  accentColor: kitAccent,
                  fontFamily: kitFont,
                  logoPosition: kitPos,
                  updatedAt: Date.now(),
                });
              }}
              className="flex-1 py-2 px-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg whitespace-nowrap"
            >
              {t.saveKitBtn}
            </button>
          </div>
        </div>

        {brandKits.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {brandKits.map((kit) => (
              <div
                key={kit.id}
                className="p-3 bg-[#0B0D11] border border-[#222734] rounded-xl flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <span
                    className="w-4 h-4 rounded-sm shrink-0 border border-white/20"
                    style={{ backgroundColor: kit.accentColor }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{kit.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {kit.watermarkText} · {kit.fontFamily} · {kit.logoPosition}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onApplyBrandKit(kit);
                      setAppliedKitId(kit.id);
                      window.setTimeout(() => setAppliedKitId(null), 2000);
                    }}
                    className="px-2.5 py-1 bg-[#1B202C] hover:bg-[#242B3B] text-emerald-400 text-xs font-medium rounded-md border border-[#2A3142]"
                  >
                    {appliedKitId === kit.id ? 'Applied' : 'Apply'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteBrandKit(kit.id)}
                    className="p-1 text-slate-400 hover:text-rose-400"
                    title="Delete Brand Kit"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-[#13161D] border border-[#222734] rounded-xl p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-white">
          Repository Build Targets & GitHub Actions CI/CD
        </h2>
        <p className="text-xs text-slate-400 leading-relaxed">
          Included in this workspace: <code className="text-slate-200">capacitor.config.json</code> (Android APK/AAB), <code className="text-slate-200">electron/main.cjs</code> + <code className="text-slate-200">installer/video-master.iss</code> (Windows EXE), and <code className="text-slate-200">.github/workflows/</code> CI automation.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => downloadWorkflow('android-build.yml', androidYml)}
            className="px-4 py-2 bg-[#1B202C] hover:bg-[#242B3B] text-emerald-400 text-xs font-semibold rounded-lg border border-[#2A3142] flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download android-build.yml</span>
          </button>
          <button
            type="button"
            onClick={() => downloadWorkflow('windows-build.yml', windowsYml)}
            className="px-4 py-2 bg-[#1B202C] hover:bg-[#242B3B] text-emerald-400 text-xs font-semibold rounded-lg border border-[#2A3142] flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download windows-build.yml</span>
          </button>
        </div>
      </div>
    </div>
  );
};
