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

  // Home Hero & Sections
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  builtInTemplatesLabel: string;
  exportRangeLabel: string;
  recentProjects: string;
  manageAll: string;
  viewAll: string;
  recommendedTemplates: string;
  trendingStyles: string;
  photoSlideshow: string;
  socialMediaVideos: string;
  cinematicVideos: string;

  // Auto Studio
  stepTemplate: string;
  stepMedia: string;
  stepText: string;
  stepMusic: string;
  chooseCategoryTemplate: string;
  nextMedia: string;
  createVideoBtn: string;
  openInProEditor: string;

  // Media Library
  mediaLibraryTitle: string;
  mediaLibrarySubtitle: string;
  importMediaBtn: string;
  captureBtn: string;
  filterAll: string;
  filterPhotos: string;
  filterVideos: string;
  filterAudio: string;
  filterFavorites: string;

  // Projects Manager
  projectsTitle: string;
  projectsCloudSubtitle: string;
  projectsLocalSubtitle: string;
  syncCloudBtn: string;
  connectCloudBtn: string;
  openProjectFileBtn: string;
  newProjectBtn: string;
  openBtn: string;
  renameBtn: string;

  // Export Modal
  exportModalTitle: string;
  exportSettingsTab: string;
  exportHistoryTab: string;
  renderAndExportBtn: string;
  batchExportBtn: string;
  closeBtn: string;
  cancelExportBtn: string;
  webcodecsLabel: string;
  webcodecsHint: string;
  turboRenderLabel: string;
  smartReframeBatchLabel: string;
  smartReframeBatchHint: string;

  // AI Assistant
  aiTitle: string;
  aiSubtitle: string;
  aiPlannerHeading: string;
  generatePlanBtn: string;
  planningBtn: string;
  applyToStudioBtn: string;
  scriptStudioHeading: string;
  generateScriptBtn: string;

  // Settings
  settingsTitle: string;
  brandKitsHeading: string;
  saveKitBtn: string;

  // Template Browser
  templatesTitle: string;
  templatesSubtitleSuffix: string;
  searchTemplatesPlaceholder: string;
  importPackBtn: string;
  exportPackBtn: string;

  // Audio Studio
  audioTitle: string;
  audioSubtitle: string;
  importAudioBtn: string;

  // Pro Editor Toolbar
  editorSplit: string;
  editorRazor: string;
  editorDuplicate: string;
  editorDelete: string;
  editorRippleDelete: string;
  editorExtractAudio: string;
  editorBeatSync: string;
  editorAutoFocus: string;
  editorFreeze: string;
  editorAddMarker: string;
  editorExportBtn: string;
  editorMissingMedia: string;
  editorRelinkFiles: string;
  deleteTemplateBtn: string;

  // Auto Studio Steps 2-4
  importFilesBtn: string;
  dragDropHint: string;
  sequenceOrderLabel: string;
  clearSelectionBtn: string;
  titleTypographyHeading: string;
  bgMusicLabel: string;
  aspectRatioLabel: string;
  totalDurationLabel: string;

  // NLE Menu Bar, Workspaces & Status Bar
  menuFile: string;
  menuEdit: string;
  menuSequence: string;
  menuClip: string;
  menuMarkers: string;
  menuView: string;
  menuWindow: string;
  menuHelp: string;
  wsEditing: string;
  wsColor: string;
  wsAudio: string;
  wsTitles: string;
  statusTool: string;
  statusSnap: string;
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

    heroEyebrow: 'VIDEO MASTER · Automatic & Professional Studio',
    heroTitle: 'Create Videos. Instantly. Professionally.',
    heroSubtitle:
      'Choose from customizable video templates, drop in photos or clips, pair royalty-free music and English or Bengali typography, and export real MP4 video files.',
    builtInTemplatesLabel: 'Built-In Templates',
    exportRangeLabel: '480p – 4K Export',
    recentProjects: 'Recent Projects',
    manageAll: 'Manage all',
    viewAll: 'View all',
    recommendedTemplates: 'Recommended Templates',
    trendingStyles: 'Trending Video Styles',
    photoSlideshow: 'Photo Slideshow',
    socialMediaVideos: 'Social Media Videos',
    cinematicVideos: 'Cinematic Videos',

    stepTemplate: '1. Template',
    stepMedia: '2. Media',
    stepText: '3. Text & Fonts',
    stepMusic: '4. Music & Style',
    chooseCategoryTemplate: 'Choose Category & Template',
    nextMedia: 'Next: Media',
    createVideoBtn: 'CREATE VIDEO',
    openInProEditor: 'Open in Pro Editor',

    mediaLibraryTitle: 'Media Library',
    mediaLibrarySubtitle:
      'Import JPG, PNG, WEBP, MP4, MOV, WEBM, MP3, WAV, AAC, M4A, and OGG assets locally',
    importMediaBtn: 'Import Media',
    captureBtn: 'Capture',
    filterAll: 'All',
    filterPhotos: 'Photos',
    filterVideos: 'Videos',
    filterAudio: 'Audio',
    filterFavorites: 'Favorites',

    projectsTitle: 'Projects & Cloud Sync',
    projectsCloudSubtitle: 'Synced with Firestore & local IndexedDB',
    projectsLocalSubtitle: 'Save locally or sign in with Google to sync projects across Android & Windows',
    syncCloudBtn: 'Sync Cloud',
    connectCloudBtn: 'Connect Cloud Sync',
    openProjectFileBtn: 'Open .vmproj.json',
    newProjectBtn: 'New Project',
    openBtn: 'Open',
    renameBtn: 'Rename',

    exportModalTitle: 'Export Video',
    exportSettingsTab: 'Export Settings',
    exportHistoryTab: 'History',
    renderAndExportBtn: 'Render & Export',
    batchExportBtn: 'Batch 16:9 + 9:16 + 1:1',
    closeBtn: 'Close',
    cancelExportBtn: 'Cancel Export',
    webcodecsLabel: 'Client Hardware WebCodecs (MP4 Offline)',
    webcodecsHint: 'GPU H.264/AAC encoding directly in browser with zero server upload',
    turboRenderLabel: 'Turbo Offline Render (Faster than real-time)',
    smartReframeBatchLabel: 'Smart Auto-Reframe (Subject Centered)',
    smartReframeBatchHint: 'Centers detected/configured subject coordinates across 9:16 and 1:1 batch renders',

    aiTitle: 'AI Video Director & Script Studio',
    aiSubtitle:
      'Describe your video idea in plain language — AI plans templates, pacing, music, storyboards, and captions',
    aiPlannerHeading: 'AI Automatic Video Planner',
    generatePlanBtn: 'Generate Video Plan',
    planningBtn: 'Planning Video...',
    applyToStudioBtn: 'Apply to Studio',
    scriptStudioHeading: 'Script, Captions & Hashtag Studio',
    generateScriptBtn: 'Generate Script & Subtitles',

    settingsTitle: 'Studio Settings & Cross-Platform Packaging',
    brandKitsHeading: 'Creator Brand Kits',
    saveKitBtn: '+ Save Kit',

    templatesTitle: 'Professional Template Library',
    templatesSubtitleSuffix: 'production-ready compositions across 6 categories',
    searchTemplatesPlaceholder: 'Search templates...',
    importPackBtn: 'Import Pack',
    exportPackBtn: 'Export Pack',

    audioTitle: 'Audio Studio, AI Voice-Over & Beat-Sync',
    audioSubtitle:
      'Audition scores, snap clips to music beats, generate AI narration, transcribe auto-subtitles, or record mic voice-overs',
    importAudioBtn: 'Import Music / Audio',

    editorSplit: 'Split',
    editorRazor: 'Razor',
    editorDuplicate: 'Duplicate',
    editorDelete: 'Delete',
    editorRippleDelete: 'Ripple',
    editorExtractAudio: 'Extract Audio',
    editorBeatSync: 'Beat-Sync',
    editorAutoFocus: 'Auto Focus',
    editorFreeze: 'Freeze',
    editorAddMarker: 'Marker',
    editorExportBtn: 'Export Video',
    editorMissingMedia: 'Missing local media for',
    editorRelinkFiles: 'Relink Files',
    deleteTemplateBtn: 'Delete Custom Template',

    importFilesBtn: 'Import Files',
    dragDropHint: 'Drag & drop JPG, PNG, WEBP, MP4, MOV, or WEBM files here, or click to browse',
    sequenceOrderLabel: 'Sequence Order',
    clearSelectionBtn: 'Clear Selection',
    titleTypographyHeading: 'Title, Subtitle & Typography',
    bgMusicLabel: 'Background Music',
    aspectRatioLabel: 'Aspect Ratio',
    totalDurationLabel: 'Total Video Duration',

    menuFile: 'File',
    menuEdit: 'Edit',
    menuSequence: 'Sequence',
    menuClip: 'Clip',
    menuMarkers: 'Markers',
    menuView: 'View',
    menuWindow: 'Window',
    menuHelp: 'Help',
    wsEditing: 'Editing',
    wsColor: 'Color',
    wsAudio: 'Audio',
    wsTitles: 'Titles',
    statusTool: 'Tool',
    statusSnap: 'Snap',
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

    heroEyebrow: 'VIDEO MASTER · অটোমেটিক ও প্রফেশনাল স্টুডিও',
    heroTitle: 'ভিডিও তৈরি করুন। মুহূর্তেই। পেশাদারভাবে।',
    heroSubtitle:
      'কাস্টমাইজযোগ্য টেমপ্লেট বেছে নিন, ছবি বা ভিডিও ক্লিপ যোগ করুন, রয়্যালটি-ফ্রি মিউজিক ও বাংলা/ইংরেজি টাইপোগ্রাফি যুক্ত করে আসল MP4 ভিডিও এক্সপোর্ট করুন।',
    builtInTemplatesLabel: 'বিল্ট-ইন টেমপ্লেট',
    exportRangeLabel: '480p – 4K এক্সপোর্ট',
    recentProjects: 'সাম্প্রতিক প্রজেক্ট',
    manageAll: 'সব দেখুন',
    viewAll: 'সব দেখুন',
    recommendedTemplates: 'প্রস্তাবিত টেমপ্লেট',
    trendingStyles: 'ট্রেন্ডিং ভিডিও স্টাইল',
    photoSlideshow: 'ফটো স্লাইডশো',
    socialMediaVideos: 'সোশ্যাল মিডিয়া ভিডিও',
    cinematicVideos: 'সিনেম্যাটিক ভিডিও',

    stepTemplate: '১. টেমপ্লেট',
    stepMedia: '২. মিডিয়া',
    stepText: '৩. টেক্সট ও ফন্ট',
    stepMusic: '৪. মিউজিক ও স্টাইল',
    chooseCategoryTemplate: 'ক্যাটাগরি ও টেমপ্লেট নির্বাচন করুন',
    nextMedia: 'পরবর্তী: মিডিয়া',
    createVideoBtn: 'ভিডিও তৈরি করুন',
    openInProEditor: 'প্রো এডিটরে খুলুন',

    mediaLibraryTitle: 'মিডিয়া লাইব্রেরি',
    mediaLibrarySubtitle:
      'JPG, PNG, WEBP, MP4, MOV, WEBM, MP3, WAV, AAC, M4A ও OGG ফাইল লোকালে ইম্পোর্ট করুন',
    importMediaBtn: 'মিডিয়া যোগ করুন',
    captureBtn: 'ক্যামেরা',
    filterAll: 'সবগুলো',
    filterPhotos: 'ছবি',
    filterVideos: 'ভিডিও',
    filterAudio: 'অডিও',
    filterFavorites: 'পছন্দের',

    projectsTitle: 'প্রজেক্ট ও ক্লাউড সিঙ্ক',
    projectsCloudSubtitle: 'Firestore ও লোকাল IndexedDB-তে সিঙ্ক করা আছে',
    projectsLocalSubtitle: 'লোকালে সেভ করুন অথবা Android ও Windows-এ সিঙ্ক করতে Google সাইন ইন করুন',
    syncCloudBtn: 'ক্লাউড সিঙ্ক',
    connectCloudBtn: 'ক্লাউড সিঙ্ক যুক্ত করুন',
    openProjectFileBtn: '.vmproj.json খুলুন',
    newProjectBtn: 'নতুন প্রজেক্ট',
    openBtn: 'খুলুন',
    renameBtn: 'নাম পরিবর্তন',

    exportModalTitle: 'ভিডিও এক্সপোর্ট',
    exportSettingsTab: 'এক্সপোর্ট সেটিংস',
    exportHistoryTab: 'ইতিহাস',
    renderAndExportBtn: 'রেন্ডার ও এক্সপোর্ট',
    batchExportBtn: 'ব্যাচ 16:9 + 9:16 + 1:1',
    closeBtn: 'বন্ধ করুন',
    cancelExportBtn: 'বাতিল করুন',
    webcodecsLabel: 'ক্লায়েন্ট হার্ডওয়্যার WebCodecs (অফলাইন MP4)',
    webcodecsHint: 'সার্ভার ছাড়াই ব্রাউজারে সরাসরি GPU H.264/AAC এনকোডিং',
    turboRenderLabel: 'টার্বো অফলাইন রেন্ডার (রিয়েল-টাইমের চেয়ে দ্রুত)',
    smartReframeBatchLabel: 'স্মার্ট অটো-রিফ্রেম (সাবজেক্ট সেন্টার্ড)',
    smartReframeBatchHint: '9:16 ও 1:1 ব্যাচ এক্সপোর্টে মূল বিষয়বস্তুকে ফ্রেমের মাঝে রাখে',

    aiTitle: 'এআই ভিডিও ডিরেক্টর ও স্ক্রিপ্ট স্টুডিও',
    aiSubtitle:
      'সহজ ভাষায় আপনার ভিডিওর ধারণা লিখুন — এআই টেমপ্লেট, গতি, মিউজিক, স্টোরিবোর্ড ও ক্যাপশন সাজিয়ে দেবে',
    aiPlannerHeading: 'এআই অটোমেটিক ভিডিও প্ল্যানার',
    generatePlanBtn: 'ভিডিও প্ল্যান তৈরি করুন',
    planningBtn: 'প্ল্যান তৈরি হচ্ছে...',
    applyToStudioBtn: 'স্টুডিওতে প্রয়োগ করুন',
    scriptStudioHeading: 'স্ক্রিপ্ট, ক্যাপশন ও হ্যাশট্যাগ স্টুডিও',
    generateScriptBtn: 'স্ক্রিপ্ট ও সাবটাইটেল তৈরি করুন',

    settingsTitle: 'স্টুডিও সেটিংস ও ক্রস-প্ল্যাটফর্ম প্যাকেজিং',
    brandKitsHeading: 'ক্রিয়েটর ব্র্যান্ড কিট',
    saveKitBtn: '+ কিট সেভ করুন',

    templatesTitle: 'প্রফেশনাল টেমপ্লেট লাইব্রেরি',
    templatesSubtitleSuffix: 'টি প্রস্তুত ভিডিও টেমপ্লেট (৬টি ক্যাটাগরি)',
    searchTemplatesPlaceholder: 'টেমপ্লেট খুঁজুন...',
    importPackBtn: 'প্যাক ইম্পোর্ট',
    exportPackBtn: 'প্যাক এক্সপোর্ট',

    audioTitle: 'অডিও স্টুডিও, এআই ভয়েস-ওভার ও বিট-সিঙ্ক',
    audioSubtitle:
      'মিউজিক শুনুন, বিটের সাথে ক্লিপ সিঙ্ক করুন, এআই ভয়েস তৈরি করুন, অটো-সাবটাইটেল বানান অথবা মাইক্রোফোনে রেকর্ড করুন',
    importAudioBtn: 'মিউজিক / অডিও যোগ করুন',

    editorSplit: 'স্প্লিট',
    editorRazor: 'রেজর',
    editorDuplicate: 'ডুপ্লিকেট',
    editorDelete: 'ডিলিট',
    editorRippleDelete: 'রিপল ডিলিট',
    editorExtractAudio: 'অডিও আলাদা করুন',
    editorBeatSync: 'বিট-সিঙ্ক',
    editorAutoFocus: 'অটো ফোকাস',
    editorFreeze: 'ফ্রিজ',
    editorAddMarker: 'মার্কার',
    editorExportBtn: 'ভিডিও এক্সপোর্ট',
    editorMissingMedia: 'লোকাল মিডিয়া পাওয়া যায়নি',
    editorRelinkFiles: 'ফাইল রিলিঙ্ক করুন',
    deleteTemplateBtn: 'কাস্টম টেমপ্লেট মুছুন',

    importFilesBtn: 'ফাইল যোগ করুন',
    dragDropHint: 'JPG, PNG, WEBP, MP4, MOV বা WEBM ফাইল এখানে ড্রপ করুন অথবা ক্লিক করে ব্রাউজ করুন',
    sequenceOrderLabel: 'সিকোয়েন্স ক্রম',
    clearSelectionBtn: 'সব মুছুন',
    titleTypographyHeading: 'টাইটেল, সাবটাইটেল ও টাইপোগ্রাফি',
    bgMusicLabel: 'ব্যাকগ্রাউন্ড মিউজিক',
    aspectRatioLabel: 'অ্যাসপেক্ট রেশিও',
    totalDurationLabel: 'মোট ভিডিওর দৈর্ঘ্য',

    menuFile: 'ফাইল',
    menuEdit: 'এডিট',
    menuSequence: 'সিকোয়েন্স',
    menuClip: 'ক্লিপ',
    menuMarkers: 'মার্কার্স',
    menuView: 'ভিউ',
    menuWindow: 'উইন্ডো',
    menuHelp: 'সাহায্য',
    wsEditing: 'এডিটিং',
    wsColor: 'কালার',
    wsAudio: 'অডিও',
    wsTitles: 'টাইটেল',
    statusTool: 'টুল',
    statusSnap: 'স্ন্যাপ',
  },
};
