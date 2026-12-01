// The game itself: the ship, its sparks, the falling embers, the chain reaction,
// waves, lives and power-ups. The renderer only paints this state; nothing here
// touches the canvas.
//
// The hook: a spark that hits an ember lights it, and the burning ember lights
// every same-colour ember near it, each one paying more than the last. Waiting
// for a cluster to grow pays far more than picking embers off one by one — but
// any ember that reaches the kindling line at the bottom costs a life.

import { EMBER, EMBER_COLORS, FIELD, LIVES, POWERUP, POWERUP_CHAIN, SHIP, SPARK, STEP, WAVE } from './config.js';

export const EVENT_BREACH = 1;
export const EVENT_OVER = 2;
export const EVENT_WAVE = 4;
export const EVENT_POWERUP = 8;

const POWERUP_TYPES = ['nova', 'slow', 'shield'];

export function createWorld(random) {
  const state = freshState();

  function freshState() {
    return {
      score: 0,
      lives: LIVES,
      wave: 1,
      time: 0,
      ship: {
        x: FIELD.width / 2,
        y: SHIP.y,
        cooldown: 0,
        shield: false,
        slowUntil: 0,
        invulnerableUntil: 0,
      },
      sparks: [],
      embers: [],
      particles: [],
      floaters: [],
      powerups: [],
      spawnQueue: 0,
      spawnTimer: 0,
      banner: null,
      bannerTtl: 0,
      shake: 0,
      /** Embers lit by the chain still burning, in the current cascade. */
      cascade: null,
      /** Length of the chain that just finished, for the announcer. */
      lastChain: 0,
      over: false,
    };
  }

  /** How many ember colours this wave plays with. */
  function colorsForWave(wave) {
    const count = WAVE.colorsAtWave[Math.min(wave - 1, WAVE.colorsAtWave.length - 1)];
    return EMBER_COLORS.slice(0, count);
  }

  function fallSpeed(wave) {
    return Math.min(EMBER.baseFall + EMBER.fallPerWave * (wave - 1), EMBER.maxFall);
  }

  function spawnInterval(wave) {
    return Math.max(WAVE.spawnInterval - WAVE.spawnPerWave * (wave - 1), WAVE.minSpawnInterval);
  }

  function clustersForWave(wave) {
    return Math.min(WAVE.baseClusters + WAVE.clustersPerWave * (wave - 1), WAVE.maxClusters);
  }

  /** One cluster: a tight blob of same-colour embers just above the field. */
  function spawnCluster() {
    const colors = colorsForWave(state.wave);
    const color = random.int(0, colors.length - 1);
    const count = random.int(WAVE.clusterMin, WAVE.clusterMax);
    const centreX = random.range(90, FIELD.width - 90);
    const fall = fallSpeed(state.wave) * random.range(0.9, 1.15);
    for (let i = 0; i < count; i += 1) {
      state.embers.push({
        x: centreX + random.range(-64, 64),
        y: random.range(-140, -30) - i * 8,
        r: EMBER.radius * random.range(0.85, 1.15),
        color,
        fall,
        wobble: random.range(0, Math.PI * 2),
        wobbleSpeed: random.range(0.6, 1.4),
        active: true,
        igniting: false,
        fuse: 0,
        depth: 0,
      });
    }
  }

  function burstParticles(x, y, colorIndex) {
    const color = EMBER_COLORS[colorIndex];
    for (let i = 0; i < 10; i += 1) {
      const angle = random.range(0, Math.PI * 2);
      const speed = random.range(60, 260);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        ttl: random.range(0.35, 0.7),
        maxTtl: 0.7,
        color: i % 3 === 0 ? '#ffffff' : color.glow,
        size: random.range(2, 5),
      });
    }
  }

  function addFloater(x, y, text, color) {
    state.floaters.push({ x, y, text, ttl: 1.1, color: color ?? '#ffffff' });
  }

  /** Light an ember: it burns for its fuse, then bursts and lights its neighbours. */
  function ignite(ember, depth) {
    if (!ember.active || ember.igniting) return;
    ember.igniting = true;
    ember.depth = depth;
    ember.fuse = depth === 1 ? EMBER.fuse : EMBER.hopFuse;
    if (state.cascade === null) state.cascade = { total: 0, lastX: ember.x, lastY: ember.y };
  }

  function burst(ember) {
    ember.active = false;
    ember.igniting = false;
    const pay = EMBER.chainPay * ember.depth;
    state.score += pay;
    addFloater(ember.x, ember.y - 10, `+${pay}`, EMBER_COLORS[ember.color].glow);
    burstParticles(ember.x, ember.y, ember.color);
    if (state.cascade !== null) {
      state.cascade.total += 1;
      state.cascade.lastX = ember.x;
      state.cascade.lastY = ember.y;
    }
    // Light every same-colour ember close enough to catch fire.
    for (const other of state.embers) {
      if (!other.active || other.igniting || other.color !== ember.color) continue;
      const dx = other.x - ember.x;
      const dy = other.y - ember.y;
      if (dx * dx + dy * dy <= EMBER.chainRadius * EMBER.chainRadius) ignite(other, ember.depth + 1);
    }
  }

  function dropPowerup(x, y) {
    state.powerups.push({
      x: Math.min(Math.max(x, 30), FIELD.width - 30),
      y,
      type: random.pick(POWERUP_TYPES),
      active: true,
    });
  }

  function applyPowerup(type) {
    if (type === 'nova') {
      // Light every ember of the colour most common on screen.
      const counts = EMBER_COLORS.map(() => 0);
      for (const ember of state.embers) if (ember.active) counts[ember.color] += 1;
      let bestColor = 0;
      for (let i = 1; i < counts.length; i += 1) if (counts[i] > counts[bestColor]) bestColor = i;
      for (const ember of state.embers) {
        if (ember.active && ember.color === bestColor) ignite(ember, 1);
      }
      addFloater(state.ship.x, state.ship.y - 40, 'NOVA!', '#ffd27a');
    } else if (type === 'slow') {
      state.ship.slowUntil = state.time + POWERUP.slowSeconds;
      addFloater(state.ship.x, state.ship.y - 40, 'SLOW TIME', '#8ef1ff');
    } else {
      state.ship.shield = true;
      addFloater(state.ship.x, state.ship.y - 40, 'SHIELD!', '#d3a9ff');
    }
  }

  function startWave(wave) {
    state.wave = wave;
    state.spawnQueue = clustersForWave(wave);
    state.spawnTimer = 0.6;
    state.banner = `WAVE ${wave}`;
    state.bannerTtl = 1.6;
  }

  function reset() {
    const fresh = freshState();
    for (const key of Object.keys(fresh)) state[key] = fresh[key];
    startWave(1);
  }

  /**
   * Advance the world one fixed step. `steer` is -1, 0 or 1 from the keys;
   * `targetX` is a field x the ship chases with the pointer, when given.
   * `firing` holds a spark button down. Returns EVENT_* flags for the loop
   * to announce and score with.
   */
  function step(dt, steer, firing, attract, targetX) {
    let events = 0;
    state.time += dt;
    if (state.bannerTtl > 0) state.bannerTtl -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 3);
    const ship = state.ship;
    if (ship.cooldown > 0) ship.cooldown -= dt;

    // The ship steers by keys, or chases the pointer when it has one.
    if (typeof targetX === 'number') {
      const delta = targetX - ship.x;
      const move = Math.max(-SHIP.speed * 1.25 * dt, Math.min(SHIP.speed * 1.25 * dt, delta));
      ship.x += move;
    } else {
      ship.x += steer * SHIP.speed * dt;
    }
    ship.x = Math.max(SHIP.width / 2, Math.min(FIELD.width - SHIP.width / 2, ship.x));

    // Fire a spark while the button is held, at the fire rate.
    if (firing && !attract && ship.cooldown <= 0) {
      state.sparks.push({ x: ship.x, y: ship.y - SHIP.height / 2, active: true });
      ship.cooldown = SHIP.fireCooldown;
    }

    // Sparks fly up and light the first ember they touch.
    for (const spark of state.sparks) {
      if (!spark.active) continue;
      spark.y -= SPARK.speed * dt;
      if (spark.y < -SPARK.height) {
        spark.active = false;
        continue;
      }
      for (const ember of state.embers) {
        if (!ember.active || ember.igniting) continue;
        const dx = spark.x - ember.x;
        const dy = spark.y - ember.y;
        const reach = ember.r + 8;
        if (dx * dx + dy * dy <= reach * reach) {
          spark.active = false;
          ignite(ember, 1);
          break;
        }
      }
    }
    state.sparks = state.sparks.filter((s) => s.active);

    // Burning embers count down, burst, and light their neighbours.
    for (const ember of state.embers) {
      if (!ember.active || !ember.igniting) continue;
      ember.fuse -= dt;
      if (ember.fuse <= 0) burst(ember);
    }
    // Re-scan: a burst this step may have lit neighbours the loop already passed.
    const anyIgniting = state.embers.some((ember) => ember.active && ember.igniting);
    // A finished cascade of five or more drops a power-up where it ended.
    if (state.cascade !== null && !anyIgniting) {
      state.lastChain = state.cascade.total;
      if (state.cascade.total >= POWERUP_CHAIN) dropPowerup(state.cascade.lastX, state.cascade.lastY);
      state.cascade = null;
    }

    // Embers drift down, wobbling side to side; slow time halves their fall.
    const slow = state.time < ship.slowUntil;
    const fallFactor = slow ? POWERUP.slowFactor : 1;
    for (const ember of state.embers) {
      if (!ember.active) continue;
      ember.wobble += ember.wobbleSpeed * dt;
      ember.y += ember.fall * fallFactor * dt;
      ember.x += Math.sin(ember.wobble) * 14 * dt;
      if (ember.y + ember.r >= FIELD.kindleY) {
        ember.active = false;
        if (attract) continue;
        if (ship.shield) {
          ship.shield = false;
          addFloater(ember.x, FIELD.kindleY - 30, 'SHIELD!', '#d3a9ff');
          burstParticles(ember.x, FIELD.kindleY - 10, ember.color);
        } else if (state.time >= ship.invulnerableUntil) {
          state.lives -= 1;
          state.shake = 1;
          events |= EVENT_BREACH;
          ship.invulnerableUntil = state.time + SHIP.invulnerable;
          if (state.lives <= 0) {
            state.over = true;
            events |= EVENT_OVER;
          }
        }
      }
    }
    state.embers = state.embers.filter((e) => e.active);

    // Power-ups fall and are caught by flying under them.
    for (const powerup of state.powerups) {
      if (!powerup.active) continue;
      powerup.y += POWERUP.fall * dt;
      if (powerup.y > FIELD.kindleY + 30) {
        powerup.active = false;
        continue;
      }
      if (!attract && Math.abs(powerup.x - ship.x) < 46 && Math.abs(powerup.y - ship.y) < 34) {
        powerup.active = false;
        applyPowerup(powerup.type);
        events |= EVENT_POWERUP;
      }
    }
    state.powerups = state.powerups.filter((p) => p.active);

    // Sparks and embers leave short-lived debris behind them.
    for (const particle of state.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 160 * dt;
      particle.ttl -= dt;
    }
    state.particles = state.particles.filter((p) => p.ttl > 0);
    for (const floater of state.floaters) {
      floater.y -= 34 * dt;
      floater.ttl -= dt;
    }
    state.floaters = state.floaters.filter((f) => f.ttl > 0);

    // Waves: spawn the queue, then wait for the field to clear before the next.
    // This runs in attract mode too, so embers drift behind the title screen;
    // there a breach just lets the ember go, and no power-up is ever caught.
    if (!state.over) {
      if (state.spawnQueue > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          spawnCluster();
          state.spawnQueue -= 1;
          state.spawnTimer = spawnInterval(state.wave);
        }
      } else if (state.embers.length === 0) {
        // The next wave waits for the embers only: a power-up still falling
        // after the last ember bursts must not hold the game up on an empty field.
        startWave(state.wave + 1);
        events |= EVENT_WAVE;
      }
    }
    return events;
  }

  return { state, reset, step, startWave, colorsForWave, fallSpeed };
}
