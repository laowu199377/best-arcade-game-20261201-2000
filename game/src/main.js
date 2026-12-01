// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and game over.
//
// ?seed=N fixes the ember pattern. ?shot=start|play|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?selftest=1 plays a whole game with the
// autopilot and reports the result in the document title, for a headless check.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BREACH, EVENT_OVER, EVENT_POWERUP, EVENT_WAVE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Seconds the self-test plays before it calls the game, win or lose. */
const SELFTEST_LIMIT = 240;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

/** Test hook: read the live state from a headless driver without touching the game. */
window.__emberState = function emberState() {
  return {
    score: world.state.score,
    lives: world.state.lives,
    wave: world.state.wave,
    embers: world.state.embers.length,
    sparks: world.state.sparks.length,
    over: world.state.over,
  };
};

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, audio.isMuted());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** The screenshot autopilot, shared by the staged scenes and the self-test. */
function autopilotMove(state) {
  let target = null;
  for (const ember of state.embers) {
    if (!ember.active || ember.igniting) continue;
    if (target === null || ember.y > target.y) target = ember;
  }
  if (target === null) return { steer: 0, firing: false };
  const dx = target.x - state.ship.x;
  const steer = dx > 12 ? 1 : dx < -12 ? -1 : 0;
  return { steer, firing: Math.abs(dx) < 26 && target.y < state.ship.y - 60 };
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let selftestSeconds = 0;
  let selftestStarted = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce(`Playing. ${world.state.lives} lives. Light the embers before they cross the line.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.over();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Score ${world.state.score}. Best ${best}. Wave ${world.state.wave}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title screen drifts embers behind the panel: ambience, no stakes.
      world.step(STEP, 0, false, true);
      return;
    }
    const firing = input.firing();
    const pointerX = input.pointerX();
    // The pointer's CSS x back into field coordinates: the renderer scales the
    // 1280-wide field to fit and centres it, so undo that same transform.
    let targetX;
    if (pointerX !== null) {
      const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
      const offsetX = (window.innerWidth - FIELD.width * scale) / 2;
      targetX = (pointerX - offsetX) / scale;
    }
    const events = world.step(STEP, input.direction(), firing, false, targetX);
    if (events & EVENT_BREACH) {
      audio.breach();
      announce(world.state.lives === 1 ? 'An ember crossed the line. 1 life left.' : `An ember crossed the line. ${world.state.lives} lives left.`);
    }
    if (events & EVENT_WAVE) {
      audio.wave();
      announce(`Wave ${world.state.wave}.`);
    }
    if (events & EVENT_POWERUP) audio.powerup();
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (selftest) {
      // The self-test plays itself: start, then steer with the autopilot.
      if (!selftestStarted && screen === SCREEN_TITLE) {
        startGame();
        selftestStarted = true;
      }
      if (screen === SCREEN_PLAY) {
        while (accumulator >= STEP && screen === SCREEN_PLAY) {
          const move = autopilotMove(world.state);
          const events = world.step(STEP, move.steer, move.firing, false);
          if (events & EVENT_OVER) endGame();
          accumulator -= STEP;
          selftestSeconds += STEP;
        }
        accumulator = 0;
      } else {
        accumulator = 0;
      }
      renderer.draw(world.state, screen, best, audio.isMuted());
      if (screen === SCREEN_OVER || selftestSeconds >= SELFTEST_LIMIT) {
        document.title = `SELFTEST score=${world.state.score} wave=${world.state.wave} lives=${world.state.lives} over=${world.state.over}`;
        window.__shotReady = true;
      }
      return;
    }
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, audio.isMuted());
  }

  // Leaving the tab pauses a running game rather than letting embers fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Chain. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
