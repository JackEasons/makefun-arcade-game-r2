// Screenshot runner for EMBERCORE. Serves game/ on a local port, opens each
// staged scene from shots.json in headless Chromium, waits for the game to
// flag window.__shotReady, and saves a 1280x720 JPEG per scene into
// screenshots/. Fails loudly on console/page errors or oversized files.
//
// Run: node take-shots.js

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const repoDir = __dirname;
const gameDir = path.join(repoDir, 'game');
const shotsDir = path.join(repoDir, 'screenshots');
const PORT = 8931;
const MAX_BYTES = 262144;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') pathname = '/index.html';
    const filePath = path.resolve(path.join(gameDir, pathname));
    if (!filePath.startsWith(gameDir + path.sep) && filePath !== gameDir) {
      res.writeHead(403);
      res.end('forbidden');
      return;
    }
    fs.readFile(filePath, (err, body) => {
      if (err) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(body);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

function loadPlaywrightCore() {
  const req = Module.createRequire(__filename);
  const searchPaths = [
    repoDir,
    path.join(os.homedir(), 'workspace', 'makefun', 'card-game-shots'),
    path.join(os.homedir(), 'workspace', 'makefun'),
    '/tmp',
  ];
  for (const id of ['playwright-core', 'playwright']) {
    try {
      const resolved = req.resolve(id, { paths: searchPaths });
      return req(resolved);
    } catch {
      // try the next candidate
    }
  }
  throw new Error('playwright-core not found; install it or adjust searchPaths in take-shots.js');
}

function findChromium() {
  const cacheDir = path.join(os.homedir(), '.cache', 'ms-playwright');
  const wanted = new Set(['chrome-headless-shell', 'headless_shell', 'chrome']);
  const stack = [cacheDir];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (wanted.has(entry.name)) return full;
    }
  }
  return null;
}

async function main() {
  const shots = JSON.parse(fs.readFileSync(path.join(repoDir, 'shots.json'), 'utf8'));
  fs.mkdirSync(shotsDir, { recursive: true });

  const { chromium } = loadPlaywrightCore();
  const executablePath = findChromium();
  const server = await startServer();
  const problems = [];

  let browser;
  try {
    browser = await chromium.launch({
      executablePath: executablePath ?? undefined,
      args: ['--no-sandbox', '--disable-gpu'],
    });
    // Viewport leaves room for the page padding so the canvas itself is
    // displayed at exactly 1280x720 CSS pixels.
    const page = await browser.newPage({ viewport: { width: 1312, height: 900 }, deviceScaleFactor: 1 });

    page.on('console', (msg) => {
      if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => {
      problems.push(`pageerror: ${err.message}`);
    });

    for (const shot of shots) {
      const url = `http://127.0.0.1:${PORT}/${shot.query}`;
      await page.goto(url, { waitUntil: 'load', timeout: 15000 });
      await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 10000 });
      await page.waitForTimeout(300);
      const canvas = await page.$('#game');
      if (!canvas) throw new Error(`canvas #game not found for ${shot.name}`);
      const outPath = path.join(shotsDir, shot.name);
      await canvas.screenshot({ path: outPath, type: 'jpeg', quality: 82 });
      const bytes = fs.statSync(outPath).size;
      console.log(`${shot.name}: ${bytes} bytes`);
      if (bytes > MAX_BYTES) problems.push(`${shot.name} is ${bytes} bytes (max ${MAX_BYTES})`);
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
  }

  if (problems.length > 0) {
    console.error('take-shots FAILED:');
    for (const problem of problems) console.error(`  ${problem}`);
    process.exitCode = 1;
    return;
  }
  console.log(`take-shots OK: ${shots.length} screenshots, no console/page errors.`);
}

main().catch((err) => {
  console.error(`take-shots FAILED: ${err instanceof Error ? err.stack : String(err)}`);
  process.exitCode = 1;
});
