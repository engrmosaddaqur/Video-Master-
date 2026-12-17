export type StudioLang = 'en' | 'bn';

export interface StudioStrings {
  navHome: string;
  navAuto: string;
  navTemplates: string;
  navEditor: string;
  navAI: string;
  navAudio: string;
  navMedia: string;
  navProjects: string;
  navSettings: string;
  exportBtn: string;
  signInSync: string;
  cloudReady: string;
  syncing: string;
  quickCreate: string;
  proEditor: string;
  aiDirector: string;
}

export const TRANSLATIONS: Record<StudioLang, StudioStrings> = {
  en: {
    navHome: 'Home',
    navAuto: 'Auto Studio',
    navTemplates: 'Templates',
    navEditor: 'Pro Editor',
    navAI: 'AI Director',
    navAudio: 'Audio Studio',
    navMedia: 'Media Library',
    navProjects: 'Projects',
    navSettings: 'Settings & CI',
    exportBtn: 'Export',
    signInSync: 'Sign In Sync',
    cloudReady: 'Cloud Ready',
    syncing: 'Syncing...',
    quickCreate: 'Quick Create Video',
    proEditor: 'Pro Timeline Editor',
    aiDirector: 'AI Video Director',
  },
  bn: {
    navHome: 'হোম',
    navAuto: 'অটো স্টুডিও',
    navTemplates: 'টেমপ্লেট',
    navEditor: 'প্রো এডিটর',
    navAI: 'এআই ডিরেক্টর',
    navAudio: 'অডিও স্টুডিও',
    navMedia: 'মিডিয়া লাইব্রেরি',
    navProjects: 'প্রজেক্টস',
    navSettings: 'সেটিংস ও ব্র্যান্ড',
    exportBtn: 'এক্সপোর্ট',
    signInSync: 'ক্লাউড সাইন ইন',
    cloudReady: 'ক্লাউড প্রস্তুত',
    syncing: 'সিঙ্ক হচ্ছে...',
    quickCreate: 'দ্রুত ভিডিও তৈরি করুন',
    proEditor: 'প্রো টাইমলাইন এডিটর',
    aiDirector: 'এআই ভিডিও ডিরেক্টর',
  },
};
