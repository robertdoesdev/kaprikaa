// Small static server for local use: node tools/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.argv[2]) || 4173;
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };

createServer(async (request, response) => {
  try {
    let path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    // Never serve dotfiles such as .env, or anything outside the project.
    if (path.split(sep).some((part) => part.startsWith('.'))) throw new Error('hidden');
    let file = join(root, path);
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    response.end(await readFile(file));
  } catch {
    response.writeHead(404, { 'Content-Type': types['.html'] });
    const page = await readFile(join(root, '404.html'), 'utf8').catch(() => 'Not found');
    response.end(page.replace('<head>', '<head>\n  <base href="/">'));
  }
}).listen(port, '127.0.0.1', () => console.log(`KAPRIKA is running at http://localhost:${port}`));
