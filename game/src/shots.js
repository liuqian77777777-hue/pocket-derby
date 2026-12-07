// The screenshot scenes behind ?shot=kickoff|play|goal|end. Each one plays the real
// rules forward from a fresh match for a fixed stretch, steered by the same AI that
// drives every player in a real game, so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { BALL, MATCH_SECONDS, PITCH, STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

/** Step the world with the AI driving every player. Returns the events of the step. */
function autoStep(world, dt) {
  return world.step(dt, null, true);
}

/**
 * Set `world` to the named scene (kickoff, play, goal or end; any other name is
 * kickoff) and return the screen to draw over it and the best result to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.resetMatch();

  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    for (let i = 0; i < 0.4 / STEP; i += 1) autoStep(world, STEP);
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'play') {
    const attackLine = PITCH.x + PITCH.width * 0.75;
    for (let i = 0; i < 45 / STEP; i += 1) {
      autoStep(world, STEP);
      const b = state.ball;
      if (b.owner && b.owner.team === 'home' && b.x > attackLine) break;
      if (state.phase === 'goal' || state.phase === 'fulltime') break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'goal') {
    let scored = false;
    for (let i = 0; i < 75 / STEP; i += 1) {
      const events = autoStep(world, STEP);
      if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) {
        scored = true;
        break;
      }
      if (state.phase === 'fulltime') break;
    }
    if (!scored) {
      // No goal came in 75 seconds of open play: set up a real shot on goal from
      // 230 pixels out and let the rules finish it, so the frame still shows a goal.
      const b = state.ball;
      const goalX = PITCH.x + PITCH.width;
      const goalY = PITCH.y + PITCH.height / 2;
      b.owner = null;
      b.receiver = null;
      b.x = goalX - 230;
      b.y = goalY + 30;
      const dx = goalX - b.x;
      const dy = goalY - b.y;
      const len = Math.hypot(dx, dy) || 1;
      b.vx = (dx / len) * BALL.shootSpeed;
      b.vy = (dy / len) * BALL.shootSpeed;
      b.lastTouch = 'home';
      for (let i = 0; i < 3 / STEP; i += 1) {
        const events = autoStep(world, STEP);
        if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) {
          scored = true;
          break;
        }
      }
    }
    if (scored) {
      for (let i = 0; i < 0.7 / STEP; i += 1) autoStep(world, STEP);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }

  // end: play the whole 90 seconds.
  for (let i = 0; i < (MATCH_SECONDS + 30) / STEP; i += 1) {
    const events = autoStep(world, STEP);
    if (events & EVENT_FULLTIME) break;
  }
  return { screen: SCREEN_OVER, best: 0 };
}
