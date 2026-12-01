// EMBERCORE — screenshots + play-test with Playwright's bundled Chromium headless shell.
// 1) Reads shots.json, waits for window.__shotReady on each staged scene, saves a JPEG
//    (quality 85) into screenshots/ and checks the 256 KiB cap.
// 2) Play-tests the live game: starts it, flies, fires, pauses and resumes — and reports
//    any console or page error.
const { chromium } = require('/home/hatch/workspace/makefun/card-game-shots/node_modules/playwright');
const fs = require('node:fs');
const path = require('node:path');

const GAME_URL = 'http://localhost:8080/index.html';
const REPO = '/home/hatch/workspace/makefun/makefun-arcade-game-r2';
const SHOTS = JSON.parse(fs.readFileSync(path.join(REPO, 'shots.json'), 'utf8'));

(async () => {
  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url() + ' ' + (r.failure() || {}).errorText));

  // --- screenshots ---
  for (const shot of SHOTS) {
    const url = `${GAME_URL}${shot.query}`;
    await page.goto(url, { waitUntil: 'load' });
    try {
      await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
    } catch (e) {
      console.log(`TIMEOUT waiting for __shotReady on ${shot.name}`);
    }
    await page.waitForTimeout(300);
    const out = path.join(REPO, 'screenshots', shot.name);
    await page.screenshot({ path: out, type: 'jpeg', quality: 85 });
    const size = fs.statSync(out).size;
    console.log(`${shot.name}: ${size} bytes${size > 262144 ? '  *** OVER 256 KiB ***' : ''}`);
  }

  // --- play-test ---
  await page.goto(GAME_URL, { waitUntil: 'load' });
  await page.waitForTimeout(600);
  await page.mouse.move(640, 300);
  await page.mouse.down(); // click to start + fire
  await page.waitForTimeout(400);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(700);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyW');
  await page.mouse.move(900, 200);
  await page.waitForTimeout(900);
  await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyA');
  await page.waitForTimeout(600);
  await page.keyboard.up('KeyA');
  await page.mouse.up();
  await page.keyboard.press('KeyP'); // pause
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyP'); // resume
  await page.keyboard.press('KeyM'); // mute toggle
  await page.mouse.down();
  await page.waitForTimeout(1500);
  await page.mouse.up();
  await page.screenshot({ path: '/tmp/arcade-playtest.jpg', type: 'jpeg', quality: 85 });
  const state = await page.evaluate(() => {
    const c = document.getElementById('game');
    const status = document.getElementById('status');
    return { canvas: !!c, w: c ? c.width : 0, h: c ? c.height : 0, status: status ? status.textContent : '' };
  });
  console.log('play-test state:', JSON.stringify(state));

  await browser.close();
  if (errors.length) {
    console.log(`ERRORS (${errors.length}):`);
    errors.forEach((e) => console.log('  ' + e));
    process.exit(1);
  }
  console.log('play-test: zero console/page/request errors');
  console.log('done');
})().catch((e) => { console.error(e); process.exit(1); });
