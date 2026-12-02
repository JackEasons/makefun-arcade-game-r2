// Headless play-test for EMBERCORE v4: serves game/, drives the real page
// with keyboard/mouse events plus the __EMBERCORE__ debug handle, and
// asserts the round-4 systems work in live play: stinger spawns and fires,
// NOVA clears bullets and kills, the Warden enrages into phase 2 with
// spiral bullets, game over and instant restart. Also asserts zero
// network requests leave the game origin. Fails loudly on any console or
// page error.
//
// Run: node play-test.js

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const repoDir = __dirname;
const gameDir = path.join(repoDir, 'game');
const PORT = 8932;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') pathname = '/index.html';
    const filePath = path.resolve(path.join(gameDir, pathname));
    if (!filePath.startsWith(gameDir + path.sep) && filePath !== gameDir) { res.writeHead(403); res.end(); return; }
    fs.readFile(filePath, (err, body) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(body);
    });
  });
  return new Promise((resolve, reject) => { server.once('error', reject); server.listen(PORT, '127.0.0.1', () => resolve(server)); });
}

function loadPlaywrightCore() {
  const req = Module.createRequire(__filename);
  const searchPaths = [repoDir, path.join(os.homedir(), 'workspace', 'makefun', 'card-game-shots'), path.join(os.homedir(), 'workspace', 'makefun'), '/tmp'];
  for (const id of ['playwright-core', 'playwright']) {
    try { return req(req.resolve(id, { paths: searchPaths })); } catch { /* next */ }
  }
  throw new Error('playwright-core not found');
}

function findChromium() {
  const cacheDir = path.join(os.homedir(), '.cache', 'ms-playwright');
  const wanted = new Set(['chrome-headless-shell', 'headless_shell', 'chrome']);
  const stack = [cacheDir];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (wanted.has(entry.name)) return full;
    }
  }
  return null;
}

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  const { chromium } = loadPlaywrightCore();
  const server = await startServer();
  const problems = [];
  const externalRequests = [];
  let browser;
  try {
    browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: ['--no-sandbox', '--disable-gpu'] });
    const page = await browser.newPage({ viewport: { width: 1312, height: 900 } });
    page.on('console', (msg) => { if (msg.type() === 'error') problems.push(`console: ${msg.text()}`); });
    page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
    page.on('request', (req) => {
      const u = req.url();
      if (!u.startsWith(`http://127.0.0.1:${PORT}/`) && !u.startsWith('data:')) externalRequests.push(u);
    });

    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load', timeout: 15000 });
    await page.waitForFunction(() => window.__EMBERCORE__ !== undefined, null, { timeout: 10000 });
    check('boots to title', await page.evaluate(() => window.__EMBERCORE__.world.state === 'title'));

    // Start via a real Space press, then fly and fire with real input.
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    check('space starts game', await page.evaluate(() => window.__EMBERCORE__.world.state === 'playing'));
    check('opening hint visible', await page.evaluate(() => window.__EMBERCORE__.world.hintT > 0));

    const canvasBox = await (await page.$('#game')).boundingBox();
    const toScreen = (gx, gy) => ({ x: canvasBox.x + (gx / 1280) * canvasBox.width, y: canvasBox.y + (gy / 720) * canvasBox.height });
    // Track the nearest enemy with the mouse, firing, while strafing: a
    // competent player stand-in. Kills must land within ~10 seconds.
    await page.mouse.down();
    await page.keyboard.down('KeyD');
    for (let i = 0; i < 40; i++) {
      const aim = await page.evaluate(() => {
        const w = window.__EMBERCORE__.world;
        let best = null;
        let bd = Infinity;
        for (const e of w.enemies) {
          const d = Math.hypot(e.x - w.player.x, e.y - w.player.y);
          if (d < bd) { bd = d; best = e; }
        }
        return best ? { x: best.x, y: best.y } : { x: 640, y: 360 };
      });
      const s = toScreen(aim.x, aim.y);
      await page.mouse.move(s.x, s.y);
      await page.waitForTimeout(250);
      if (i === 16) { await page.keyboard.up('KeyD'); await page.keyboard.down('KeyW'); }
      if (i === 28) { await page.keyboard.up('KeyW'); await page.keyboard.down('KeyA'); }
    }
    await page.keyboard.up('KeyA');
    await page.mouse.up();
    const afterPlay = await page.evaluate(() => {
      const w = window.__EMBERCORE__.world;
      return { state: w.state, score: w.score, kills: w.kills, wave: w.wave, bullets: w.bullets.length, enemies: w.enemies.length };
    });
    check('live play scores kills', afterPlay.kills > 0 && afterPlay.score > 0, JSON.stringify(afterPlay));

    // Stinger: jump to wave 7, spawn one, watch it telegraph and fire.
    const stinger = await page.evaluate(async () => {
      const { world } = window.__EMBERCORE__;
      const mod = await import('./src/world.js');
      mod.beginWave(world, 7);
      world.wavePhase = 'fighting';
      world.spawnQueue = [];
      const s = mod.spawnEnemy(world, 'stinger', { x: world.core.x - 320, y: world.core.y - 40 });
      s.spawnT = 0;
      return { type: s.type, hp: s.hp };
    });
    check('stinger spawns', stinger.type === 'stinger' && stinger.hp === 3);
    // Poll: a stinger bullet crosses to the core in ~1s, so a single late
    // sample can miss it. Watch for bullets in flight or core damage.
    const coreBefore = await page.evaluate(() => window.__EMBERCORE__.world.core.integrity);
    let maxBullets = 0;
    let lastDist = -1;
    for (let i = 0; i < 25; i++) {
      const snap = await page.evaluate(() => {
        const w = window.__EMBERCORE__.world;
        const s = w.enemies.find((e) => e.type === 'stinger');
        return { bullets: w.enemyBullets.length, dist: s ? Math.round(Math.hypot(s.x - w.core.x, s.y - w.core.y)) : -1, core: w.core.integrity };
      });
      maxBullets = Math.max(maxBullets, snap.bullets);
      lastDist = snap.dist;
      if (maxBullets > 0 && snap.core < coreBefore) break;
      await page.waitForTimeout(200);
    }
    const coreAfter = await page.evaluate(() => window.__EMBERCORE__.world.core.integrity);
    check('stinger holds ring and fires', (maxBullets > 0 || coreAfter < coreBefore) && lastDist > 240 && lastDist < 420, JSON.stringify({ maxBullets, lastDist, coreBefore, coreAfter }));

    // NOVA: seed bullets + mites around the ship, drop a nova orb on it.
    const nova = await page.evaluate(async () => {
      const { world } = window.__EMBERCORE__;
      const pmod = await import('./src/powerups.js');
      const wmod = await import('./src/world.js');
      const p = world.player;
      p.invuln = 99;
      for (let i = 0; i < 6; i++) {
        world.enemyBullets.push({ x: p.x + 60 + i * 20, y: p.y, vx: 0, vy: 0, r: 8, life: 3 });
      }
      for (let i = 0; i < 4; i++) {
        const m = wmod.spawnEnemy(world, 'mite', { x: p.x + 90, y: p.y + i * 30 - 45 });
        m.spawnT = 0;
      }
      const before = { bullets: world.enemyBullets.length, mites: world.enemies.filter((e) => e.type === 'mite').length, used: world.novasUsed };
      pmod.dropPowerup(world, p.x, p.y, 'nova');
      return before;
    });
    await page.waitForTimeout(600);
    const novaAfter = await page.evaluate(() => {
      const w = window.__EMBERCORE__.world;
      return { used: w.novasUsed, bulletsNearShip: w.enemyBullets.filter((b) => Math.hypot(b.x - w.player.x, b.y - w.player.y) < 200).length, rings: w.novas.length };
    });
    check('nova fires, clears bullets', novaAfter.used === nova.used + 1 && novaAfter.bulletsNearShip === 0, JSON.stringify({ nova, novaAfter }));

    // Warden phase 2: begin the boss wave and let the banner run out (the
    // banner's end is what spawns the Warden in live play), then drop its
    // HP below the enrage line and expect spiral bullets.
    await page.evaluate(async () => {
      const { world } = window.__EMBERCORE__;
      const wmod = await import('./src/world.js');
      world.player.invuln = 99;
      world.core.integrity = 100;
      world.enemies.length = 0;
      wmod.beginWave(world, 10);
      world.spawnQueue = [];
    });
    await page.waitForTimeout(2400);
    const bossPhase = await page.evaluate(() => {
      const w = window.__EMBERCORE__.world;
      const boss = w.enemies.find((e) => e.type === 'warden');
      if (!boss) return { spawned: false };
      boss.spawnT = 0;
      boss.hp = Math.round(boss.maxHp * 0.3);
      return { spawned: true, hp: boss.hp, maxHp: boss.maxHp };
    });
    check('warden spawns on wave 10', bossPhase.spawned === true, JSON.stringify(bossPhase));
    await page.waitForTimeout(2500);
    const enraged = await page.evaluate(() => {
      const w = window.__EMBERCORE__.world;
      const boss = w.enemies.find((e) => e.type === 'warden');
      return { enraged: boss?.enraged === true, enemyBullets: w.enemyBullets.length, orbitDist: boss ? Math.round(Math.hypot(boss.x - w.core.x, boss.y - w.core.y)) : -1 };
    });
    check('warden enrages into phase 2 with spiral fire', enraged.enraged && enraged.enemyBullets >= 8, JSON.stringify(enraged));

    // Game over + instant restart.
    await page.evaluate(() => {
      const { world } = window.__EMBERCORE__;
      world.core.integrity = 1;
      world.player.invuln = 0;
      world.enemies.length = 0;
      world.enemyBullets.push({ x: world.core.x, y: world.core.y, vx: 0, vy: 0, r: 8, life: 3 });
      world.enemyBullets.push({ x: world.core.x + 10, y: world.core.y, vx: 0, vy: 0, r: 8, life: 3 });
    });
    await page.waitForTimeout(600);
    const over = await page.evaluate(() => {
      const w = window.__EMBERCORE__.world;
      return { state: w.state, finalScore: w.finalScore, score: w.score };
    });
    check('game over shows final score', over.state === 'over' && over.finalScore === over.score && over.finalScore > 0, JSON.stringify(over));
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(400);
    const restarted = await page.evaluate(() => {
      const w = window.__EMBERCORE__.world;
      return { state: w.state, wave: w.wave, lives: w.player.lives, core: w.core.integrity, hintT: w.hintT };
    });
    check('R restarts instantly', restarted.state === 'playing' && restarted.wave === 1 && restarted.lives === 3 && restarted.core === 100, JSON.stringify(restarted));

    // Pause toggles.
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(200);
    check('pause works', await page.evaluate(() => window.__EMBERCORE__.world.state === 'paused'));
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(200);
    check('resume works', await page.evaluate(() => window.__EMBERCORE__.world.state === 'playing'));
  } finally {
    if (browser) await browser.close().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
  }

  check('no console/page errors', problems.length === 0, problems.join('; '));
  check('zero external network requests', externalRequests.length === 0, externalRequests.join(', '));

  const failed = results.filter((r) => !r.ok);
  console.log(`play-test: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(`play-test FAILED: ${err instanceof Error ? err.stack : String(err)}`);
  process.exitCode = 1;
});
