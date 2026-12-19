import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Film,
  Image as ImageIcon,
  Play,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { SocialPlatform, TemplateCategory, VideoTemplate } from '../types/studio';
import {
  MOTION_CATALOG,
  OVERLAY_FX_CATALOG,
  TEMPLATE_CATEGORY_META,
  TEMPLATE_LIBRARY,
  TRANSITION_CATALOG,
} from '../data/templates';
import { StudioLang, TRANSLATIONS } from '../i18n/translations';

interface TemplateBrowserProps {
  selectedTemplateId: string;
  customTemplates: VideoTemplate[];
  lang?: StudioLang;
  onSelectTemplate: (template: VideoTemplate) => void;
  onImportTemplatePack: (templates: VideoTemplate[]) => void;
  onDeleteCustomTemplate?: (templateId: string) => void;
}

export const TemplateBrowser: React.FC<TemplateBrowserProps> = ({
  selectedTemplateId,
  customTemplates,
  lang = 'en',
  onSelectTemplate,
  onImportTemplatePack,
  onDeleteCustomTemplate,
}) => {
  const t = TRANSLATIONS[lang];
  const [category, setCategory] = useState<TemplateCategory | 'all'>('all');
  const [socialPlatform, setSocialPlatform] = useState<SocialPlatform | 'All'>('All');
  const [query, setQuery] = useState('');
  const [packStatus, setPackStatus] = useState<string | null>(null);
  const packInputRef = useRef<HTMLInputElement | null>(null);

  const allTemplates = useMemo(
    () => [...customTemplates, ...TEMPLATE_LIBRARY],
    [customTemplates]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allTemplates.filter((t) => {
      if (category !== 'all' && t.category !== category) return false;
      if (category === 'social' && socialPlatform !== 'All' && t.platform !== socialPlatform) {
        return false;
      }
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.subCategory.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [allTemplates, category, socialPlatform, query]);

  const handleExportStarterPack = () => {
    const pack = {
      packName: 'VIDEO MASTER Custom Template Pack v1',
      version: '1.0.0',
      templates: TEMPLATE_LIBRARY.slice(0, 6),
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'video_master_pack.vmpack.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePackUpload = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed?.templates;
      if (!Array.isArray(list) || list.length === 0) {
        setPackStatus('Invalid .vmpack.json format.');
        return;
      }
      const valid = list.filter((t) => t && t.id && t.name && t.category) as VideoTemplate[];
      const stamped = valid.map((t) => ({
        ...t,
        id: `pack_${t.id}_${Date.now()}`,
        subCategory: `${t.subCategory || 'Pack'} (Imported)`,
      }));
      onImportTemplatePack(stamped);
      setPackStatus(`Imported ${stamped.length} templates from ${file.name}.`);
    } catch {
      setPackStatus('Could not parse template pack JSON.');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            {t.templatesTitle}
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {allTemplates.length} {t.templatesSubtitleSuffix}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchTemplatesPlaceholder}
              className="w-full bg-[#13161D] border border-[#252B3B] rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="button"
            onClick={() => packInputRef.current?.click()}
            className="px-3 py-2 bg-[#13161D] hover:bg-[#1D222E] text-slate-200 text-xs font-medium rounded-lg border border-[#252B3B] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-400" />
            <span>{t.importPackBtn}</span>
          </button>
          <button
            type="button"
            onClick={handleExportStarterPack}
            className="px-3 py-2 bg-[#13161D] hover:bg-[#1D222E] text-slate-200 text-xs font-medium rounded-lg border border-[#252B3B] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.exportPackBtn}</span>
          </button>
          <input
            ref={packInputRef}
            type="file"
            accept=".json,.vmpack.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handlePackUpload(f);
            }}
          />
        </div>
      </div>

      {packStatus && (
        <div className="px-3.5 py-2 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-xs text-emerald-300 flex items-center justify-between">
          <span>{packStatus}</span>
          <button type="button" onClick={() => setPackStatus(null)} className="text-slate-400 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCategory('all')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            category === 'all'
              ? 'bg-emerald-500 text-slate-950 font-semibold'
              : 'bg-[#13161D] text-slate-300 border border-[#222734] hover:text-white'
          }`}
        >
          All ({allTemplates.length})
        </button>

        {TEMPLATE_CATEGORY_META.map((cat) => {
          const count = allTemplates.filter((t) => t.category === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === cat.id
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'bg-[#13161D] text-slate-300 border border-[#222734] hover:text-white'
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Social Sub-filter when Social category is selected */}
      {category === 'social' && (
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(['All', 'YouTube', 'Facebook', 'Instagram', 'TikTok'] as const).map((plat) => (
            <button
              key={plat}
              type="button"
              onClick={() => setSocialPlatform(plat)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                socialPlatform === plat
                  ? 'bg-[#22293A] text-emerald-400 border border-emerald-500/40'
                  : 'bg-[#0E1117] text-slate-400 border border-[#1E2430] hover:text-white'
              }`}
            >
              {plat}
            </button>
          ))}
        </div>
      )}

      {/* Template Grid */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center bg-[#13161D] border border-[#222734] rounded-xl">
          <Sparkles className="w-7 h-7 text-slate-500 mx-auto mb-2" />
          <div className="text-sm font-medium text-white">No templates match &ldquo;{query}&rdquo;</div>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('all');
            }}
            className="mt-3 px-4 py-2 text-xs font-medium bg-[#1D2330] text-emerald-400 rounded-lg hover:bg-[#252C3D]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((tpl) => {
            const isSelected = tpl.id === selectedTemplateId;
            const isCustom = customTemplates.some((ct) => ct.id === tpl.id);
            const transLabel = TRANSITION_CATALOG.find((x) => x.id === tpl.transition)?.label || tpl.transition;
            const fxLabel = OVERLAY_FX_CATALOG.find((x) => x.id === tpl.overlayEffect)?.label || tpl.overlayEffect;
            const motionLabel = MOTION_CATALOG.find((x) => x.id === tpl.motionPreset)?.label || tpl.motionPreset;
            return (
              <div
                key={tpl.id}
                className={`group bg-[#13161D] border rounded-xl overflow-hidden flex flex-col transition-colors ${
                  isSelected
                    ? 'border-emerald-500'
                    : 'border-[#222734] hover:border-[#343C50]'
                }`}
              >
                <div className="relative aspect-video bg-[#0B0D11] overflow-hidden">
                  <img
                    src={tpl.previewImage}
                    alt={tpl.name}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

                  {isCustom && onDeleteCustomTemplate && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCustomTemplate(tpl.id);
                      }}
                      title={t.deleteTemplateBtn ?? 'Delete Custom Template'}
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/70 hover:bg-rose-600 text-rose-300 hover:text-white transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
                        <span>{tpl.subCategory}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{tpl.defaultAspectRatio}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{tpl.defaultDurationSec}s</span>
                      </div>
                      <h3 className="text-sm font-semibold text-white truncate mt-0.5">
                        {tpl.name}
                      </h3>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {tpl.description}
                  </p>

                  {/* Distinct CapCut-style Effect / Transition / Motion metadata line */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-medium text-slate-300">
                    <span className="text-emerald-400">{transLabel}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-amber-300">{fxLabel}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-sky-300">{motionLabel}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1D222E]">
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono-tabular">
                      {tpl.supportsPhotos && (
                        <span className="flex items-center gap-1">
                          <ImageIcon className="w-3 h-3" />
                          {tpl.recommendedMediaCount}
                        </span>
                      )}
                      {tpl.supportsVideos && (
                        <span className="flex items-center gap-1">
                          <Film className="w-3 h-3" />
                          Clips
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectTemplate(tpl)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                        isSelected
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-[#1D2330] text-white hover:bg-emerald-500 hover:text-slate-950'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Selected</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" />
                          <span>Use Template</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
