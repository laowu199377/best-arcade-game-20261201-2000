// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Neon embers with a glow, a kindler ship, floating
// score popups, and the HUD: wave at the top left, score at the top centre,
// lives as hearts at the top right.

import { EMBER_COLORS, FIELD, FONT, LIVES, PALETTE, POWERUP, SHIP } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The panel's width; its height grows with its lines. */
const PANEL = { width: 640, top: 120, line: 34, bottom: 64 };
const HEART_SIZE = 11;
const HEART_GAP = 8;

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
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const reachedLabel = cachedLabel('REACHED WAVE ');

  // The backdrop's stars are fixed at boot, so the sky never shimmers between frames.
  const stars = [];
  const starRandom = createRandom(20261201);
  for (let i = 0; i < 110; i += 1) {
    stars.push({
      x: starRandom.range(0, FIELD.width),
      y: starRandom.range(0, FIELD.height),
      r: starRandom.range(0.6, 1.8),
      alpha: starRandom.range(0.25, 0.8),
    });
  }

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

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight ?? ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawHeart(x, y, size, filled) {
    context.save();
    context.translate(x, y);
    context.scale(size / 10, size / 10);
    context.beginPath();
    context.moveTo(0, 3);
    context.bezierCurveTo(-6, -3, -11, 2, 0, 9);
    context.bezierCurveTo(11, 2, 6, -3, 0, 3);
    context.closePath();
    context.fillStyle = filled ? '#ff5a6e' : 'rgba(255, 90, 110, 0.18)';
    context.fill();
    context.restore();
  }

  function drawEmber(ember) {
    const color = EMBER_COLORS[ember.color];
    const burning = ember.igniting;
    const pulse = burning ? 1 + 0.25 * Math.sin(ember.fuse * 40) : 1;
    const r = ember.r * pulse;
    const glow = context.createRadialGradient(ember.x, ember.y, r * 0.2, ember.x, ember.y, r * 2.1);
    glow.addColorStop(0, color.glow);
    glow.addColorStop(0.45, color.fill);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.globalAlpha = burning ? 0.95 : 0.55;
    context.fillStyle = glow;
    context.beginPath();
    context.arc(ember.x, ember.y, r * 2.1, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.fillStyle = color.fill;
    context.beginPath();
    context.arc(ember.x, ember.y, r, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(ember.x - r * 0.3, ember.y - r * 0.3, r * 0.32, 0, Math.PI * 2);
    context.fill();
    if (burning) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(ember.x, ember.y, r + 4, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawShip(ship, time) {
    const blink = time < ship.invulnerableUntil && Math.floor(time * 10) % 2 === 0;
    if (blink) return;
    const x = ship.x;
    const y = ship.y;
    // Exhaust flame, flickering.
    const flame = 10 + Math.sin(time * 31) * 4;
    context.fillStyle = '#ff9a3d';
    context.beginPath();
    context.moveTo(x - 7, y + SHIP.height / 2);
    context.lineTo(x, y + SHIP.height / 2 + flame);
    context.lineTo(x + 7, y + SHIP.height / 2);
    context.closePath();
    context.fill();
    // The kindler: a swept arrowhead with a lit core.
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(x, y - SHIP.height / 2);
    context.lineTo(x + SHIP.width / 2, y + SHIP.height / 2);
    context.lineTo(x, y + SHIP.height / 2 - 8);
    context.lineTo(x - SHIP.width / 2, y + SHIP.height / 2);
    context.closePath();
    context.fill();
    context.fillStyle = '#ff5a4e';
    context.beginPath();
    context.arc(x, y - 2, 5, 0, Math.PI * 2);
    context.fill();
    if (ship.shield) {
      context.strokeStyle = '#d3a9ff';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x, y, SHIP.width / 2 + 12, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawSpark(spark) {
    context.fillStyle = PALETTE.spark;
    context.fillRect(spark.x - 3, spark.y - 9, 6, 18);
    context.fillStyle = '#ffffff';
    context.fillRect(spark.x - 1.5, spark.y - 12, 3, 24);
  }

  function drawPowerup(powerup) {
    const y = powerup.y;
    const bob = Math.sin(y * 0.05) * 2;
    context.save();
    context.translate(powerup.x, y + bob);
    context.fillStyle = '#17172e';
    context.strokeStyle = '#ffd27a';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(0, 0, POWERUP.radius, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.fillStyle = '#ffd27a';
    context.font = `bold 17px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const letter = powerup.type === 'nova' ? 'N' : powerup.type === 'slow' ? 'S' : 'H';
    context.fillText(letter, 0, 1);
    context.restore();
  }

  function drawHud(state, screen, muted) {
    // Top bar: wave left, score centre, lives right.
    text(waveLabel(state.wave), 28, 46, 24, PALETTE.text, 'left', 'bold');
    text(scoreLabel(state.score), FIELD.width / 2, 50, 34, PALETTE.text, 'center', 'bold');
    const totalWidth = LIVES * (HEART_SIZE * 2 + HEART_GAP) - HEART_GAP;
    let hx = FIELD.width - 28 - totalWidth;
    for (let i = 0; i < LIVES; i += 1) {
      drawHeart(hx + HEART_SIZE, 40, HEART_SIZE, i < state.lives);
      hx += HEART_SIZE * 2 + HEART_GAP;
    }
    // Slow-time and mute badges sit under the hearts.
    if (state.time < state.ship.slowUntil) {
      const left = Math.ceil(state.ship.slowUntil - state.time);
      text(`SLOW ${left}s`, FIELD.width - 28, 78, 17, '#8ef1ff', 'right');
    }
    if (muted) text('MUTED', FIELD.width - 28, 102, 17, PALETTE.muted, 'right');
    if (screen === SCREEN_PLAY && state.banner !== null && state.bannerTtl > 0) {
      const alpha = Math.min(1, state.bannerTtl);
      context.save();
      context.globalAlpha = alpha;
      text(state.banner, FIELD.width / 2, 300, 54, '#ffd27a', 'center', 'bold');
      context.restore();
    }
  }

  function drawPanel(lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10, 10, 26, 0.82)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    lines.forEach((line, index) => {
      text(line.text, FIELD.width / 2, y + PANEL.top + index * PANEL.line, line.size, line.color, 'center', line.weight);
    });
    text(prompt, FIELD.width / 2, y + height - 26, 20, PALETTE.muted, 'center');
  }

  function drawField(state, screen, best, muted) {
    // Sky, stars and the kindling line the embers must never reach.
    const sky = context.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, PALETTE.sky);
    sky.addColorStop(0.75, PALETTE.horizon);
    sky.addColorStop(1, '#241536');
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const star of stars) {
      context.globalAlpha = star.alpha;
      context.fillStyle = '#ffffff';
      context.fillRect(star.x, star.y, star.r, star.r);
    }
    context.globalAlpha = 1;
    const lineGlow = 0.5 + 0.3 * Math.sin(state.time * 2.4);
    context.fillStyle = `rgba(255, 120, 71, ${0.25 + lineGlow * 0.2})`;
    context.fillRect(0, FIELD.kindleY - 26, FIELD.width, 26);
    context.fillStyle = PALETTE.kindle;
    context.fillRect(0, FIELD.kindleY, FIELD.width, 3);
    text('KINDLING LINE — DO NOT LET EMBERS CROSS IT', FIELD.width / 2, FIELD.kindleY + 24, 13, 'rgba(255, 150, 110, 0.75)', 'center');

    for (const powerup of state.powerups) drawPowerup(powerup);
    for (const ember of state.embers) drawEmber(ember);
    for (const spark of state.sparks) drawSpark(spark);
    for (const particle of state.particles) {
      context.globalAlpha = Math.max(0, particle.ttl / particle.maxTtl);
      context.fillStyle = particle.color;
      context.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    context.globalAlpha = 1;
    for (const floater of state.floaters) {
      context.globalAlpha = Math.min(1, floater.ttl);
      text(floater.text, floater.x, floater.y, 22, floater.color, 'center', 'bold');
    }
    context.globalAlpha = 1;

    if (screen !== SCREEN_TITLE) drawShip(state.ship, state.time);
    drawHud(state, screen, muted);
  }

  function draw(state, screen, best, muted) {
    resize();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    // A hit shakes the whole field for a beat.
    if (state.shake > 0) {
      const magnitude = state.shake * 7;
      context.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
    }
    drawField(state, screen, best, muted);
    if (screen === SCREEN_TITLE) {
      drawPanel([
        { text: 'EMBER CHAIN', size: 58, color: '#ffd27a', weight: 'bold' },
        { text: 'Light one ember — and watch the whole cluster catch fire.', size: 22, color: PALETTE.text },
        { text: 'Chains pay more the deeper they run.', size: 20, color: PALETTE.muted },
        { text: 'Nothing may cross the kindling line.', size: 20, color: PALETTE.muted },
        { text: 'Move:  ← →  or mouse    Fire:  Space or click    Pause:  P    Mute:  M', size: 19, color: PALETTE.text },
        { text: best > 0 ? `BEST ${best}` : 'No best score yet — light the first chain.', size: 20, color: '#8ef1ff' },
      ], 'Press Space or click to start');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel([
        { text: 'PAUSED', size: 44, color: PALETTE.text, weight: 'bold' },
        { text: `Score ${state.score}   •   Wave ${state.wave}   •   ${state.lives} ${state.lives === 1 ? 'life' : 'lives'} left`, size: 22, color: PALETTE.muted },
      ], 'Press P or Space to keep playing');
    } else if (screen === SCREEN_OVER) {
      drawPanel([
        { text: 'GAME OVER', size: 52, color: '#ff5a4e', weight: 'bold' },
        { text: finalLabel(state.score), size: 30, color: PALETTE.text, weight: 'bold' },
        { text: bestLabel(Math.max(best, state.score)), size: 22, color: '#8ef1ff' },
        { text: reachedLabel(state.wave), size: 22, color: PALETTE.muted },
        { text: 'The last ember crossed the line. The chain is yours to rebuild.', size: 19, color: PALETTE.muted },
      ], 'Press Space or click to play again');
    }
  }

  return { draw, resize };
}
