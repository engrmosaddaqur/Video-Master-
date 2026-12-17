import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  Download,
  Film,
  Music,
  Plus,
  Sliders,
  Trash2,
  Type,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  AspectRatio,
  AutoStudioConfig,
  ColorPresetName,
  CustomizationLevel,
  MediaItem,
  MotionPreset,
  OverlayKind,
  ProjectData,
  TemplateCategory,
  TextAnimation,
  TransitionType,
  VideoTemplate,
} from '../types/studio';
import { TEMPLATE_CATEGORY_META, TEMPLATE_LIBRARY } from '../data/templates';
import { BUILTIN_MUSIC_TRACKS } from '../data/audioLibrary';
import { VideoPreviewCanvas } from './VideoPreviewCanvas';
import { StudioLang, TRANSLATIONS } from '../i18n/translations';

interface AutoStudioWizardProps {
  project: ProjectData;
  template: VideoTemplate;
  config: AutoStudioConfig;
  mediaLibrary: MediaItem[];
  mediaMap: Map<string, MediaItem>;
  selectedMediaIds: string[];
  currentTime: number;
  isPlaying: boolean;
  lang?: StudioLang;
  onTimeChange: (t: number) => void;
  onPlayingChange: (p: boolean) => void;
  onChangeTemplate: (tpl: VideoTemplate) => void;
  onUpdateConfig: (partial: Partial<AutoStudioConfig>) => void;
  onUpdateSelectedMedia: (ids: string[]) => void;
  onImportFiles: (files: FileList | File[]) => Promise<MediaItem[]>;
  onCreateVideo: () => void;
  onOpenProEditor: () => void;
  onOpenExport: () => void;
}

export const AutoStudioWizard: React.FC<AutoStudioWizardProps> = ({
  project,
  template,
  config,
  mediaLibrary,
  mediaMap,
  selectedMediaIds,
  currentTime,
  isPlaying,
  lang = 'en',
  onTimeChange,
  onPlayingChange,
  onChangeTemplate,
  onUpdateConfig,
  onUpdateSelectedMedia,
  onImportFiles,
  onCreateVideo,
  onOpenProEditor,
  onOpenExport,
}) => {
  const t = TRANSLATIONS[lang];
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [catFilter, setCatFilter] = useState<TemplateCategory>(template.category);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const visualLibrary = mediaLibrary.filter((m) => m.type === 'image' || m.type === 'video');
  const audioLibrary = mediaLibrary.filter((m) => m.type === 'audio');
  const categoryTemplates = TEMPLATE_LIBRARY.filter((t) => t.category === catFilter);

  const selectedVisuals = selectedMediaIds
    .map((id) => mediaMap.get(id))
    .filter((m): m is MediaItem => Boolean(m && (m.type === 'image' || m.type === 'video')));

  const toggleMediaSelection = (id: string) => {
    if (selectedMediaIds.includes(id)) {
      onUpdateSelectedMedia(selectedMediaIds.filter((x) => x !== id));
    } else {
      onUpdateSelectedMedia([...selectedMediaIds, id]);
    }
  };

  const moveMediaOrder = (idx: number, dir: -1 | 1) => {
    const next = [...selectedMediaIds];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    onUpdateSelectedMedia(next);
  };

  const handleFilesAdded = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added = await onImportFiles(files);
    const addedVisualIds = added.filter((a) => a.type !== 'audio').map((a) => a.id);
    if (addedVisualIds.length > 0) {
      onUpdateSelectedMedia([...selectedMediaIds, ...addedVisualIds]);
    }
    const addedAudio = added.find((a) => a.type === 'audio');
    if (addedAudio) {
      onUpdateConfig({ musicTrackId: addedAudio.id });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Guided 4-Step Automatic Studio Controls */}
      <div className="lg:col-span-7 flex flex-col gap-4">
        {/* Stepper Header */}
        <div className="bg-[#13161D] border border-[#222734] rounded-xl p-2 grid grid-cols-4 gap-1.5">
          {[
            { num: 1, label: t.stepTemplate },
            { num: 2, label: t.stepMedia },
            { num: 3, label: t.stepText },
            { num: 4, label: t.stepMusic },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num as 1 | 2 | 3 | 4)}
              className={`min-h-[42px] px-2 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                step === s.num
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-[#1B202C]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Step 1: Category & Template */}
        {step === 1 && (
          <div className="bg-[#13161D] border border-[#222734] rounded-xl p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-white">{t.chooseCategoryTemplate}</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Active: {template.name} ({template.defaultAspectRatio} · {template.defaultDurationSec}s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-3.5 py-2 bg-[#1D2330] hover:bg-[#262E3F] text-emerald-400 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0"
              >
                {t.nextMedia}
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {TEMPLATE_CATEGORY_META.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCatFilter(c.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    catFilter === c.id
                      ? 'bg-[#22293A] text-emerald-400 border border-emerald-500/40'
                      : 'bg-[#0B0D11] text-slate-400 border border-[#1E2430] hover:text-white'
                  }`}
                >
                  {c.shortLabel}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
              {categoryTemplates.map((tpl) => {
                const active = tpl.id === template.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onChangeTemplate(tpl)}
                    className={`text-left p-2.5 rounded-xl border flex items-center gap-3 transition-colors ${
                      active
                        ? 'bg-emerald-500/10 border-emerald-500'
                        : 'bg-[#0B0D11] border-[#1F2430] hover:border-[#323A4E]'
                    }`}
                  >
                    <img
                      src={tpl.previewImage}
                      alt={tpl.name}
                      referrerPolicy="no-referrer"
                      className="w-20 h-14 object-cover rounded-lg shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate">{tpl.name}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                        {tpl.subCategory} · {tpl.defaultAspectRatio} · {tpl.defaultDurationSec}s
                      </div>
                    </div>
                    {active && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Import Photos & Videos */}
        {step === 2 && (
          <div className="bg-[#13161D] border border-[#222734] rounded-xl p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Import Photos & Video Clips ({selectedVisuals.length} selected)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Select 5–30 photos or clips; VIDEO MASTER sequences, zooms, and transitions automatically.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import Files</span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="px-3 py-2 bg-[#1D2330] hover:bg-[#262E3F] text-white text-xs font-medium rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Camera</span>
                </button>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/*,audio/*"
              className="hidden"
              onChange={(e) => handleFilesAdded(e.target.files)}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*,video/*"
              capture="environment"
              className="hidden"
              onChange={(e) => handleFilesAdded(e.target.files)}
            />

            {/* Drag and Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFilesAdded(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-emerald-400 bg-emerald-500/10'
                  : 'border-[#2E3548] bg-[#0B0D11] hover:border-slate-500'
              }`}
            >
              <div className="text-xs text-slate-300 font-medium">
                Drag & drop JPG, PNG, WEBP, MP4, MOV, or WEBM files here, or click to browse
              </div>
            </div>

            {/* Selected Media Sequence */}
            {selectedVisuals.length > 0 && (
              <div>
                <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                  <span>Sequence Order ({selectedVisuals.length} items)</span>
                  <button
                    type="button"
                    onClick={() => onUpdateSelectedMedia([])}
                    className="text-rose-400 hover:text-rose-300"
                  >
                    Clear Selection
                  </button>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-2">
                  {selectedVisuals.map((item, idx) => (
                    <div
                      key={`${item.id}_${idx}`}
                      className="w-28 shrink-0 bg-[#0B0D11] border border-[#242B3A] rounded-lg overflow-hidden"
                    >
                      <div className="relative h-16 bg-black">
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-500">
                            <Film className="w-5 h-5" />
                          </div>
                        )}
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 bg-black/75 text-[10px] font-mono-tabular text-white rounded">
                          #{idx + 1}
                        </span>
                      </div>
                      <div className="p-1.5 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => moveMediaOrder(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                          title="Move Earlier"
                        >
                          <ArrowUp className="w-3 h-3 -rotate-90" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveMediaOrder(idx, 1)}
                          disabled={idx === selectedVisuals.length - 1}
                          className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                          title="Move Later"
                        >
                          <ArrowDown className="w-3 h-3 -rotate-90" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleMediaSelection(item.id)}
                          className="p-1 text-rose-400 hover:text-rose-300"
                          title="Remove from Video"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Available Media Library Picker */}
            <div>
              <div className="text-xs text-slate-400 mb-2">
                Media Library — Click to add or remove from sequence
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-48 overflow-y-auto">
                {visualLibrary.map((item) => {
                  const isPicked = selectedMediaIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleMediaSelection(item.id)}
                      className={`relative aspect-video rounded-lg overflow-hidden border text-left transition-all ${
                        isPicked
                          ? 'border-emerald-500 ring-1 ring-emerald-500'
                          : 'border-[#242B3A] opacity-80 hover:opacity-100'
                      }`}
                    >
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#0B0D11] flex items-center justify-center">
                          <Film className="w-4 h-4 text-slate-500" />
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-black/70 px-1.5 py-0.5 text-[10px] text-white truncate">
                        {item.name}
                      </div>
                      {isPicked && (
                        <span className="absolute top-1 right-1 w-4 h-4 bg-emerald-500 text-slate-950 rounded-full flex items-center justify-center">
                          <Plus className="w-3 h-3 rotate-45" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Text & Typography (English + Bengali) */}
        {step === 3 && (
          <div className="bg-[#13161D] border border-[#222734] rounded-xl p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Type className="w-4 h-4 text-emerald-400" />
                <h2 className="text-base font-semibold text-white">Title, Subtitle & Typography</h2>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({
                    title: 'আমার ভ্রমণের গল্প',
                    subtitle: 'ভিডিও মাস্টার দিয়ে তৈরি',
                    outroText: 'দেখার জন্য ধন্যবাদ',
                    fontFamily: 'Noto Sans Bengali',
                  })
                }
                className="px-3 py-1.5 bg-[#1D2330] hover:bg-[#262E3F] text-emerald-400 text-xs font-medium rounded-lg"
              >
                Sample Bengali Text (বাংলা)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Opening Title</label>
                <input
                  type="text"
                  value={config.title}
                  onChange={(e) => onUpdateConfig({ title: e.target.value })}
                  placeholder="Enter video title..."
                  className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Subtitle / Tagline</label>
                <input
                  type="text"
                  value={config.subtitle}
                  onChange={(e) => onUpdateConfig({ subtitle: e.target.value })}
                  placeholder="Enter subtitle..."
                  className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Font Family (EN / বাংলা)</label>
                <select
                  value={config.fontFamily}
                  onChange={(e) => onUpdateConfig({ fontFamily: e.target.value })}
                  className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="Plus Jakarta Sans">Plus Jakarta Sans (Modern)</option>
                  <option value="DM Sans">DM Sans (Editorial)</option>
                  <option value="Noto Sans Bengali">Noto Sans Bengali (বাংলা)</option>
                  <option value="Hind Siliguri">Hind Siliguri (বাংলা Display)</option>
                  <option value="JetBrains Mono">JetBrains Mono (Technical)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Text Animation</label>
                <select
                  value={config.textAnimation}
                  onChange={(e) =>
                    onUpdateConfig({ textAnimation: e.target.value as TextAnimation })
                  }
                  className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="fade_up">Fade Up</option>
                  <option value="cinematic_tracking">Cinematic Tracking</option>
                  <option value="scale_pop">Scale Pop</option>
                  <option value="slide_in">Slide In</option>
                  <option value="typewriter">Typewriter</option>
                  <option value="neon_glow">Neon Glow</option>
                  <option value="lower_third">Lower Third Bar</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Text Color</label>
                <div className="flex items-center gap-2 bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-1.5">
                  <input
                    type="color"
                    value={config.textColor}
                    onChange={(e) => onUpdateConfig({ textColor: e.target.value })}
                    className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                  />
                  <span className="font-mono-tabular text-xs text-slate-300">
                    {config.textColor}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Ending / Outro Text</label>
                <input
                  type="text"
                  value={config.outroText}
                  onChange={(e) => onUpdateConfig({ outroText: e.target.value })}
                  className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-end gap-4 pb-1">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.showIntro}
                    onChange={(e) => onUpdateConfig({ showIntro: e.target.checked })}
                    className="accent-emerald-500 rounded"
                  />
                  <span>Show Opening Title</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.showOutro}
                    onChange={(e) => onUpdateConfig({ showOutro: e.target.checked })}
                    className="accent-emerald-500 rounded"
                  />
                  <span>Show End Card</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Step 4: Music & 3-Level Customization Engine */}
        {step === 4 && (
          <div className="bg-[#13161D] border border-[#222734] rounded-xl p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-400" />
                <h2 className="text-base font-semibold text-white">Customize Music & Engine</h2>
              </div>

              {/* 3 Customization Levels */}
              <div className="flex items-center gap-1 p-1 bg-[#0B0D11] rounded-lg border border-[#222734]">
                {(
                  [
                    { id: 'quick', label: 'Quick' },
                    { id: 'advanced', label: 'Advanced' },
                    { id: 'professional', label: 'Professional' },
                  ] as Array<{ id: CustomizationLevel; label: string }>
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => onUpdateConfig({ customizationLevel: lvl.id })}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      config.customizationLevel === lvl.id
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Settings (Always visible) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1 flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5" />
                  <span>Background Music</span>
                </label>
                <select
                  value={config.musicTrackId}
                  onChange={(e) => onUpdateConfig({ musicTrackId: e.target.value })}
                  className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="">No Background Music</option>
                  <optgroup label="Built-in Royalty-Free Library">
                    {BUILTIN_MUSIC_TRACKS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} — {m.mood} ({m.bpm} BPM)
                      </option>
                    ))}
                  </optgroup>
                  {audioLibrary.length > 0 && (
                    <optgroup label="Your Imported Audio">
                      {audioLibrary.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Aspect Ratio</label>
                <select
                  value={config.aspectRatio}
                  onChange={(e) => onUpdateConfig({ aspectRatio: e.target.value as AspectRatio })}
                  className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="16:9">16:9 YouTube / Widescreen</option>
                  <option value="9:16">9:16 Reels / Shorts / TikTok</option>
                  <option value="1:1">1:1 Square Feed</option>
                  <option value="4:5">4:5 Instagram Portrait</option>
                  <option value="4:3">4:3 Standard</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Total Video Duration</span>
                <span className="font-mono-tabular text-emerald-400 font-semibold">
                  {config.targetDurationSec}s
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={90}
                step={2}
                value={config.targetDurationSec}
                onChange={(e) => onUpdateConfig({ targetDurationSec: Number(e.target.value) })}
                className="w-full accent-emerald-500"
              />
            </div>

            {/* Advanced & Professional Settings */}
            {(config.customizationLevel === 'advanced' ||
              config.customizationLevel === 'professional') && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#222734]">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Transition Style</label>
                  <select
                    value={config.transition}
                    onChange={(e) =>
                      onUpdateConfig({ transition: e.target.value as TransitionType })
                    }
                    className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="crossfade">Crossfade</option>
                    <option value="slide_left">Slide Left</option>
                    <option value="slide_up">Slide Up</option>
                    <option value="zoom_in">Zoom In</option>
                    <option value="wipe_right">Wipe Right</option>
                    <option value="split_reveal">Split Reveal</option>
                    <option value="film_burn">Film Burn</option>
                    <option value="glitch">Digital Glitch</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Photo Motion</label>
                  <select
                    value={config.motionPreset}
                    onChange={(e) =>
                      onUpdateConfig({ motionPreset: e.target.value as MotionPreset })
                    }
                    className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="ken_burns_in">Ken Burns Zoom In</option>
                    <option value="ken_burns_out">Ken Burns Zoom Out</option>
                    <option value="pan_left">Smooth Pan Left</option>
                    <option value="pan_right">Smooth Pan Right</option>
                    <option value="tilt_up">Tilt Up</option>
                    <option value="orbit_3d">3D Depth Orbit</option>
                    <option value="pulse_beat">Beat Pulse</option>
                    <option value="static">Static Frame</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Color Grade</label>
                  <select
                    value={config.colorPreset}
                    onChange={(e) =>
                      onUpdateConfig({ colorPreset: e.target.value as ColorPresetName })
                    }
                    className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="natural">Natural True Color</option>
                    <option value="teal_orange">Teal & Orange Cinema</option>
                    <option value="warm_vintage">Warm Vintage Film</option>
                    <option value="vibrant_social">Vibrant Social Pop</option>
                    <option value="moody_dark">Moody Dark Slate</option>
                    <option value="monochrome">B&W Documentary</option>
                  </select>
                </div>
              </div>
            )}

            {/* Professional Level Settings */}
            {config.customizationLevel === 'professional' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#222734]">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Visual Overlay FX</label>
                  <select
                    value={config.overlayEffect}
                    onChange={(e) =>
                      onUpdateConfig({ overlayEffect: e.target.value as OverlayKind })
                    }
                    className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="none">None</option>
                    <option value="particles">Floating Particles</option>
                    <option value="light_leak">Anamorphic Light Leak</option>
                    <option value="film_grain">35mm Film Grain</option>
                    <option value="bokeh">Golden Bokeh</option>
                    <option value="vignette_frame">Cinema Letterbox</option>
                    <option value="scanlines">Digital Scanlines</option>
                    <option value="neon_border">Accent Neon Frame</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Image Scaling</label>
                  <select
                    value={config.imageScaleMode}
                    onChange={(e) =>
                      onUpdateConfig({ imageScaleMode: e.target.value as 'cover' | 'contain' })
                    }
                    className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="cover">Fill Frame (Cover)</option>
                    <option value="contain">Fit Whole Image (Contain)</option>
                  </select>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-400 mb-1">
                    <span>Music Volume</span>
                    <span className="font-mono-tabular">{Math.round(config.musicVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={config.musicVolume}
                    onChange={(e) => onUpdateConfig({ musicVolume: Number(e.target.value) })}
                    className="w-full accent-emerald-500"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showWatermark}
                      onChange={(e) => onUpdateConfig({ showWatermark: e.target.checked })}
                      className="accent-emerald-500"
                    />
                    <span>Watermark</span>
                  </label>
                  {config.showWatermark && (
                    <input
                      type="text"
                      value={config.watermarkText}
                      onChange={(e) => onUpdateConfig({ watermarkText: e.target.value })}
                      className="flex-1 bg-[#0B0D11] border border-[#252B3B] rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Primary Automatic Studio Action Bar */}
        <div className="bg-[#13161D] border border-[#222734] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            <span className="text-white font-medium">{selectedVisuals.length} clips</span>
            <span className="mx-1.5">·</span>
            <span className="font-mono-tabular">{config.targetDurationSec}s</span>
            <span className="mx-1.5">·</span>
            <span>{template.name}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenProEditor}
              className="min-h-[42px] px-4 py-2 bg-[#1B202C] hover:bg-[#242B3B] text-slate-200 text-xs font-semibold rounded-lg border border-[#2A3142] whitespace-nowrap shrink-0"
            >
              {t.openInProEditor}
            </button>

            <button
              type="button"
              onClick={() => {
                onCreateVideo();
                onOpenExport();
              }}
              className="min-h-[42px] px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Wand2 className="w-4 h-4" />
              <span>{t.createVideoBtn}</span>
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Right: Real-Time Auto Studio Preview */}
      <div className="lg:col-span-5 lg:sticky lg:top-20 flex flex-col gap-3">
        <VideoPreviewCanvas
          project={project}
          mediaMap={mediaMap}
          currentTime={currentTime}
          isPlaying={isPlaying}
          onTimeChange={onTimeChange}
          onPlayingChange={onPlayingChange}
          onAspectChange={(aspect) => onUpdateConfig({ aspectRatio: aspect })}
        />
      </div>
    </div>
  );
};
