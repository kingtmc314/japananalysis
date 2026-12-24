// IndexedDB Check-in Photo Store powered by idb-keyval (jakearchibald/idb-keyval)
// Compresses user travel photos via HTML5 Canvas before storing locally so users can attach
// hundreds of check-in memories without hitting localStorage's 5 MB quota.
import { del, get, keys, set } from 'idb-keyval';

const PHOTO_PREFIX = 'jp_pulse_photo_';

export function compressImageFile(file, maxEdge = 1200, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxEdge || height > maxEdge) {
          if (width >= height) {
            height = Math.round((height * maxEdge) / width);
            width = maxEdge;
          } else {
            width = Math.round((width * maxEdge) / height);
            height = maxEdge;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function saveCheckinPhoto(photoId, fileOrDataUrl) {
  const dataUrl =
    typeof fileOrDataUrl === 'string'
      ? fileOrDataUrl
      : await compressImageFile(fileOrDataUrl);
  await set(`${PHOTO_PREFIX}${photoId}`, dataUrl);
  return dataUrl;
}

export async function getCheckinPhoto(photoId) {
  if (!photoId) return null;
  try {
    return (await get(`${PHOTO_PREFIX}${photoId}`)) || null;
  } catch {
    return null;
  }
}

export async function deleteCheckinPhoto(photoId) {
  if (!photoId) return;
  try {
    await del(`${PHOTO_PREFIX}${photoId}`);
  } catch {
    // ignore
  }
}

export async function loadAllCheckinPhotos() {
  try {
    const allKeys = await keys();
    const photoKeys = allKeys.filter((k) => typeof k === 'string' && k.startsWith(PHOTO_PREFIX));
    const entries = await Promise.all(
      photoKeys.map(async (k) => [k.slice(PHOTO_PREFIX.length), await get(k)])
    );
    return Object.fromEntries(entries.filter(([, v]) => Boolean(v)));
  } catch {
    return {};
  }
}

export async function importCheckinPhotosMap(mapObj) {
  if (!mapObj || typeof mapObj !== 'object') return 0;
  let count = 0;
  for (const [id, dataUrl] of Object.entries(mapObj)) {
    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
      await set(`${PHOTO_PREFIX}${id}`, dataUrl);
      count += 1;
    }
  }
  return count;
}
