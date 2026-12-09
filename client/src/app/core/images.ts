// Photos are shrunk in the browser before upload: phone photos are often 4-10 MB,
// far over the 2 MB limit, and nobody needs 4000 px to see a tent.
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const MAX_PHOTOS = 5;
const MAX_SIDE = 1600;

export class PhotoError extends Error {}

/**
 * Finds an image web address in pasted or dropped text, or returns null.
 * Accepts a bare https:// link, a Google Images result link (uses its imgurl=), or an
 * image data: URL. Anything else (plain words, javascript:, file:) is ignored.
 */
export function detectImageLink(text: string | null | undefined): string | null {
  const value = (text ?? '').trim();
  if (!value || /\s/.test(value)) return null;
  if (/^data:image\/(jpeg|png|webp);base64,/i.test(value)) return value;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const inner = url.searchParams.get('imgurl') ?? url.searchParams.get('mediaurl');
  if (inner && /^https?:\/\//i.test(inner)) return inner;
  return url.href;
}

/** The image address in something dragged from another web page: its <img src>, else the link. */
export function imageLinkFromDrop(data: DataTransfer | null): string | null {
  if (!data) return null;
  const html = data.getData('text/html');
  if (html) {
    const src = new DOMParser().parseFromString(html, 'text/html').querySelector('img')?.getAttribute('src');
    const found = detectImageLink(src);
    if (found) return found;
  }
  const uriList = data.getData('text/uri-list').split(/\r?\n/).find((line) => line && !line.startsWith('#'));
  return detectImageLink(uriList) ?? detectImageLink(data.getData('text/plain'));
}

/** A readable file name for a downloaded image, taken from the end of its address. */
export function fileNameFromUrl(url: string, type: string): string {
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  let base = 'web-photo';
  if (!url.startsWith('data:')) {
    try {
      const last = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
      const stem = last.replace(/\.[^.]*$/, '').replace(/[^\w-]+/g, '-').slice(0, 40);
      if (stem) base = stem;
    } catch {
      /* keep default */
    }
  }
  return `${base}.${ext}`;
}

export async function preparePhoto(file: File): Promise<File> {
  if (!PHOTO_TYPES.includes(file.type)) {
    throw new PhotoError(`"${file.name}" isn't a JPEG, PNG or WebP image.`);
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new PhotoError(`"${file.name}" couldn't be read as an image.`);
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  // Small enough already: upload as is.
  if (scale === 1 && file.size <= MAX_PHOTO_BYTES) {
    bitmap.close();
    return file;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PhotoError('Your browser could not process this photo.');
  ctx.fillStyle = '#fff'; // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= MAX_PHOTO_BYTES) {
      return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
    }
  }
  throw new PhotoError(`"${file.name}" is too large even after resizing.`);
}
