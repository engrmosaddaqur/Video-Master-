export interface DesktopBridge {
  saveVideoFile: (
    defaultName: string,
    bytes: Uint8Array,
    mimeType: string
  ) => Promise<{ saved: boolean; filePath?: string; canceled?: boolean }>;
}

export interface CapacitorPluginBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    Filesystem?: {
      writeFile: (opts: {
        path: string;
        data: string;
        directory?: string;
      }) => Promise<{ uri?: string }>;
    };
    Share?: {
      share: (opts: { title?: string; text?: string; url?: string }) => Promise<unknown>;
    };
  };
}

declare global {
  interface Window {
    videoMasterDesktop?: DesktopBridge;
    Capacitor?: CapacitorPluginBridge;
  }
}

export function isElectronDesktop(): boolean {
  return typeof window !== 'undefined' && Boolean(window.videoMasterDesktop?.saveVideoFile);
}

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.Capacitor?.isNativePlatform?.());
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error || new Error('Base64 conversion failed'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Saves an exported video/subtitle Blob using Electron's native Save Dialog,
 * Capacitor Filesystem on Android when installed, or standard browser download fallback.
 */
export async function saveOrExportBlob(
  blob: Blob,
  fileName: string
): Promise<{ saved: boolean; method: 'electron' | 'capacitor' | 'browser'; filePath?: string }> {
  if (typeof window !== 'undefined' && window.videoMasterDesktop?.saveVideoFile) {
    try {
      const buffer = await blob.arrayBuffer();
      const res = await window.videoMasterDesktop.saveVideoFile(
        fileName,
        new Uint8Array(buffer),
        blob.type || 'application/octet-stream'
      );
      if (res.saved) {
        return { saved: true, method: 'electron', filePath: res.filePath };
      }
      if (res.canceled) {
        return { saved: false, method: 'electron' };
      }
    } catch {
      // Fallback cleanly to Capacitor / browser download if IPC fails
    }
  }

  const capFs = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Filesystem : undefined;
  if (isCapacitorNative() && capFs?.writeFile) {
    try {
      const data = await blobToBase64(blob);
      const written = await capFs.writeFile({
        path: `VIDEO_MASTER/${fileName}`,
        data,
        directory: 'DOCUMENTS',
      });
      return { saved: true, method: 'capacitor', filePath: written.uri || `VIDEO_MASTER/${fileName}` };
    } catch {
      // Fallback cleanly to browser download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);

  return { saved: true, method: 'browser' };
}

/**
 * Shares an exported video file via Web Share Level 2 or optional Capacitor Share plugin.
 */
export async function shareBlobNative(
  blob: Blob,
  fileName: string,
  title: string,
  text = 'Created with VIDEO MASTER'
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], fileName, { type: blob.type || 'video/mp4' });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      await navigator.share({ title, text, files: [file] });
      return true;
    }
  }

  const capShare = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Share : undefined;
  const capFs = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Filesystem : undefined;
  if (isCapacitorNative() && capShare?.share && capFs?.writeFile) {
    const data = await blobToBase64(blob);
    const written = await capFs.writeFile({
      path: fileName,
      data,
      directory: 'CACHE',
    });
    if (written.uri) {
      await capShare.share({ title, text, url: written.uri });
      return true;
    }
  }

  return false;
}
