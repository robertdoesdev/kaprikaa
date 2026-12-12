// Downloads the Pexels photographs into assets/images/photos: node tools/fetch-images.mjs
import { writeFile, mkdir, access } from 'node:fs/promises';
import { PHOTOS, remoteUrl } from '../assets/js/ui/photos.js';

const folder = new URL('../assets/images/photos/', import.meta.url);
await mkdir(folder, { recursive: true });
const saved = [];
const failed = [];

for (const key of Object.keys(PHOTOS)) {
  const file = new URL(`${key}.jpg`, folder);
  try {
    if (!await access(file).then(() => true, () => false)) {
      const response = await fetch(remoteUrl(key, 1400), { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error(`HTTP ${response.status}`);
      await writeFile(file, Buffer.from(await response.arrayBuffer()));
    }
    saved.push(key);
    console.log(`saved ${key}`);
  } catch (error) {
    failed.push(key);
    console.log(`FAILED ${key}: ${error.message}. Source page: ${PHOTOS[key].page}`);
  }
}

await writeFile(new URL('../assets/js/core/local-images.js', import.meta.url), `// Photo keys that exist in assets/images/photos. Rewritten by tools/fetch-images.mjs.\nexport const LOCAL_PHOTOS = ${JSON.stringify(saved)};\n`);
console.log(`${saved.length} saved, ${failed.length} failed.`);
