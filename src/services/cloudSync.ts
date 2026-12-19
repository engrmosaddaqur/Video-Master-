import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from '../firebase';
import { AspectRatio, BrandKit, MediaItem, ProjectData, VideoTemplate } from '../types/studio';

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const VALID_ASPECTS: AspectRatio[] = ['16:9', '9:16', '1:1', '4:5', '4:3', 'custom'];

function toValidFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned && VALID_ID_RE.test(cleaned) ? cleaned : `proj_${Date.now()}`;
}

function sanitizeForFirestore<T>(val: T): T {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = sanitizeForFirestore(v);
    }
  }
  return out as T;
}

export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.uid || !user.emailVerified) return;

  const publicPath = `users/${user.uid}`;
  const publicRef = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Creator').slice(0, 80);

  try {
    const snap = await getDoc(publicRef);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (user.photoURL) {
        payload.photoUrl = user.photoURL.slice(0, 512);
      }
      await setDoc(publicRef, payload);
    } else {
      const updatePayload: Record<string, unknown> = {
        displayName,
        updatedAt: serverTimestamp(),
      };
      if (user.photoURL) {
        updatePayload.photoUrl = user.photoURL.slice(0, 512);
      }
      await updateDoc(publicRef, updatePayload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, publicPath);
  }

  if (user.email) {
    const privatePath = `users/${user.uid}/private/account`;
    const privateRef = doc(db, 'users', user.uid, 'private', 'account');
    try {
      await setDoc(privateRef, {
        uid: user.uid,
        email: user.email.slice(0, 160),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, privatePath);
    }
  }
}

export async function saveProjectToCloud(user: User, project: ProjectData): Promise<void> {
  if (!user.uid || !user.emailVerified) return;

  const safeId = toValidFirestoreId(project.id);
  const docPath = `projects/${safeId}`;
  const ref = doc(db, 'projects', safeId);

  const safeName = (project.name || 'Untitled Video').trim().slice(0, 120) || 'Untitled Video';
  const safeTemplateId = (project.templateId || 'tpl_default').trim().slice(0, 128) || 'tpl_default';
  const safeAspect: AspectRatio = VALID_ASPECTS.includes(project.aspectRatio)
    ? project.aspectRatio
    : '16:9';
  const safeDuration = Math.max(1, Math.min(3600, Number(project.durationSec) || 10));
  const safeClips = project.clips.slice(0, 500);
  const safeClipCount = safeClips.length;

  const payload = sanitizeForFirestore({
    version: project.version || '1.0',
    fps: project.fps || 30,
    customWidth: project.customWidth || 1280,
    customHeight: project.customHeight || 720,
    mediaIds: (project.mediaIds || []).slice(0, 200),
    autoConfig: project.autoConfig,
    ...(project.cloudMediaLinks ? { cloudMediaLinks: project.cloudMediaLinks } : {}),
    tracks: project.tracks,
    clips: safeClips,
  });

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: safeId,
        ownerId: user.uid,
        name: safeName,
        templateId: safeTemplateId,
        aspectRatio: safeAspect,
        durationSec: safeDuration,
        clipCount: safeClipCount,
        payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: safeName,
        templateId: safeTemplateId,
        aspectRatio: safeAspect,
        durationSec: safeDuration,
        clipCount: safeClipCount,
        payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function loadCloudProjects(user: User): Promise<ProjectData[]> {
  if (!user.uid || !user.emailVerified) return [];

  const path = 'projects';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', user.uid),
      orderBy('updatedAt', 'desc'),
      limit(25)
    );
    const snapshot = await getDocs(q);

    return snapshot.docs.map((snap) => {
      const data = snap.data() as Record<string, unknown>;
      const p = (data.payload || {}) as Partial<ProjectData>;
      const updatedTs = (data.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? Date.now();
      const createdTs = (data.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? updatedTs;

      return {
        version: String(p.version || '1.0'),
        id: String(data.id || snap.id),
        name: String(data.name || 'Cloud Project'),
        templateId: String(data.templateId || 'slideshow_1'),
        aspectRatio: (data.aspectRatio as AspectRatio) || '16:9',
        fps: ([24, 25, 30, 50, 60].includes(Number(p.fps)) ? Number(p.fps) : 30) as ProjectData['fps'],
        customWidth: p.customWidth || 1280,
        customHeight: p.customHeight || 720,
        durationSec: Number(data.durationSec) || 15,
        mediaIds: Array.isArray(p.mediaIds) ? p.mediaIds : [],
        autoConfig: p.autoConfig!,
        cloudMediaLinks: p.cloudMediaLinks,
        tracks: Array.isArray(p.tracks) ? p.tracks : [],
        clips: Array.isArray(p.clips) ? p.clips : [],
        createdAt: createdTs,
        updatedAt: updatedTs,
      } satisfies ProjectData;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteCloudProject(projectId: string): Promise<void> {
  const safeId = toValidFirestoreId(projectId);
  const path = `projects/${safeId}`;
  try {
    await deleteDoc(doc(db, 'projects', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveBrandKitToCloud(user: User, kit: BrandKit): Promise<void> {
  if (!user.uid || !user.emailVerified) return;
  const safeId = toValidFirestoreId(kit.id);
  const docPath = `users/${user.uid}/brandKits/${safeId}`;
  const docRef = doc(db, 'users', user.uid, 'brandKits', safeId);

  const safePayload = {
    name: (kit.name || 'My Brand Kit').trim().slice(0, 80) || 'My Brand Kit',
    watermarkText: (kit.watermarkText || '').trim().slice(0, 60),
    accentColor: (kit.accentColor || '#10B981').slice(0, 24),
    fontFamily: (kit.fontFamily || 'Plus Jakarta Sans').slice(0, 80),
    logoPosition: kit.logoPosition || 'bottom-right',
  };

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        id: safeId,
        ownerId: user.uid,
        ...safePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...safePayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function loadBrandKitsFromCloud(user: User): Promise<BrandKit[]> {
  if (!user.uid || !user.emailVerified) return [];
  const path = `users/${user.uid}/brandKits`;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', user.uid, 'brandKits'), orderBy('updatedAt', 'desc'), limit(20))
    );
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const updatedTs =
        (data.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? Date.now();
      return {
        id: String(data.id || d.id),
        name: String(data.name || 'Brand Kit'),
        watermarkText: String(data.watermarkText || ''),
        accentColor: String(data.accentColor || '#10B981'),
        fontFamily: String(data.fontFamily || 'Plus Jakarta Sans'),
        logoPosition: (data.logoPosition as BrandKit['logoPosition']) || 'bottom-right',
        updatedAt: updatedTs,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteBrandKitFromCloud(user: User, kitId: string): Promise<void> {
  if (!user.uid || !user.emailVerified) return;
  const safeId = toValidFirestoreId(kitId);
  const path = `users/${user.uid}/brandKits/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'brandKits', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function uploadMediaToCloudStorage(user: User, media: MediaItem): Promise<string> {
  if (!user.uid || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to upload media to Cloud Storage.');
  }
  const blob = media.blob || (await (await fetch(media.url)).blob());
  const safeFileName = media.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const fileRef = storageRef(storage, `users/${user.uid}/media/${toValidFirestoreId(media.id)}_${safeFileName}`);
  await uploadBytes(fileRef, blob, { contentType: media.mimeType || 'application/octet-stream' });
  return getDownloadURL(fileRef);
}

export async function saveCustomTemplateToCloud(user: User, tpl: VideoTemplate): Promise<void> {
  if (!user.uid || !user.emailVerified) return;
  const safeId = toValidFirestoreId(tpl.id);
  const docPath = `users/${user.uid}/customTemplates/${safeId}`;
  const docRef = doc(db, 'users', user.uid, 'customTemplates', safeId);

  const safeName = (tpl.name || 'Custom Template').trim().slice(0, 100) || 'Custom Template';
  const validCategories = ['slideshow', 'cinematic', 'social', 'business', 'montage', 'fx'];
  const safeCategory = validCategories.includes(tpl.category) ? tpl.category : 'slideshow';
  const safeAspect: AspectRatio = VALID_ASPECTS.includes(tpl.defaultAspectRatio)
    ? tpl.defaultAspectRatio
    : '16:9';
  const templateData = sanitizeForFirestore({ ...tpl, id: safeId, name: safeName, category: safeCategory, defaultAspectRatio: safeAspect });

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        id: safeId,
        ownerId: user.uid,
        name: safeName,
        category: safeCategory,
        defaultAspectRatio: safeAspect,
        templateData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        name: safeName,
        category: safeCategory,
        defaultAspectRatio: safeAspect,
        templateData,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function loadCustomTemplatesFromCloud(user: User): Promise<VideoTemplate[]> {
  if (!user.uid || !user.emailVerified) return [];
  const path = `users/${user.uid}/customTemplates`;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', user.uid, 'customTemplates'), orderBy('updatedAt', 'desc'), limit(40))
    );
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return data.templateData as VideoTemplate | undefined;
      })
      .filter((tpl): tpl is VideoTemplate => Boolean(tpl && tpl.id && tpl.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteCustomTemplateFromCloud(user: User, templateId: string): Promise<void> {
  if (!user.uid || !user.emailVerified) return;
  const safeId = toValidFirestoreId(templateId);
  const path = `users/${user.uid}/customTemplates/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'customTemplates', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Rehydrates missing local media assets from cloudUrl metadata when opening a cloud-synced project.
 */
export async function relinkCloudMediaForProject(
  project: ProjectData,
  existingLibrary: MediaItem[],
  onHydrateMedia: (item: MediaItem) => Promise<void>
): Promise<number> {
  const existingIds = new Set(existingLibrary.map((m) => m.id));
  const links = project.cloudMediaLinks || {};
  let restored = 0;

  for (const [mediaId, meta] of Object.entries(links)) {
    if (existingIds.has(mediaId) || !meta?.url) continue;
    try {
      const resp = await fetch(meta.url);
      if (!resp.ok) continue;
      const blob = await resp.blob();
      const objectUrl = URL.createObjectURL(blob);
      const item: MediaItem = {
        id: mediaId,
        name: meta.name || mediaId,
        type: meta.type || 'image',
        mimeType: meta.mimeType || blob.type || 'application/octet-stream',
        url: objectUrl,
        cloudUrl: meta.url,
        thumbnailUrl: meta.type === 'image' ? objectUrl : undefined,
        sizeBytes: blob.size,
        createdAt: Date.now(),
        isFavorite: false,
        blob,
      };
      await onHydrateMedia(item);
      restored += 1;
    } catch {
      // Skip unreachable assets gracefully
    }
  }

  return restored;
}
