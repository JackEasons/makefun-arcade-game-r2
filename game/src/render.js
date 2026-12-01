// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 arena
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Every
// sprite is drawn in code: a lantern-ship, geometric void-shapes, the Ember Core, bolts,
// embers and particles over a starfield. Text that holds a number is rebuilt only when the
// number changes, so a frame allocates nothing.
import { CORE, FIELD, FONT, LIVES, PALETTE, SHIP } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

/** Starfield points from a fixed seed, so the sky is the same every visit. */
function makeStars() {
  let a = 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const stars = [];
  for (let index = 0; index < 150; index += 1) {
    stars.push({ x: next() * FIELD.width, y: next() * FIELD.height, r: 0.7 + next() * 1.7, tw: next() * TAU });
  }
  return stars;
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const stars = makeStars();
  const scoreLabel = cachedLabel('');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('');
  const bestLabel = cachedLabel('BEST ');
  const reachedLabel = cachedLabel('WAVE REACHED ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Map a mouse position in client coordinates into arena coordinates. */
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const px = (clientX - rect.left) * ratio;
    const py = (clientY - rect.top) * ratio;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  const fonts = new Map();
  function font(size, weight) {
    const key = `${weight}|${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, weight = 700) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawBackground(elapsed) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.deep);
    gradient.addColorStop(0.55, '#0d1330');
    gradient.addColorStop(1, '#070a1c');
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    // Nebula wash behind the core.
    const nebula = context.createRadialGradient(CORE.x, CORE.y, 40, CORE.x, CORE.y, 460);
    nebula.addColorStop(0, 'rgba(255, 150, 60, 0.10)');
    nebula.addColorStop(0.5, 'rgba(70, 60, 160, 0.08)');
    nebula.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = nebula;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    context.fillStyle = '#cdd8ff';
    for (const star of stars) {
      context.globalAlpha = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(elapsed * 1.7 + star.tw));
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;

    // Faint range rings around the core: the ground the shapes are crossing.
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    for (const radius of [110, 210, 310]) {
      context.globalAlpha = 0.5;
      context.beginPath();
      context.arc(CORE.x, CORE.y, radius, 0, TAU);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function polygon(x, y, radius, sides, rotation) {
    context.beginPath();
    for (let index = 0; index < sides; index += 1) {
      const angle = rotation + (index / sides) * TAU;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (index === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
  }

  function drawCore(state) {
    const { core } = state;
    const pulse = 1 + Math.sin(core.pulse * 2.6) * 0.05;
    const flash = core.hitFlash > 0;

    const glow = context.createRadialGradient(CORE.x, CORE.y, 4, CORE.x, CORE.y, 120 * pulse);
    glow.addColorStop(0, flash ? 'rgba(255, 84, 104, 0.55)' : 'rgba(255, 184, 77, 0.42)');
    glow.addColorStop(1, 'rgba(255, 138, 61, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(CORE.x, CORE.y, 120 * pulse, 0, TAU);
    context.fill();

    // Orbit ring with integrity arc.
    context.strokeStyle = 'rgba(255, 138, 61, 0.35)';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(CORE.x, CORE.y, CORE.radius + 16, 0, TAU);
    context.stroke();
    context.strokeStyle = core.integrity > 30 ? PALETTE.core : PALETTE.danger;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(CORE.x, CORE.y, CORE.radius + 16, -Math.PI / 2, -Math.PI / 2 + TAU * (core.integrity / 100));
    context.stroke();

    // The crystal itself: a slowly turning diamond with a bright heart.
    const turn = core.pulse * 0.5;
    polygon(CORE.x, CORE.y, CORE.radius * pulse, 4, turn);
    context.fillStyle = flash ? '#ffffff' : PALETTE.core;
    context.fill();
    context.strokeStyle = PALETTE.coreHot;
    context.lineWidth = 2;
    context.stroke();
    polygon(CORE.x, CORE.y, CORE.radius * 0.5 * pulse, 4, -turn);
    context.fillStyle = PALETTE.coreHot;
    context.fill();
  }

  function drawEnemy(enemy, elapsed) {
    const flash = enemy.hitFlash > 0;
    const color = flash ? '#ffffff' : PALETTE[enemy.kind];
    const heading = Math.atan2(enemy.vy, enemy.vx);
    context.save();
    context.translate(enemy.x, enemy.y);
    context.shadowColor = PALETTE[enemy.kind];
    context.shadowBlur = flash ? 0 : 12;

    if (enemy.kind === 'mite') {
      context.rotate(heading);
      context.beginPath();
      context.moveTo(enemy.radius + 4, 0);
      context.lineTo(-enemy.radius, -enemy.radius * 0.85);
      context.lineTo(-enemy.radius * 0.4, 0);
      context.lineTo(-enemy.radius, enemy.radius * 0.85);
      context.closePath();
      context.fillStyle = color;
      context.fill();
      context.shadowBlur = 0;
      context.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      context.lineWidth = 1.4;
      context.stroke();
      context.beginPath();
      context.arc(1, 0, 3, 0, TAU);
      context.fillStyle = flash ? PALETTE.mite : '#ffe3ee';
      context.fill();
    } else if (enemy.kind === 'weaver') {
      context.rotate(elapsed * 2 + enemy.phase);
      polygon(0, 0, enemy.radius + 2, 4, 0);
      context.fillStyle = color;
      context.fill();
      context.shadowBlur = 0;
      polygon(0, 0, enemy.radius * 0.45, 4, Math.PI / 4);
      context.fillStyle = '#1b1030';
      context.fill();
    } else if (enemy.kind === 'brute') {
      context.rotate(enemy.spin * elapsed * 0.4);
      polygon(0, 0, enemy.radius, 6, 0);
      context.fillStyle = color;
      context.fill();
      context.shadowBlur = 0;
      polygon(0, 0, enemy.radius * 0.62, 6, Math.PI / 6);
      context.fillStyle = '#2a1408';
      context.fill();
      polygon(0, 0, enemy.radius * 0.3, 6, 0);
      context.fillStyle = flash ? '#ffffff' : PALETTE.coreHot;
      context.fill();
      // Health arc.
      context.strokeStyle = '#ffffff';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(0, 0, enemy.radius + 7, -Math.PI / 2, -Math.PI / 2 + TAU * (enemy.hp / enemy.maxHp));
      context.stroke();
    } else {
      // Darter: a chevron that flashes while it aims, so the dash never comes from nowhere.
      context.rotate(heading);
      const aiming = enemy.mode === 'aim';
      if (aiming && Math.floor(elapsed * 14) % 2 === 0) context.fillStyle = '#ffffff';
      else context.fillStyle = color;
      context.beginPath();
      context.moveTo(enemy.radius + 6, 0);
      context.lineTo(-enemy.radius, -enemy.radius * 0.95);
      context.lineTo(-enemy.radius * 0.3, 0);
      context.lineTo(-enemy.radius, enemy.radius * 0.95);
      context.closePath();
      context.fill();
      context.shadowBlur = 0;
      context.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      context.lineWidth = 1.4;
      context.stroke();
      context.beginPath();
      context.arc(1, 0, 3, 0, TAU);
      context.fillStyle = '#fff6d8';
      context.fill();
    }
    context.restore();

    if (enemy.kind === 'darter' && enemy.mode === 'aim') {
      context.save();
      context.strokeStyle = 'rgba(255, 213, 79, 0.4)';
      context.lineWidth = 2;
      context.setLineDash([6, 8]);
      context.beginPath();
      context.moveTo(enemy.x, enemy.y);
      context.lineTo(enemy.x + Math.cos(heading) * 150, enemy.y + Math.sin(heading) * 150);
      context.stroke();
      context.restore();
    }
  }

  function drawShip(state) {
    const { ship } = state;
    // Blink while invulnerable after a hit.
    if (ship.invulnerable > 0 && Math.floor(ship.invulnerable * 12) % 2 === 0) return;
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    context.shadowColor = PALETTE.ship;
    context.shadowBlur = 16;

    // Hull: a sleek arrow with swept wings.
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-6, -6);
    context.lineTo(-14, -15);
    context.lineTo(-9, 0);
    context.lineTo(-14, 15);
    context.lineTo(-6, 6);
    context.closePath();
    context.fillStyle = PALETTE.ship;
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = '#dffaff';
    context.lineWidth = 1.6;
    context.stroke();

    // Lantern heart.
    context.beginPath();
    context.arc(2, 0, 4.6, 0, TAU);
    context.fillStyle = PALETTE.coreHot;
    context.fill();

    // Muzzle glow right after a shot.
    if (ship.fireTimer > SHIP.fireInterval - 0.045) {
      context.beginPath();
      context.arc(23, 0, 5, 0, TAU);
      context.fillStyle = 'rgba(220, 250, 255, 0.9)';
      context.fill();
    }
    context.restore();
  }

  function drawFx(state) {
    context.save();
    context.globalCompositeOperation = 'lighter';

    for (const bolt of state.bolts) {
      if (!bolt.active) continue;
      const angle = Math.atan2(bolt.vy, bolt.vx);
      context.strokeStyle = PALETTE.bolt;
      context.lineWidth = 4;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(bolt.x - Math.cos(angle) * 9, bolt.y - Math.sin(angle) * 9);
      context.lineTo(bolt.x + Math.cos(angle) * 5, bolt.y + Math.sin(angle) * 5);
      context.stroke();
      context.strokeStyle = '#ffffff';
      context.lineWidth = 1.8;
      context.beginPath();
      context.moveTo(bolt.x - Math.cos(angle) * 6, bolt.y - Math.sin(angle) * 6);
      context.lineTo(bolt.x + Math.cos(angle) * 4, bolt.y + Math.sin(angle) * 4);
      context.stroke();
    }

    for (const ember of state.embers) {
      if (!ember.active) continue;
      if (ember.life < 1.4 && Math.floor(ember.life * 8) % 2 === 0) continue;
      const glow = context.createRadialGradient(ember.x, ember.y, 0, ember.x, ember.y, 14);
      glow.addColorStop(0, 'rgba(255, 209, 102, 0.8)');
      glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(ember.x, ember.y, 14, 0, TAU);
      context.fill();
      context.fillStyle = PALETTE.ember;
      context.beginPath();
      context.arc(ember.x, ember.y, 3.6, 0, TAU);
      context.fill();
    }

    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
    context.restore();

    for (const item of state.popups) {
      if (!item.active) continue;
      context.globalAlpha = Math.min(1, item.life * 2.2);
      context.textBaseline = 'middle';
      text(item.text, item.x, item.y, item.size, item.color, 'center', 800);
    }
    context.globalAlpha = 1;
  }

  function drawHud(state) {
    // Top strip.
    context.fillStyle = 'rgba(5, 7, 18, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.hudHeight);
    context.fillStyle = 'rgba(255, 184, 77, 0.25)';
    context.fillRect(0, FIELD.hudHeight - 1, FIELD.width, 1);
    context.textBaseline = 'top';

    text(waveLabel(state.wave), 26, 14, 30, PALETTE.text, 'left', 800);
    text('EMBERCORE', 26, 50, 14, PALETTE.muted, 'left', 700);

    // Score, big and centred, with the multiplier and combo timer under it.
    text(scoreLabel(state.score), FIELD.width / 2, 6, 42, PALETTE.text, 'center', 800);
    const multText = state.multiplier > 1 ? `×${state.multiplier} COMBO` : '×1';
    text(multText, FIELD.width / 2, 50, 17, state.multiplier > 1 ? PALETTE.ember : PALETTE.muted, 'center', 800);
    if (state.comboTimer > 0) {
      const width = 120 * Math.min(1, state.comboTimer / 2.6);
      context.fillStyle = 'rgba(255, 209, 102, 0.85)';
      context.fillRect(FIELD.width / 2 - width / 2, 72, width, 4);
    }

    // Lives as ship pips in the top-right corner.
    text('LIVES', FIELD.width - 26, 14, 16, PALETTE.muted, 'right', 700);
    for (let index = 0; index < LIVES; index += 1) {
      const x = FIELD.width - 40 - index * 34;
      const y = 52;
      context.save();
      context.translate(x, y);
      context.rotate(-Math.PI / 2);
      context.beginPath();
      context.moveTo(13, 0);
      context.lineTo(-4, -4);
      context.lineTo(-9, -10);
      context.lineTo(-6, 0);
      context.lineTo(-9, 10);
      context.lineTo(-4, 4);
      context.closePath();
      context.fillStyle = index < state.lives ? PALETTE.ship : 'rgba(147, 160, 196, 0.25)';
      context.fill();
      context.restore();
    }

    // Core integrity bar, centred just below the score block.
    const barWidth = 300;
    const barX = FIELD.width / 2 - barWidth / 2;
    const barY = FIELD.hudHeight + 8;
    context.fillStyle = 'rgba(255, 255, 255, 0.12)';
    context.fillRect(barX, barY, barWidth, 8);
    context.fillStyle = state.core.integrity > 30 ? PALETTE.core : PALETTE.danger;
    context.fillRect(barX, barY, barWidth * (state.core.integrity / 100), 8);
    context.textBaseline = 'top';
    text('CORE', barX - 10, barY - 3, 13, PALETTE.muted, 'right', 700);
  }

  function drawBanner(state) {
    if (state.banner.timer <= 0) return;
    const alpha = Math.min(1, state.banner.timer * 2);
    context.save();
    context.globalAlpha = alpha;
    context.textBaseline = 'middle';
    context.shadowColor = PALETTE.core;
    context.shadowBlur = 22;
    text(state.banner.text, FIELD.width / 2, 210, 54, PALETTE.text, 'center', 800);
    context.shadowBlur = 0;
    if (state.banner.sub) text(state.banner.sub, FIELD.width / 2, 252, 22, PALETTE.ember, 'center', 700);
    context.restore();
  }

  function drawPanel(title, titleColor, lines, prompt) {
    const width = 700;
    const height = 120 + lines.length * 32 + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'middle';
    context.shadowColor = titleColor;
    context.shadowBlur = 18;
    text(title, FIELD.width / 2, y + 58, 52, titleColor, 'center', 800);
    context.shadowBlur = 0;
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 120 + index * 32, 21, PALETTE.text, 'center', 600);
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.ember, 'center', 800);
  }

  /** Paint one frame: the arena, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);

    const shakeX = state.shake > 0 ? Math.sin(state.elapsed * 91) * state.shake * 0.7 : 0;
    const shakeY = state.shake > 0 ? Math.cos(state.elapsed * 83) * state.shake * 0.7 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);

    drawBackground(state.elapsed);
    drawCore(state);
    for (const enemy of state.enemies) if (enemy.active) drawEnemy(enemy, state.elapsed);
    if (screen !== SCREEN_TITLE) drawShip(state);
    drawFx(state);

    // Vignette.
    const vignette = context.createRadialGradient(
      FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.42,
      FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.95,
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
    context.fillStyle = vignette;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    if (screen === SCREEN_TITLE) {
      drawPanel('EMBERCORE', PALETTE.core, [
        'The void-shapes are coming for the Ember Core.',
        'Fly with WASD or arrows. Aim with the mouse, hold to fire.',
        'Chain kills for a multiplier. Gather embers. Guard the core.',
        bestLabel(best),
      ], 'CLICK OR PRESS SPACE TO DEFEND');
      return;
    }

    drawHud(state);
    drawBanner(state);

    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', PALETTE.ship, ['The shapes hold their breath.'], 'PRESS P TO RESUME');
    } else if (screen === SCREEN_OVER) {
      drawPanel('GAME OVER', PALETTE.danger, [
        state.coreDown ? 'The Ember Core has fallen.' : 'Your lantern-ship was lost.',
        `FINAL SCORE  ${finalLabel(state.score)}`,
        reachedLabel(state.wave),
        bestLabel(best),
      ], 'CLICK OR PRESS SPACE TO PLAY AGAIN');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}
