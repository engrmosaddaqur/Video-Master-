import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Cloud,
  CloudOff,
  Globe,
  HelpCircle,
  LogOut,
  Minus,
  Pencil,
  Play,
  Save,
  Settings,
  Square,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AspectRatio } from '../../types/studio';
import { StudioLang, TRANSLATIONS } from '../../i18n/translations';

interface StudioTitleBarProps {
  projectName: string;
  aspectRatio: AspectRatio;
  durationSec: number;
  cloudUserEmail: string | null;
  cloudUserName?: string | null;
  cloudSyncing: boolean;
  cloudStatus: string | null;
  lastSavedNote: string | null;
  renameTrigger: number;
  lang: StudioLang;
  onRenameProject: (nextName: string) => void;
  onSaveProject: () => void;
  onToggleLanguage: () => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onManualCloudSync: () => void;
  onOpenSettings: () => void;
  onGoHome: () => void;
  onToggleNavBar: () => void;
  onOpenShortcuts: () => void;
  onOpenExport: () => void;
}

export const StudioTitleBar: React.FC<StudioTitleBarProps> = ({
  projectName,
  cloudUserEmail,
  cloudUserName,
  cloudSyncing,
  cloudStatus,
  lastSavedNote,
  renameTrigger,
  lang,
  onRenameProject,
  onSaveProject,
  onToggleLanguage,
  onSignInGoogle,
  onSignOutGoogle,
  onManualCloudSync,
  onOpenSettings,
  onGoHome,
  onToggleNavBar,
  onOpenShortcuts,
}) => {
  const t = TRANSLATIONS[lang];
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(projectName);
  const [profileOpen, setProfileOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraftName(projectName);
  }, [projectName]);

  useEffect(() => {
    if (renameTrigger > 0) {
      setDraftName(projectName);
      setEditing(true);
    }
  }, [renameTrigger, projectName]);

  useEffect(() => {
    if (editing) {
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 0);
    }
  }, [editing]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!profileOpen) return;
    const onDown = (e: PointerEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [profileOpen]);

  const commitRename = () => {
    const clean = draftName.trim();
    if (clean && clean !== projectName) {
      onRenameProject(clean);
    } else {
      setDraftName(projectName);
    }
    setEditing(false);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const displayName = cloudUserName || (cloudUserEmail ? cloudUserEmail.split('@')[0] : 'Mosaddaq');

  return (
    <div
      role="banner"
      aria-label="Application Title Bar"
      className="h-10 bg-gradient-to-r from-[#060B18] via-[#091225] to-[#060C1A] border-b border-[#182542] px-3 flex items-center justify-between gap-3 select-none"
    >
      {/* Left: Blue Play Logo + VIDEO MASTER + Italic Tagline */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-2 shrink-0 hover:opacity-95 transition-opacity"
          title="VIDEO MASTER — Home"
        >
          <span className="w-6 h-6 rounded-md bg-gradient-to-br from-[#2B8CFF] to-[#0A5BFF] shadow-md shadow-blue-600/30 flex items-center justify-center shrink-0">
            <Play className="w-3.5 h-3.5 text-white fill-white ml-0.5" />
          </span>
          <span className="text-[15px] font-extrabold tracking-tight leading-none whitespace-nowrap">
            <span className="text-white">VIDEO </span>
            <span className="text-[#2CA0FF]">MASTER</span>
          </span>
        </button>

        <span className="hidden md:inline text-slate-500/70">|</span>

        {editing ? (
          <input
            ref={inputRef}
            type="text"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') {
                setDraftName(projectName);
                setEditing(false);
              }
            }}
            aria-label="Rename project"
            className="h-6 px-2 rounded bg-[#0F1B35] border border-[#2B8CFF] text-xs font-medium text-white outline-none w-52"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            title="Click to rename active project (F2)"
            className="hidden md:inline-flex items-center gap-1.5 text-[11px] italic text-slate-300/90 hover:text-white truncate max-w-[340px]"
          >
            <span>Create Videos. Instantly. Professionally.</span>
            {lastSavedNote && (
              <span className="not-italic text-emerald-400 font-medium">· {lastSavedNote}</span>
            )}
          </button>
        )}
      </div>

      {/* Right: User Profile Dropdown + Window Controls (— □ ✕) */}
      <div className="flex items-center gap-1 shrink-0">
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className="flex items-center gap-1.5 px-2 h-7 rounded-md hover:bg-[#13203E] text-xs text-slate-200 transition-colors"
            title={cloudUserEmail || 'Account & Studio Options'}
          >
            <span className="w-5 h-5 rounded-full bg-[#1C2D52] border border-[#2E4880] flex items-center justify-center shrink-0">
              <UserIcon className="w-3 h-3 text-slate-200" />
            </span>
            <span className="hidden sm:inline font-medium text-[11px] max-w-[110px] truncate">
              {displayName}
            </span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-[calc(100%+4px)] w-56 bg-[#0F1930] border border-[#243963] rounded-lg shadow-2xl py-1.5 z-[90] text-[11px]">
              <div className="px-3 py-1.5 border-b border-[#1E2E52]">
                <div className="font-semibold text-white truncate">{projectName}</div>
                <div className="text-[10px] text-slate-400 truncate">
                  {cloudUserEmail ? `Synced: ${cloudUserEmail}` : 'Local browser workspace'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setEditing(true);
                }}
                className="w-full px-3 py-1.5 text-left text-slate-200 hover:bg-[#1A6DFF]/20 flex items-center gap-2"
              >
                <Pencil className="w-3.5 h-3.5 text-slate-400" />
                <span>Rename Project (F2)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onSaveProject();
                }}
                className="w-full px-3 py-1.5 text-left text-slate-200 hover:bg-[#1A6DFF]/20 flex items-center gap-2"
              >
                <Save className="w-3.5 h-3.5 text-slate-400" />
                <span>Save Project (Ctrl+S)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onToggleLanguage();
                }}
                className="w-full px-3 py-1.5 text-left text-slate-200 hover:bg-[#1A6DFF]/20 flex items-center gap-2"
              >
                <Globe className="w-3.5 h-3.5 text-sky-400" />
                <span>Language: {lang === 'en' ? 'Switch to বাংলা' : 'Switch to English'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onOpenSettings();
                }}
                className="w-full px-3 py-1.5 text-left text-slate-200 hover:bg-[#1A6DFF]/20 flex items-center gap-2"
              >
                <Settings className="w-3.5 h-3.5 text-slate-400" />
                <span>{t.navSettings}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onOpenShortcuts();
                }}
                className="w-full px-3 py-1.5 text-left text-slate-200 hover:bg-[#1A6DFF]/20 flex items-center gap-2"
              >
                <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                <span>Keyboard Shortcuts (?)</span>
              </button>
              <div className="my-1 h-px bg-[#1E2E52]" />
              {cloudUserEmail ? (
                <>
                  <button
                    type="button"
                    disabled={cloudSyncing}
                    onClick={() => {
                      setProfileOpen(false);
                      onManualCloudSync();
                    }}
                    className="w-full px-3 py-1.5 text-left text-emerald-300 hover:bg-[#1A6DFF]/20 flex items-center gap-2"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>{cloudSyncing ? t.syncing : cloudStatus || 'Sync Cloud Now'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onSignOutGoogle();
                    }}
                    className="w-full px-3 py-1.5 text-left text-rose-300 hover:bg-rose-500/15 flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onSignInGoogle();
                  }}
                  className="w-full px-3 py-1.5 text-left text-sky-300 hover:bg-[#1A6DFF]/20 flex items-center gap-2"
                >
                  <CloudOff className="w-3.5 h-3.5" />
                  <span>{t.signInSync}</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="h-4 w-px bg-[#203052] mx-1 hidden sm:block" />

        {/* Desktop Window Controls: Minimize Ribbon / Fullscreen / Home */}
        <button
          type="button"
          onClick={onToggleNavBar}
          title="Toggle Navigation Ribbon"
          className="hidden sm:flex w-8 h-7 items-center justify-center rounded hover:bg-[#162444] text-slate-300 hover:text-white transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Restore Window (F11)' : 'Maximize / Fullscreen (F11)'}
          className="hidden sm:flex w-8 h-7 items-center justify-center rounded hover:bg-[#162444] text-slate-300 hover:text-white transition-colors"
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={onGoHome}
          title="Return to Home Workspace"
          className="hidden sm:flex w-8 h-7 items-center justify-center rounded hover:bg-rose-600/80 text-slate-300 hover:text-white transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
