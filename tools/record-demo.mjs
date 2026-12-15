// Records the phone demo shown on the landing page from the real site.
//
// Usage (site served on http://localhost:4173, for example `node tools/serve.mjs 4173`):
//   npm i -D playwright && npx playwright install chromium
//   node tools/record-demo.mjs
//
// It signs in as the sample member, starts on the dashboard, browses the site on a phone sized screen and
// writes assets/media/kaprika-demo.mp4, .webm and demo-poster.jpg. Needs ffmpeg.
// Run it on a machine that can reach the photo host so real photos appear in the video.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(process.env.PLAYWRIGHT_DIR ? join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { chromium } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE || 'http://localhost:4173/';
const out = join(root, 'assets/media');
const tmp = join(root, '.demo-tmp');
mkdirSync(out, { recursive: true });
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });

const W = 390, H = 844;
const browser = await chromium.launch();
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. Sign in once and keep the session.
const login = await browser.newContext({ viewport: { width: W, height: H } });
const lp = await login.newPage();
await lp.goto(BASE + 'login.html');
await lp.fill('#f-email', 'ada@kaprika.local');
await lp.fill('#f-password', 'Kaprika123');
await lp.click('#app form button');
await lp.waitForURL(/dashboard/);
const state = await login.storageState();
await login.close();

// 2. Record the browsing session.
const ctx = await browser.newContext({
  viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
  storageState: state, recordVideo: { dir: tmp, size: { width: W, height: H } }
});
// A small ring shows where a finger taps. It exists only in the recording.
await ctx.addInitScript(() => {
  addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = '#tap-dot{position:fixed;z-index:99999;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(20,20,20,.22);border:2px solid rgba(255,255,255,.85);pointer-events:none;opacity:0;transform:scale(1.5);transition:opacity .15s,transform .25s}#tap-dot.on{opacity:1;transform:scale(1)}html{scroll-behavior:auto!important}';
    document.head.append(style);
    const dot = document.createElement('div'); dot.id = 'tap-dot'; document.body.append(dot);
  });
});
const page = await ctx.newPage();

async function tap(target) {
  const el = typeof target === 'string' ? page.locator(target).first() : target;
  await el.scrollIntoViewIfNeeded();
  const box = await el.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.evaluate(([x, y]) => { const d = document.getElementById('tap-dot'); if (d) { d.style.left = x + 'px'; d.style.top = y + 'px'; d.classList.add('on'); } }, [x, y]);
  await pause(380);
  await page.evaluate(() => document.getElementById('tap-dot')?.classList.remove('on'));
  await el.click();
}
const scroll = (dy, ms = 1600) => page.evaluate(([dy, ms]) => new Promise((res) => {
  const s = scrollY, t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / ms); const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; scrollTo({ top: s + dy * e, behavior: 'instant' }); k < 1 ? requestAnimationFrame(step) : res(); };
  requestAnimationFrame(step);
}), [dy, ms]);
const top = () => page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));

const menu = async () => { await top(); await pause(300); await tap('.nav-toggle'); await pause(900); };
await page.goto(BASE + 'app/dashboard.html', { waitUntil: 'networkidle' });
await pause(2000);                       // dashboard
await scroll(560); await pause(800);
await scroll(520); await pause(600);
await menu();
await tap('.drawer-group summary >> nth=0'); await pause(900);
await tap('.drawer-group >> nth=0 >> a >> nth=3');   // FreshFinds
await page.waitForLoadState('networkidle'); await pause(1200);
await scroll(520); await pause(700);
await tap(page.locator('main .card a').first());     // open a listing
await page.waitForLoadState('networkidle'); await pause(1200);
await scroll(560); await pause(700);
await scroll(520); await pause(700);
await menu();
await tap('.drawer-group summary >> nth=0'); await pause(900);
await tap('.drawer-group >> nth=0 >> a >> nth=1');   // FoodGive
await page.waitForLoadState('networkidle'); await pause(1200);
await scroll(480); await pause(700);
await menu();
await tap('.drawer-list a:has-text("Dashboard")');   // back to the start so the loop is seamless
await page.waitForLoadState('networkidle'); await pause(1800);

const video = page.video();
await ctx.close();
const raw = await video.path();
await browser.close();

// 3. Encode: trim the blank start, no audio, small files.
const src = raw;
const base = ['-y', '-ss', '1.2', '-i', src, '-an'];
execFileSync('ffmpeg', [...base, '-vf', 'scale=390:-2:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, 'kaprika-demo.mp4')], { stdio: 'ignore' });
execFileSync('ffmpeg', [...base, '-vf', 'scale=390:-2:flags=lanczos', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '33', '-row-mt', '1', join(out, 'kaprika-demo.webm')], { stdio: 'ignore' });
execFileSync('ffmpeg', ['-y', '-ss', '1.6', '-i', src, '-frames:v', '1', '-vf', 'scale=390:-2', '-q:v', '3', join(out, 'demo-poster.jpg')], { stdio: 'ignore' });
rmSync(tmp, { recursive: true, force: true });
console.log('Wrote', readdirSync(out).join(', '));
