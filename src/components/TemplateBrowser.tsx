import React, { useMemo, useState } from 'react';
import {
  Check,
  Film,
  Image as ImageIcon,
  Play,
  Search,
  Sparkles,
} from 'lucide-react';
import { SocialPlatform, TemplateCategory, VideoTemplate } from '../types/studio';
import { TEMPLATE_CATEGORY_META, TEMPLATE_LIBRARY } from '../data/templates';

interface TemplateBrowserProps {
  selectedTemplateId: string;
  onSelectTemplate: (template: VideoTemplate) => void;
}

export const TemplateBrowser: React.FC<TemplateBrowserProps> = ({
  selectedTemplateId,
  onSelectTemplate,
}) => {
  const [category, setCategory] = useState<TemplateCategory | 'all'>('all');
  const [socialPlatform, setSocialPlatform] = useState<SocialPlatform | 'All'>('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TEMPLATE_LIBRARY.filter((t) => {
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
  }, [category, socialPlatform, query]);

  return (
    <div className="flex flex-col gap-5">
      {/* Header & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Professional Template Library
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {TEMPLATE_LIBRARY.length} production-ready compositions across 6 categories
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search templates..."
            className="w-full bg-[#13161D] border border-[#252B3B] rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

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
          All ({TEMPLATE_LIBRARY.length})
        </button>

        {TEMPLATE_CATEGORY_META.map((cat) => {
          const count = TEMPLATE_LIBRARY.filter((t) => t.category === cat.id).length;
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
