// Pocket Derby boot and the one loop: input is read every frame, the world advances
// in fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title, play,
// paused and full time.
//
// ?seed=N fixes the match. ?shot=kickoff|play|goal|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_KICK, EVENT_PASS } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

// A failed load or a runtime error shows up in the document title, so a headless
// screenshot run can tell a broken build from a good one at a glance.
window.addEventListener('error', (event) => {
  document.title = `ERR: ${event.message}`;
});

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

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
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    world.resetMatch();
    audio.whistle(false);
    screen = SCREEN_PLAY;
    announce('Playing. Ember Foxes versus Azure Waves, 90 seconds.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.whistle(true);
    const margin = world.state.scoreHome - world.state.scoreAway;
    if (margin > 0 && margin > best) {
      best = margin;
      saveBest(best);
    }
    announce(`Full time. Ember Foxes ${world.state.scoreHome}, Azure Waves ${world.state.scoreAway}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL_HOME) {
      audio.goal();
      announce(`Goal for Ember Foxes. ${world.state.scoreHome} to ${world.state.scoreAway}.`);
    } else if (events & EVENT_GOAL_AWAY) {
      audio.goal();
      announce(`Goal for Azure Waves. ${world.state.scoreHome} to ${world.state.scoreAway}.`);
    } else if (events & EVENT_PASS) {
      audio.pass();
    } else if (events & EVENT_KICK) {
      audio.kick(true);
    }
    if (events & EVENT_FULLTIME) endGame();
  }

  // Advance the world by the accumulated frame time, using one read of the input.
  // Pass and shoot are one-shot actions: they fire on the first fixed step only.
  function step(actions) {
    const dir = input.direction();
    const human = {
      mx: dir.x,
      my: dir.y,
      sprint: input.sprinting(),
      pass: !!(actions & ACTION_PASS),
      shoot: !!(actions & ACTION_SHOOT),
      mouseX: input.mouse.x,
      mouseY: input.mouse.y,
    };
    let first = true;
    while (accumulator >= STEP && screen === SCREEN_PLAY) {
      const events = world.step(STEP, human, false);
      handleEvents(events);
      accumulator -= STEP;
      if (first) {
        human.pass = false;
        human.shoot = false;
        first = false;
      }
      if (screen !== SCREEN_PLAY) break;
    }
    if (screen === SCREEN_PLAY) accumulator = Math.max(0, accumulator);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) audio.unlock();
    if (screen === SCREEN_TITLE && (actions & ACTION_CONFIRM)) startGame();
    else if (screen === SCREEN_OVER && (actions & ACTION_CONFIRM)) startGame();
    else if (screen === SCREEN_PLAY && (actions & ACTION_PAUSE)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) step(actions);
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Pocket Derby. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
