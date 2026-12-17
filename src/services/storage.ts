import { ExportHistoryItem, MediaItem, ProjectData } from '../types/studio';
import { STUDIO_SAMPLE_IMAGES } from '../data/templates';

const DB_NAME = 'video_master_studio_db';
const DB_VERSION = 1;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('media')) {
        db.createObjectStore('media', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('exports')) {
        db.createObjectStore('exports', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectToDB(project: ProjectData): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('projects', 'readwrite');
    tx.objectStore('projects').put(project);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listProjectsFromDB(): Promise<ProjectData[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('projects', 'readonly');
    const req = tx.objectStore('projects').getAll();
    req.onsuccess = () => {
      const items = (req.result as ProjectData[]) || [];
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteProjectFromDB(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('projects', 'readwrite');
    tx.objectStore('projects').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveMediaToDB(item: MediaItem): Promise<void> {
  const db = await openDB();
  const storable = { ...item };
  return new Promise((resolve, reject) => {
    const tx = db.transaction('media', 'readwrite');
    tx.objectStore('media').put(storable);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listMediaFromDB(): Promise<MediaItem[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('media', 'readonly');
    const req = tx.objectStore('media').getAll();
    req.onsuccess = () => {
      const raw = (req.result as MediaItem[]) || [];
      const rehydrated = raw.map((item) => {
        if (item.blob instanceof Blob) {
          const url = URL.createObjectURL(item.blob);
          return {
            ...item,
            url,
            thumbnailUrl: item.type === 'image' ? url : item.thumbnailUrl,
          };
        }
        return item;
      });
      rehydrated.sort((a, b) => b.createdAt - a.createdAt);
      resolve(rehydrated);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteMediaFromDB(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('media', 'readwrite');
    tx.objectStore('media').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveExportHistoryToDB(item: ExportHistoryItem): Promise<void> {
  const db = await openDB();
  const storable = { ...item, blobUrl: undefined };
  return new Promise((resolve, reject) => {
    const tx = db.transaction('exports', 'readwrite');
    tx.objectStore('exports').put(storable);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listExportHistoryFromDB(): Promise<ExportHistoryItem[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('exports', 'readonly');
    const req = tx.objectStore('exports').getAll();
    req.onsuccess = () => {
      const items = (req.result as ExportHistoryItem[]) || [];
      items.sort((a, b) => b.createdAt - a.createdAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export function getBuiltInStarterMedia(): MediaItem[] {
  const names = [
    'Mountain Golden Horizon.jpg',
    'Metro Twilight Rain.jpg',
    'Coastal Cliff Drive.jpg',
    'Garden Celebration Arch.jpg',
    'Studio Cinema Lens.jpg',
    'Filmmaker Portrait.jpg',
  ];
  return STUDIO_SAMPLE_IMAGES.map((url, idx) => ({
    id: `builtin_img_${idx + 1}`,
    name: names[idx] || `Studio Frame ${idx + 1}.jpg`,
    type: 'image',
    mimeType: 'image/jpeg',
    url,
    thumbnailUrl: url,
    width: idx === 5 ? 1080 : 1920,
    height: idx === 5 ? 1920 : 1080,
    sizeBytes: 420000 + idx * 35000,
    createdAt: Date.now() - idx * 60000,
    isFavorite: idx < 3,
    isBuiltIn: true,
  }));
}

export async function importMediaFiles(files: FileList | File[]): Promise<MediaItem[]> {
  const imported: MediaItem[] = [];
  const fileArray = Array.from(files);

  for (const file of fileArray) {
    const mime = file.type || '';
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    let type: 'image' | 'video' | 'audio' | null = null;

    if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'].includes(ext)) {
      type = 'image';
    } else if (mime.startsWith('video/') || ['mp4', 'mov', 'mkv', 'webm', 'avi'].includes(ext)) {
      type = 'video';
    } else if (mime.startsWith('audio/') || ['mp3', 'wav', 'aac', 'm4a', 'ogg'].includes(ext)) {
      type = 'audio';
    }

    if (!type) continue;

    const blob = file.slice(0, file.size, file.type);
    const url = URL.createObjectURL(blob);
    let width: number | undefined;
    let height: number | undefined;
    let durationSec: number | undefined;
    let thumbnailUrl: string | undefined = type === 'image' ? url : undefined;

    let proxyUrl: string | undefined;

    if (type === 'image') {
      try {
        const dims = await probeImageDimensions(url);
        width = dims.width;
        height = dims.height;
        if (dims.width > 1280 || dims.height > 1280) {
          proxyUrl = await createImageProxy(url, dims.width, dims.height);
        }
      } catch {
        width = 1920;
        height = 1080;
      }
    } else if (type === 'video') {
      try {
        const meta = await probeVideoMetadata(url);
        width = meta.width;
        height = meta.height;
        durationSec = meta.durationSec;
        thumbnailUrl = meta.thumbnailUrl;
      } catch {
        durationSec = 8;
        width = 1280;
        height = 720;
      }
    } else if (type === 'audio') {
      try {
        const audioMeta = await probeAudioMetadata(url);
        durationSec = audioMeta.durationSec;
      } catch {
        durationSec = 30;
      }
    }

    const waveform =
      type === 'audio' ? await extractAudioWaveformBars(url).catch(() => undefined) : undefined;

    const item: MediaItem = {
      id: `media_${crypto.randomUUID()}`,
      name: file.name,
      type,
      mimeType: mime || `${type}/${ext}`,
      url,
      thumbnailUrl,
      proxyUrl,
      waveform,
      width,
      height,
      durationSec,
      sizeBytes: file.size,
      createdAt: Date.now(),
      isFavorite: false,
      isBuiltIn: false,
      blob,
    };

    await saveMediaToDB(item);
    imported.push(item);
  }

  return imported;
}

function createImageProxy(url: string, origW: number, origH: number): Promise<string | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 854;
        const scale = Math.min(1, maxSide / Math.max(origW, origH));
        const pw = Math.max(2, Math.round(origW * scale));
        const ph = Math.max(2, Math.round(origH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = pw;
        canvas.height = ph;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, pw, ph);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      } catch {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = url;
  });
}

function probeImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = reject;
    img.src = url;
  });
}

function probeVideoMetadata(
  url: string
): Promise<{ width: number; height: number; durationSec: number; thumbnailUrl?: string }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.onloadeddata = () => {
      const targetSeek = Math.min(0.8, (video.duration || 1) * 0.25);
      video.currentTime = targetSeek;
    };
    video.onseeked = () => {
      let thumb: string | undefined;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = Math.max(180, Math.round((320 * (video.videoHeight || 9)) / (video.videoWidth || 16)));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          thumb = canvas.toDataURL('image/jpeg', 0.72);
        }
      } catch {
        thumb = undefined;
      }
      resolve({
        width: video.videoWidth || 1280,
        height: video.videoHeight || 720,
        durationSec: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 6,
        thumbnailUrl: thumb,
      });
    };
    video.onerror = reject;
    video.src = url;
  });
}

function probeAudioMetadata(url: string): Promise<{ durationSec: number }> {
  return new Promise((resolve, reject) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      resolve({
        durationSec: Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30,
      });
    };
    audio.onerror = reject;
    audio.src = url;
  });
}

async function extractAudioWaveformBars(url: string, bars = 32): Promise<number[] | undefined> {
  if (typeof AudioContext === 'undefined') return undefined;
  const ctx = new AudioContext();
  try {
    const resp = await fetch(url);
    const buf = await resp.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(buf);
    const ch = audioBuf.getChannelData(0);
    const step = Math.max(1, Math.floor(ch.length / bars));
    const out: number[] = [];
    let maxPeak = 0.01;
    for (let i = 0; i < bars; i++) {
      const start = i * step;
      const end = Math.min(ch.length, start + step);
      let peak = 0;
      const stride = Math.max(1, Math.floor((end - start) / 40));
      for (let j = start; j < end; j += stride) {
        const v = Math.abs(ch[j]);
        if (v > peak) peak = v;
      }
      if (peak > maxPeak) maxPeak = peak;
      out.push(peak);
    }
    return out.map((v) => Math.max(0.12, Math.min(1, Number((v / maxPeak).toFixed(2)))));
  } catch {
    return undefined;
  } finally {
    ctx.close().catch(() => {});
  }
}
