export interface DesktopBridge {
  saveVideoFile: (
    defaultName: string,
    bytes: Uint8Array,
    mimeType: string
  ) => Promise<{ saved: boolean; filePath?: string; canceled?: boolean }>;
}

declare global {
  interface Window {
    videoMasterDesktop?: DesktopBridge;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }
}

export function isElectronDesktop(): boolean {
  return typeof window !== 'undefined' && Boolean(window.videoMasterDesktop?.saveVideoFile);
}

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.Capacitor?.isNativePlatform?.());
}

/**
 * Saves an exported video/subtitle Blob using Electron's native Save Dialog when running
 * in Windows Desktop mode, or falls back to a standard browser download anchor.
 */
export async function saveOrExportBlob(
  blob: Blob,
  fileName: string
): Promise<{ saved: boolean; method: 'electron' | 'browser'; filePath?: string }> {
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
      // Fallback cleanly to anchor download if IPC fails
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
 * Shares an exported video file via the Web Share Level 2 / Android Share Sheet API.
 */
export async function shareBlobNative(
  blob: Blob,
  fileName: string,
  title: string,
  text = 'Created with VIDEO MASTER'
): Promise<boolean> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  const file = new File([blob], fileName, { type: blob.type || 'video/mp4' });
  if (navigator.canShare && !navigator.canShare({ files: [file] })) {
    return false;
  }
  await navigator.share({ title, text, files: [file] });
  return true;
}
