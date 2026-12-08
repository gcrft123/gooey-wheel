// Headless render driver. Serves this folder to a GPU-backed browser, then either saves stills
// or pipes raw frames into ffmpeg.
//   node render.mjs still <outdir> <w> <h> <samples> t1,t2,...
//   node render.mjs video <out.mp4> <w> <h> <fps> <samples> [from] [to]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const root = path.dirname(new URL(import.meta.url).pathname);
const [mode, out, W, H, ...rest] = process.argv.slice(2);
const w = +W, h = +H;
let ff = null, stillDir = null, got = 0, t0 = Date.now();
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST') {
    const chunks = []; req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      if (url.pathname === '/still') { fs.writeFileSync(path.join(stillDir, 't' + (+url.searchParams.get('t')).toFixed(3).padStart(7, '0') + '.png'), body); res.end('ok'); }
      else { got++; if (got % 30 === 0) process.stdout.write(`\rframe ${got} ${(got/((Date.now()-t0)/1000)).toFixed(1)} fps   `); if (!ff.stdin.write(body)) ff.stdin.once('drain', () => res.end('ok')); else res.end('ok'); }
    });
    return;
  }
  const file = path.join(root, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream'); res.setHeader('cache-control', 'no-store');
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true, userDataDir: path.join(root, '.chrome-profile'),
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', `--window-size=1280,720`],
  protocolTimeout: 0,
});
const page = await browser.newPage();
page.on('console', m => console.log('[page]', m.text()));
page.on('pageerror', e => { console.error('[pageerror]', e.message); });
await page.goto(`http://127.0.0.1:${port}/`);
try {
  const info = await page.evaluate((w, h) => window.setup(w, h), w, h);
  console.log('gpu:', info.renderer);
  if (mode === 'still') {
    stillDir = out; fs.mkdirSync(out, { recursive: true });
    const samples = +rest[0], times = rest[1].split(',').map(Number);
    for (const t of times) await page.evaluate((t, samples) => window.still(t, { samples }), t, samples);
    console.log('wrote', times.length, 'stills');
  } else {
    const fps = +rest[0], samples = +rest[1], from = rest[2] ? +rest[2] : 0, to = rest[3] ? +rest[3] : 20;
    ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-r', String(fps), '-i', '-',
      ...(process.env.FFARGS ? process.env.FFARGS.split(' ') : ['-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-pix_fmt', 'yuv420p']), out], { stdio: ['pipe', 'inherit', 'inherit'] });
    await page.evaluate((from, to, fps, samples) => window.frames(from, to, fps, { samples }), from, to, fps, samples);
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
    console.log(`\nwrote ${out}: ${got} frames in ${((Date.now()-t0)/1000).toFixed(0)}s`);
  }
} catch (e) { console.error('FAILED', e.message); process.exitCode = 1; }
await browser.close(); server.close();
