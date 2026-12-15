// Resolves photos: local file, then the Pexels address, then a local illustration.
import { PHOTOS, remoteUrl } from './photos.js';
import { LOCAL_PHOTOS } from '../core/local-images.js';
import { html, url, $$ } from './dom.js';
import { REMOTE, upload, publicUrl } from '../core/remote.js';
import { read } from '../core/storage.js';

const art = (name) => url(`assets/images/art/${name}.svg`);

export function img(source, alt = '', className = '', width = 900) {
  const item = PHOTOS[source];
  if (!item) return html`<img class="${className}" src="${source || art('bowl')}" alt="${alt}" loading="lazy">`;
  const src = LOCAL_PHOTOS.includes(source) ? url(`assets/images/photos/${source}.jpg`) : remoteUrl(source, width);
  return html`<img class="${className}" src="${src}" alt="${alt || item.alt}" loading="lazy" decoding="async" data-fallback="${art(item.art)}">`;
}

// Capture phase, because error events do not bubble.
document.addEventListener('error', (event) => {
  const element = event.target;
  if (element.tagName === 'IMG' && element.dataset.fallback) {
    element.src = element.dataset.fallback;
    delete element.dataset.fallback;
  }
}, true);

// Fills <span data-photo="key"> slots written in static HTML.
export function hydratePhotos(scope = document) {
  for (const slot of $$('[data-photo]', scope)) {
    slot.outerHTML = String(img(slot.dataset.photo, slot.dataset.alt || '', slot.className));
  }
}

export function readUpload(file, max = 900) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) { reject(new Error('Choose an image file.')); return; }
    if (file.size > 8 * 1024 * 1024) { reject(new Error('Photos must be smaller than 8MB.')); return; }
    const image = new Image();
    const link = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(link);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    image.onerror = () => { URL.revokeObjectURL(link); reject(new Error('That image could not be read.')); };
    image.src = link;
  });
}

// ---- Uploads to Supabase Storage (only used with a Supabase backend) -------------------------
const folder = () => read('kaprika:session')?.authId || '';
const fileId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}${Math.random().toString(16).slice(2)}`);

// Turns a resized data URL into a stored file and returns its public address. Local mode keeps the data URL.
export async function storePhoto(dataUrl, bucket = 'listing-images') {
  if (!REMOTE || !dataUrl || !dataUrl.startsWith('data:')) return dataUrl;
  const blob = await (await fetch(dataUrl)).blob();
  const path = `${folder()}/${fileId()}.jpg`;
  await upload(bucket, path, blob);
  return publicUrl(bucket, path);
}

export const storePhotos = (list) => Promise.all(list.map((item) => storePhoto(item, 'listing-images')));

// Private documents never get a public address. The path is saved and moderators open it through a short lived link.
export async function storeDocument(file) {
  if (!REMOTE || !file?.size) return '';
  const ok = ['image/jpeg', 'image/png', 'application/pdf'];
  if (!ok.includes(file.type)) throw new Error('Upload a JPG, PNG or PDF file.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Documents must be smaller than 10MB.');
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }[file.type];
  const path = `${folder()}/${fileId()}.${ext}`;
  await upload('verification-docs', path, file);
  return path;
}
