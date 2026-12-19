import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Cake,
  ChevronRight,
  Clapperboard,
  Film,
  GraduationCap,
  Heart,
  Image as ImageIcon,
  LayoutGrid,
  Plane,
  Play,
  Plus,
  Search,
  Share2,
  Upload,
} from 'lucide-react';
import { MediaItem, ProjectData, TemplateCategory, VideoTemplate } from '../../types/studio';
import { TEMPLATE_LIBRARY } from '../../data/templates';

export const BACKGROUND_PRESETS = [
  { id: 'bg_midnight', label: 'Midnight Navy', color: '#0A1633' },
  { id: 'bg_ocean', label: 'Royal Ocean', color: '#0E4C92' },
  { id: 'bg_violet', label: 'Aurora Violet', color: '#4C1D95' },
  { id: 'bg_emerald', label: 'Emerald Studio', color: '#065F46' },
  { id: 'bg_crimson', label: 'Cinema Crimson', color: '#7F1D1D' },
  { id: 'bg_amber', label: 'Golden Sunset', color: '#B45309' },
  { id: 'bg_obsidian', label: 'Pure Obsidian', color: '#09090B' },
  { id: 'bg_clean', label: 'Studio White', color: '#F1F5F9' },
];

interface ReferenceMediaHomePanelProps {
  mediaLibrary: MediaItem[];
  recentProjects: ProjectData[];
  onQuickCreate: (preset: 'slideshow' | 'montage' | 'social') => void;
  onApplyTemplate: (tpl: VideoTemplate) => void;
  onOpenTemplatesPage: () => void;
  onOpenProjectsPage: () => void;
  onOpenProject: (proj: ProjectData) => void;
  onNewProject: () => void;
  onTriggerImport: () => void;
  onAddMediaToTimeline: (media: MediaItem) => void;
}

export const ReferenceMediaHomePanel: React.FC<ReferenceMediaHomePanelProps> = ({
  mediaLibrary,
  recentProjects,
  onQuickCreate,
  onApplyTemplate,
  onOpenTemplatesPage,
  onOpenProjectsPage,
  onOpenProject,
  onNewProject,
  onTriggerImport,
  onAddMediaToTimeline,
}) => {
  const recommended = TEMPLATE_LIBRARY.slice(0, 3);
  const shownProjects = recentProjects.slice(0, 3);

  return (
    <div className="flex flex-col gap-3">
      {/* Quick Create (3 vivid tiles matching Screenshot 1) */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-bold text-white">Quick Create</span>
          <button
            type="button"
            onClick={onOpenTemplatesPage}
            className="text-[10px] text-[#3B9EFF] hover:text-white flex items-center gap-0.5"
          >
            <span>See All</span>
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onQuickCreate('slideshow')}
            className="rounded-lg p-2 bg-gradient-to-br from-[#1C92FF] to-[#0A5CE8] hover:brightness-110 transition-all text-white flex flex-col items-center justify-center gap-1 min-h-[72px] shadow-md shadow-blue-600/20"
          >
            <ImageIcon className="w-5 h-5" />
            <span className="text-[10px] font-bold leading-tight text-center">
              Photo
              <br />
              Slideshow
            </span>
          </button>
          <button
            type="button"
            onClick={() => onQuickCreate('montage')}
            className="rounded-lg p-2 bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9] hover:brightness-110 transition-all text-white flex flex-col items-center justify-center gap-1 min-h-[72px] shadow-md shadow-violet-700/20"
          >
            <Clapperboard className="w-5 h-5" />
            <span className="text-[10px] font-bold leading-tight text-center">
              Video
              <br />
              Montage
            </span>
          </button>
          <button
            type="button"
            onClick={() => onQuickCreate('social')}
            className="rounded-lg p-2 bg-gradient-to-br from-[#22C55E] to-[#15803D] hover:brightness-110 transition-all text-white flex flex-col items-center justify-center gap-1 min-h-[72px] shadow-md shadow-emerald-700/20"
          >
            <Share2 className="w-5 h-5" />
            <span className="text-[10px] font-bold leading-tight text-center">
              Social Media
              <br />
              Video
            </span>
          </button>
        </div>
      </div>

      {/* Recommended Templates */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-bold text-white">Recommended Templates</span>
          <button
            type="button"
            onClick={onOpenTemplatesPage}
            className="text-[10px] text-[#3B9EFF] hover:text-white flex items-center gap-0.5"
          >
            <span>See All</span>
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {recommended.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onApplyTemplate(tpl)}
              title={`Apply template: ${tpl.name}`}
              className="group relative rounded-lg overflow-hidden border border-[#1E3158] hover:border-[#2CA0FF] bg-[#0B152A] text-left transition-colors"
            >
              <div
                className="h-14 relative flex items-center justify-center overflow-hidden"
                style={{
                  background: `linear-gradient(135deg, ${tpl.bgColor}, ${tpl.accentColor})`,
                }}
              >
                {tpl.previewImage && (
                  <img
                    src={tpl.previewImage}
                    alt={tpl.name}
                    className="absolute inset-0 w-full h-full object-cover opacity-80"
                  />
                )}
                <span className="relative z-10 w-6 h-6 rounded-full bg-black/50 text-white flex items-center justify-center group-hover:bg-[#0E6CFF] transition-colors">
                  <Play className="w-3 h-3 fill-white ml-0.5" />
                </span>
              </div>
              <div className="p-1">
                <div className="text-[9px] font-semibold text-slate-200 truncate">{tpl.name}</div>
                <div className="text-[8px] font-mono-tabular text-slate-400">
                  00:{String(Math.round(tpl.defaultDurationSec)).padStart(2, '0')}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Recent Projects */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-bold text-white">Recent Projects</span>
          <button
            type="button"
            onClick={onOpenProjectsPage}
            className="text-[10px] text-[#3B9EFF] hover:text-white flex items-center gap-0.5"
          >
            <span>See All</span>
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {shownProjects.map((proj) => (
            <button
              key={proj.id}
              type="button"
              onClick={() => onOpenProject(proj)}
              title={proj.name}
              className="h-11 rounded-md overflow-hidden border border-[#1E3158] hover:border-[#2CA0FF] bg-[#102040] relative flex items-center justify-center"
            >
              {proj.thumbnailDataUrl ? (
                <img src={proj.thumbnailDataUrl} alt={proj.name} className="w-full h-full object-cover" />
              ) : (
                <Film className="w-4 h-4 text-sky-400/70" />
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={onNewProject}
            title="Create New Project"
            className="h-11 rounded-md border border-dashed border-[#2C477D] hover:border-[#2CA0FF] bg-[#0B152A] hover:bg-[#112244] text-slate-300 hover:text-white flex items-center justify-center transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Local Media Import & Bin */}
      <div className="pt-2 border-t border-[#18294A]">
        <button
          type="button"
          onClick={onTriggerImport}
          className="w-full py-1.5 rounded-lg bg-[#0E6CFF] hover:bg-[#1D7AFF] text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 mb-2 transition-colors"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Import Media</span>
        </button>
        <div className="grid grid-cols-3 gap-1.5">
          {mediaLibrary.slice(0, 6).map((item) => (
            <button
              key={item.id}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/vm-media-id', item.id);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => onAddMediaToTimeline(item)}
              title={`Click or drag onto timeline: ${item.name}`}
              className="group relative h-12 rounded-md overflow-hidden border border-[#1E3158] hover:border-[#2CA0FF] bg-[#081022]"
            >
              {item.thumbnailUrl ? (
                <img src={item.thumbnailUrl} alt={item.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[9px] text-slate-400">
                  {item.type}
                </div>
              )}
              <span className="absolute bottom-0 inset-x-0 bg-black/65 px-1 text-[8px] text-white truncate">
                {item.name}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

interface ReferenceTemplatesGridPanelProps {
  onApplyTemplate: (tpl: VideoTemplate) => void;
  onOpenAllTemplates: () => void;
}

const CATEGORY_TILES: Array<{
  label: string;
  cat: TemplateCategory | 'all';
  query?: string;
  icon: React.FC<{ className?: string }>;
  gradient: string;
}> = [
  { label: 'Photo Slideshow', cat: 'slideshow', icon: ImageIcon, gradient: 'from-[#1C92FF] to-[#0A5CE8]' },
  { label: 'Cinematic', cat: 'cinematic', icon: Film, gradient: 'from-[#8B5CF6] to-[#6D28D9]' },
  { label: 'Social Media', cat: 'social', icon: Share2, gradient: 'from-[#22C55E] to-[#15803D]' },
  { label: 'Business', cat: 'business', icon: Briefcase, gradient: 'from-[#F59E0B] to-[#C2410C]' },
  { label: 'Travel', cat: 'montage', query: 'travel', icon: Plane, gradient: 'from-[#0EA5E9] to-[#0369A1]' },
  { label: 'Wedding', cat: 'slideshow', query: 'wedding', icon: Heart, gradient: 'from-[#EC4899] to-[#BE185D]' },
  { label: 'Birthday', cat: 'fx', query: 'birthday', icon: Cake, gradient: 'from-[#F97316] to-[#C2410C]' },
  { label: 'Education', cat: 'business', query: 'edu', icon: GraduationCap, gradient: 'from-[#22C55E] to-[#14532D]' },
  { label: 'More', cat: 'all', icon: LayoutGrid, gradient: 'from-[#334155] to-[#1E293B]' },
];

export const ReferenceTemplatesGridPanel: React.FC<ReferenceTemplatesGridPanelProps> = ({
  onApplyTemplate,
  onOpenAllTemplates,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TEMPLATE_LIBRARY.filter((tpl) => {
      const catOk = category === 'all' || tpl.category === category;
      const qOk =
        !q ||
        tpl.name.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.subCategory.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q);
      return catOk && qOk;
    }).slice(0, 6);
  }, [search, category]);

  return (
    <div className="flex flex-col gap-2.5">
      {/* Search + Category Dropdown (Screenshot 2) */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Templates..."
            className="w-full h-7 pl-2 pr-7 rounded-md bg-[#091224] border border-[#22355C] text-[11px] text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2CA0FF]"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
        <select
          aria-label="Template Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-7 px-1.5 rounded-md bg-[#091224] border border-[#22355C] text-[10px] text-slate-200 focus:outline-none focus:border-[#2CA0FF]"
        >
          <option value="all">All Categories</option>
          <option value="slideshow">Slideshow</option>
          <option value="cinematic">Cinematic</option>
          <option value="social">Social</option>
          <option value="business">Business</option>
          <option value="montage">Montage</option>
          <option value="fx">FX & Viral</option>
        </select>
      </div>

      {/* 3x3 Vivid Category Tile Grid (Screenshot 2) */}
      <div className="grid grid-cols-3 gap-1.5">
        {CATEGORY_TILES.map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={tile.label}
              type="button"
              onClick={() => {
                if (tile.label === 'More') {
                  onOpenAllTemplates();
                  return;
                }
                setCategory(tile.cat);
                setSearch(tile.query || '');
              }}
              className={`h-16 rounded-lg bg-gradient-to-br ${tile.gradient} hover:brightness-110 transition-all text-white flex flex-col items-center justify-center gap-1 shadow-md px-1`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[9px] font-bold leading-tight text-center">{tile.label}</span>
            </button>
          );
        })}
      </div>

      {/* Filtered / Recommended Templates */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-bold text-white">Recommended Templates</span>
          <button
            type="button"
            onClick={onOpenAllTemplates}
            className="text-[10px] text-[#3B9EFF] hover:text-white flex items-center gap-0.5"
          >
            <span>See All</span>
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {filtered.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onApplyTemplate(tpl)}
              title={`Apply: ${tpl.name}`}
              className="group rounded-md overflow-hidden border border-[#1E3158] hover:border-[#2CA0FF] bg-[#091326] text-left"
            >
              <div
                className="h-12 flex items-center justify-center relative overflow-hidden"
                style={{
                  background: `linear-gradient(135deg, ${tpl.bgColor}, ${tpl.accentColor})`,
                }}
              >
                {tpl.previewImage && (
                  <img
                    src={tpl.previewImage}
                    alt={tpl.name}
                    className="absolute inset-0 w-full h-full object-cover opacity-80"
                  />
                )}
                <span className="relative z-10 w-5 h-5 rounded-full bg-black/50 text-white flex items-center justify-center group-hover:bg-[#0E6CFF]">
                  <Play className="w-2.5 h-2.5 fill-white ml-0.5" />
                </span>
              </div>
              <div className="p-1 text-[9px] font-medium text-slate-200 truncate">{tpl.name}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
