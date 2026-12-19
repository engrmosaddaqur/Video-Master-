import React from 'react';
import {
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Music,
  Smile,
  Star,
  Type,
  Wand2,
} from 'lucide-react';
import { StudioSidebarTab } from './StudioMenuBar';

interface ReferenceStudioSidebarProps {
  activeTab: StudioSidebarTab;
  onSelectTab: (tab: StudioSidebarTab) => void;
}

const SIDEBAR_ITEMS: Array<{
  id: StudioSidebarTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  iconColor: string;
}> = [
  { id: 'media', label: 'Media Library', icon: FolderOpen, iconColor: 'text-sky-300' },
  { id: 'templates', label: 'Templates', icon: LayoutGrid, iconColor: 'text-amber-400' },
  { id: 'effects', label: 'Effects', icon: Star, iconColor: 'text-yellow-400' },
  { id: 'transitions', label: 'Transitions', icon: Wand2, iconColor: 'text-orange-400' },
  { id: 'text', label: 'Text', icon: Type, iconColor: 'text-violet-400' },
  { id: 'audio', label: 'Audio', icon: Music, iconColor: 'text-cyan-400' },
  { id: 'stickers', label: 'Stickers', icon: Smile, iconColor: 'text-amber-300' },
  { id: 'overlays', label: 'Overlays', icon: Layers, iconColor: 'text-blue-400' },
  { id: 'backgrounds', label: 'Backgrounds', icon: ImageIcon, iconColor: 'text-emerald-400' },
];

export const ReferenceStudioSidebar: React.FC<ReferenceStudioSidebarProps> = ({
  activeTab,
  onSelectTab,
}) => {
  return (
    <aside
      aria-label="Studio Asset Categories"
      className="w-full lg:w-[144px] xl:w-[154px] shrink-0 bg-[#0A1326] border border-[#1E3158] rounded-xl p-1.5 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible no-scrollbar"
    >
      {SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            className={`px-2.5 py-2 rounded-lg text-[11px] font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-all text-left ${
              active
                ? 'bg-gradient-to-r from-[#0E6CFF] to-[#1A84FF] text-white shadow-md shadow-blue-600/25'
                : 'text-slate-300 hover:text-white hover:bg-[#132242]'
            }`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : item.iconColor}`} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </aside>
  );
};
