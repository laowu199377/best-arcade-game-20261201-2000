// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot, so the frame is what a short game really looks like and the
// same seed always gives the same frame.
//
// The autopilot chases the lowest ember it can light and fires when it is lined
// up; the play scene looks well ahead and keeps its lives, the end scene looks
// only a moment ahead and never fires, so it is caught out once the embers speed
// up, as a hurried player is.

import { FIELD, SHIP, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 45;
const END_LIMIT_SECONDS = 600;
const HORIZON_PLAY = 0.8;
const HORIZON_END = 0.2;

/**
 * Steer toward `targetX` and say whether to fire: fire when the ship is close
 * under a live ember and the spark's path is clear of nothing (sparks only stop
 * at embers, so alignment is all it takes).
 */
function autopilot(state, horizon) {
  const ship = state.ship;
  // The lowest ember that is still above the ship is the one to light.
  let target = null;
  for (const ember of state.embers) {
    if (!ember.active || ember.igniting) continue;
    if (target === null || ember.y > target.y) target = ember;
  }
  // An ember about to cross the line right above the ship: step aside.
  let dodge = 0;
  for (const ember of state.embers) {
    if (!ember.active || ember.igniting) continue;
    const fallLeft = FIELD.kindleY - (ember.y + ember.r);
    const timeLeft = fallLeft / Math.max(1, ember.fall);
    if (timeLeft < horizon && Math.abs(ember.x - ship.x) < 70) {
      dodge = ember.x < ship.x ? 1 : -1;
      break;
    }
  }
  if (dodge !== 0) return { steer: dodge, firing: false };
  if (target === null) return { steer: 0, firing: false };
  const dx = target.x - ship.x;
  const steer = dx > 12 ? 1 : dx < -12 ? -1 : 0;
  const firing = Math.abs(dx) < 26 && target.y < ship.y - 60;
  return { steer, firing };
}

/** The end scene's pilot: it drifts, never fires, and lets the embers win. */
function idlePilot(state) {
  return { steer: 0, firing: false };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, 0, false, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const pilot = name === 'end' ? idlePilot : autopilot;
  const horizon = name === 'end' ? HORIZON_END : HORIZON_PLAY;
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const busy = name !== 'end';
  for (let i = 0; i < limit / STEP; i += 1) {
    // The end scene plays properly first, so the game over shows a real score,
    // then stops firing and lets the embers win.
    const move = name === 'end' && i * STEP < 18 ? autopilot(world.state, HORIZON_PLAY) : pilot(world.state, horizon);
    if (world.step(STEP, move.steer, move.firing, false) & EVENT_OVER) break;
    // A play scene is only worth the frame when the field is busy: embers on
    // screen, sparks in flight and points already banked.
    if (busy && world.state.embers.length >= 6 && world.state.sparks.length >= 1 && world.state.score > 100) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
