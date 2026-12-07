// Pocket Derby's rules: players, the ball, goals, throw-ins, goal kicks, corners,
// the 90-second clock and the goal celebration. No DOM here: the world is pure
// numbers, so a screenshot scene can play it forward from a seed.

import { BALL, FORMATION, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS } from './config.js';
import { decidePlayer } from './ai.js';

export const EVENT_NONE = 0;
export const EVENT_KICK = 1;
export const EVENT_PASS = 2;
export const EVENT_BOUNCE = 4;
export const EVENT_GOAL_HOME = 8;
export const EVENT_GOAL_AWAY = 16;
export const EVENT_OUT = 32;
export const EVENT_FULLTIME = 64;
export const EVENT_WHISTLE = 128;

const GOAL_CELEBRATION = 2.2;
const RESTART_FREEZE = 0.9;
const SWITCH_COOLDOWN = 0.35;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a team lines up: formation fractions, mirrored for the away team. */
function anchor(team, slot) {
  const f = FORMATION[slot];
  const x = team === 'home' ? f.x : 1 - f.x;
  return {
    x: PITCH.x + x * PITCH.width,
    y: PITCH.y + f.y * PITCH.height,
  };
}

function makePlayer(team, num, slot) {
  const a = anchor(team, slot);
  return {
    team,
    num,
    role: FORMATION[slot].role,
    slot,
    x: a.x,
    y: a.y,
    vx: 0,
    vy: 0,
    faceX: team === 'home' ? 1 : -1,
    faceY: 0,
    stamina: PLAYER.staminaMax,
    stealTimer: 0,
    settleTimer: 0,
  };
}

/** A fresh match state, teams in formation, ball at the centre spot. */
export function createWorld(random) {
  const state = {
    time: 0,
    clock: MATCH_SECONDS,
    scoreHome: 0,
    scoreAway: 0,
    phase: 'play',
    goalTimer: 0,
    goalScorer: null,
    restartTimer: 0,
    restartLabel: '',
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, owner: null, receiver: null, lastTouch: 'home' },
    particles: [],
    crowdEnergy: 0,
    controlled: null,
    switchTimer: 0,
    goals: [],
  };
  const world = { state, random };

  function resetPositions(kickoffTeam) {
    state.players = [];
    for (let i = 0; i < 5; i += 1) state.players.push(makePlayer('home', i + 1, i));
    for (let i = 0; i < 5; i += 1) state.players.push(makePlayer('away', i + 1, i));
    state.ball.x = PITCH.x + PITCH.width / 2;
    state.ball.y = PITCH.y + PITCH.height / 2;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.receiver = null;
    state.ball.lastTouch = kickoffTeam;
    const kicker = state.players.find((p) => p.team === kickoffTeam && p.role === 'FWD');
    kicker.x = state.ball.x + (kickoffTeam === 'home' ? -BALL.dribbleOffset - 6 : BALL.dribbleOffset + 6);
    kicker.y = state.ball.y;
    kicker.faceX = kickoffTeam === 'home' ? 1 : -1;
    state.ball.owner = kicker;
    kicker.settleTimer = 0.6;
    state.particles = [];
    state.controlled = kicker;
    state.switchTimer = 0;
  }

  function resetMatch() {
    state.time = 0;
    state.clock = MATCH_SECONDS;
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.phase = 'play';
    state.goalTimer = 0;
    state.goalScorer = null;
    state.restartTimer = 0;
    state.goals = [];
    resetPositions('home');
  }

  function burst(x, y, count, colors) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const speed = 120 + random() * 320;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 160,
        color: colors[Math.floor(random() * colors.length)],
        life: 1.2 + random() * 0.8,
        size: 4 + random() * 5,
      });
    }
  }

  function scoreGoal(team) {
    if (team === 'home') state.scoreHome += 1;
    else state.scoreAway += 1;
    state.phase = 'goal';
    state.goalTimer = GOAL_CELEBRATION;
    state.goalScorer = team;
    state.goals.push({ team, at: MATCH_SECONDS - state.clock });
    const gx = team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
    burst(gx, PITCH.y + PITCH.height / 2, 90, ['#ffd43b', '#ffffff', TEAMS[team].kit, '#ff8787', '#63e6be']);
    state.crowdEnergy = 1;
    state.ball.owner = null;
    state.ball.receiver = null;
  }

  /** Put the ball back in play after it left the pitch. */
  function restart(kind, team, x, y) {
    state.ball.x = clamp(x, PITCH.x + BALL.radius, PITCH.x + PITCH.width - BALL.radius);
    state.ball.y = clamp(y, PITCH.y + BALL.radius, PITCH.y + PITCH.height - BALL.radius);
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.receiver = null;
    state.ball.lastTouch = team;
    let taker = null;
    let best = Infinity;
    for (const p of state.players) {
      if (p.team !== team) continue;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (kind === 'GOAL KICK' && p.role !== 'GK') continue;
      if (d < best) {
        best = d;
        taker = p;
      }
    }
    if (!taker) taker = state.players.find((p) => p.team === team);
    taker.x = state.ball.x + (team === 'home' ? -BALL.dribbleOffset - 8 : BALL.dribbleOffset + 8);
    taker.y = state.ball.y;
    taker.vx = 0;
    taker.vy = 0;
    state.ball.owner = taker;
    state.restartLabel = kind;
    state.restartTimer = RESTART_FREEZE;
    state.controlled = team === 'home' ? taker : state.controlled;
  }

  function outOfBounds() {
    const b = state.ball;
    const top = PITCH.y;
    const bottom = PITCH.y + PITCH.height;
    const left = PITCH.x;
    const right = PITCH.x + PITCH.width;
    const mouthTop = PITCH.y + (PITCH.height - PITCH.goalMouth) / 2;
    const mouthBottom = mouthTop + PITCH.goalMouth;
    const inMouth = b.y > mouthTop && b.y < mouthBottom;
    if (b.x < left && inMouth) return 'goal-away';
    if (b.x > right && inMouth) return 'goal-home';
    if (b.x < left || b.x > right) {
      // Crossed a goal line outside the mouth: goal kick or corner.
      const attackingLeft = b.x < left;
      const goalX = attackingLeft ? left : right;
      const attackTeam = attackingLeft ? 'away' : 'home';
      if (b.lastTouch === attackTeam) {
        const defendTeam = attackTeam === 'home' ? 'away' : 'home';
        restart('GOAL KICK', defendTeam, goalX + (attackingLeft ? 90 : -90), PITCH.y + PITCH.height / 2);
      } else {
        const cornerY = b.y < PITCH.y + PITCH.height / 2 ? top + 16 : bottom - 16;
        restart('CORNER', attackTeam, goalX + (attackingLeft ? 14 : -14), cornerY);
      }
      return 'restart';
    }
    if (b.y < top || b.y > bottom) {
      const team = b.lastTouch === 'home' ? 'away' : 'home';
      restart('THROW-IN', team, b.x, b.y < top ? top + 14 : bottom - 14);
      return 'restart';
    }
    return null;
  }

  function pickControlled() {
    const ball = state.ball;
    let best = null;
    let bestDist = Infinity;
    for (const p of state.players) {
      if (p.team !== 'home') continue;
      if (ball.owner && ball.owner.team === 'home') {
        best = ball.owner;
        break;
      }
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (!best) return;
    if (state.controlled !== best) {
      if (state.switchTimer <= 0 || dist(state.controlled.x, state.controlled.y, ball.x, ball.y) - bestDist > 60) {
        state.controlled = best;
        state.switchTimer = SWITCH_COOLDOWN;
      }
    }
  }

  function movePlayer(p, mx, my, sprint, dt) {
    const tired = p.stamina < PLAYER.tiredBelow;
    const wantSprint = sprint && !tired && (mx !== 0 || my !== 0);
    const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.speed * (0.75 + 0.25 * (p.stamina / PLAYER.staminaMax));
    const tx = mx * speed;
    const ty = my * speed;
    const k = Math.min(1, 12 * dt);
    p.vx += (tx - p.vx) * k;
    p.vy += (ty - p.vy) * k;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const r = PLAYER.radius;
    p.x = clamp(p.x, PITCH.x + r, PITCH.x + PITCH.width - r);
    p.y = clamp(p.y, PITCH.y + r, PITCH.y + PITCH.height - r);
    if (p.role === 'GK') {
      const ownX = p.team === 'home' ? PITCH.x : PITCH.x + PITCH.width;
      const limit = p.team === 'home' ? PITCH.x + PITCH.width * 0.38 : PITCH.x + PITCH.width * 0.62;
      p.x = p.team === 'home' ? clamp(p.x, PITCH.x + r, limit) : clamp(p.x, limit, PITCH.x + PITCH.width - r);
      void ownX;
    }
    if (Math.hypot(p.vx, p.vy) > 30) {
      const len = Math.hypot(p.vx, p.vy);
      p.faceX = p.vx / len;
      p.faceY = p.vy / len;
    }
    if (wantSprint) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
    p.stealTimer = Math.max(0, p.stealTimer - dt);
    p.settleTimer = Math.max(0, p.settleTimer - dt);
  }

  function passBall(from, target) {
    const b = state.ball;
    const flight = (Math.hypot(target.x - b.x, target.y - b.y) || 1) / BALL.passSpeed;
    const tx = target.x + target.vx * flight;
    const ty = target.y + target.vy * flight;
    const dx = tx - b.x;
    const dy = ty - b.y;
    const len = Math.hypot(dx, dy) || 1;
    b.vx = (dx / len) * BALL.passSpeed;
    b.vy = (dy / len) * BALL.passSpeed;
    b.receiver = target;
    b.lastTouch = from.team;
    b.owner = null;
  }

  function shootBall(from, aimY) {
    const b = state.ball;
    const goalX = from.team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
    const mouthTop = PITCH.y + (PITCH.height - PITCH.goalMouth) / 2;
    const mouthBottom = mouthTop + PITCH.goalMouth;
    const ty = clamp(aimY, mouthTop + 12, mouthBottom - 12);
    const dx = goalX - b.x;
    const dy = ty - b.y;
    const len = Math.hypot(dx, dy) || 1;
    const spread = (random() - 0.5) * 0.06;
    const cos = Math.cos(spread);
    const sin = Math.sin(spread);
    const nx = (dx / len) * cos - (dy / len) * sin;
    const ny = (dx / len) * sin + (dy / len) * cos;
    b.vx = nx * BALL.shootSpeed;
    b.vy = ny * BALL.shootSpeed;
    b.receiver = null;
    b.lastTouch = from.team;
    b.owner = null;
  }

  function step(dt, human, autopilot) {
    let events = EVENT_NONE;
    state.time += dt;
    state.crowdEnergy = Math.max(0, state.crowdEnergy - 0.25 * dt);
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.vy += 480 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }

    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      if (state.goalTimer <= 0) {
        const conceding = state.goalScorer === 'home' ? 'away' : 'home';
        resetPositions(conceding);
        state.phase = 'play';
        state.goalScorer = null;
        events |= EVENT_WHISTLE;
      }
      return events;
    }
    if (state.phase === 'fulltime') return events;
    if (state.restartTimer > 0) {
      state.restartTimer -= dt;
      return events;
    }

    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'fulltime';
      state.ball.owner = null;
      return events | EVENT_FULLTIME | EVENT_WHISTLE;
    }

    pickControlled();
    state.switchTimer = Math.max(0, state.switchTimer - dt);
    const ball = state.ball;

    for (const p of state.players) {
      let action;
      const isControlled = p === state.controlled;
      if (isControlled && human && !autopilot) {
        action = { mx: human.mx, my: human.my, sprint: human.sprint, pass: human.pass, shoot: human.shoot, aimY: human.mouseY };
      } else {
        action = decidePlayer(world, p);
      }
      movePlayer(p, action.mx, action.my, action.sprint, dt);
      if (ball.owner === p) {
        if (action.pass && action.passTarget) {
          passBall(p, action.passTarget);
          events |= EVENT_PASS;
        } else if (action.shoot) {
          shootBall(p, action.aimY);
          events |= EVENT_KICK;
        }
      }
    }

    // Tackles: a defender close to the carrier can win the ball.
    if (ball.owner) {
      const carrier = ball.owner;
      for (const p of state.players) {
        if (p.team === carrier.team || p.stealTimer > 0) continue;
        if (dist(p.x, p.y, carrier.x, carrier.y) < BALL.tackleRadius) {
          p.stealTimer = 0.9;
          if (random() < BALL.stealChance) {
            ball.owner = p;
            ball.receiver = null;
            ball.lastTouch = p.team;
            events |= EVENT_KICK;
          }
          break;
        }
      }
    }

    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + o.faceX * BALL.dribbleOffset;
      ball.y = o.y + o.faceY * BALL.dribbleOffset;
      ball.vx = o.vx;
      ball.vy = o.vy;
    } else {
      const damp = Math.exp(-BALL.friction * dt);
      ball.vx *= damp;
      ball.vy *= damp;
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed > BALL.maxSpeed) {
        ball.vx = (ball.vx / speed) * BALL.maxSpeed;
        ball.vy = (ball.vy / speed) * BALL.maxSpeed;
      }
      const prevX = ball.x;
      const prevY = ball.y;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      // A defender in the path of a fast ball blocks it: the keeper rushing the
      // shot, or an outfield player throwing a body in the way. Only the team
      // that did not touch the ball last can block, and a block deflects the
      // ball away at half speed instead of trapping it.
      if (speed > 420) {
        for (const p of state.players) {
          if (p.team === ball.lastTouch) continue;
          const segX = ball.x - prevX;
          const segY = ball.y - prevY;
          const segLenSq = segX * segX + segY * segY || 1;
          let t = ((p.x - prevX) * segX + (p.y - prevY) * segY) / segLenSq;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const cx = prevX + segX * t;
          const cy = prevY + segY * t;
          if (dist(p.x, p.y, cx, cy) < 20) {
            const dx = ball.x - p.x;
            const dy = ball.y - p.y;
            const len = Math.hypot(dx, dy) || 1;
            const deflect = 0.6 + random() * 0.5;
            ball.vx = (dx / len) * speed * 0.5 * deflect + (random() - 0.5) * 120;
            ball.vy = (dy / len) * speed * 0.5 * deflect + (random() - 0.5) * 120;
            ball.x = p.x + (dx / len) * (PLAYER.radius + BALL.radius + 2);
            ball.y = p.y + (dy / len) * (PLAYER.radius + BALL.radius + 2);
            ball.receiver = null;
            events |= EVENT_BOUNCE;
            break;
          }
        }
      }

      const top = PITCH.y;
      const bottom = PITCH.y + PITCH.height;
      const left = PITCH.x;
      const right = PITCH.x + PITCH.width;
      const mouthTop = PITCH.y + (PITCH.height - PITCH.goalMouth) / 2;
      const mouthBottom = mouthTop + PITCH.goalMouth;
      const inMouth = ball.y > mouthTop && ball.y < mouthBottom;

      if (!inMouth) {
        if (ball.x < left + BALL.radius && ball.vx < 0) {
          ball.x = left + BALL.radius;
          ball.vx = -ball.vx * 0.55;
          if (Math.abs(ball.vx) > 150) events |= EVENT_BOUNCE;
        }
        if (ball.x > right - BALL.radius && ball.vx > 0) {
          ball.x = right - BALL.radius;
          ball.vx = -ball.vx * 0.55;
          if (Math.abs(ball.vx) > 150) events |= EVENT_BOUNCE;
        }
      }
      if (ball.y < top + BALL.radius && ball.vy < 0) {
        ball.y = top + BALL.radius;
        ball.vy = -ball.vy * 0.55;
        if (Math.abs(ball.vy) > 150) events |= EVENT_BOUNCE;
      }
      if (ball.y > bottom - BALL.radius && ball.vy > 0) {
        ball.y = bottom - BALL.radius;
        ball.vy = -ball.vy * 0.55;
        if (Math.abs(ball.vy) > 150) events |= EVENT_BOUNCE;
      }

      const outcome = outOfBounds();
      if (outcome === 'goal-home') {
        scoreGoal('home');
        return events | EVENT_GOAL_HOME;
      }
      if (outcome === 'goal-away') {
        scoreGoal('away');
        return events | EVENT_GOAL_AWAY;
      }
      if (outcome === 'restart') return events | EVENT_OUT;

      // A player traps a loose ball.
      let trapper = null;
      let trapDist = Infinity;
      for (const p of state.players) {
        const d = dist(p.x, p.y, ball.x, ball.y);
        if (d < trapDist) {
          trapDist = d;
          trapper = p;
        }
      }
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      if (trapper && trapDist < BALL.controlRadius && ballSpeed < 420) {
        ball.owner = trapper;
        ball.receiver = null;
        ball.lastTouch = trapper.team;
        ball.vx = 0;
        ball.vy = 0;
        trapper.settleTimer = 0.6;
      }
    }

    return events;
  }

  resetMatch();

  return { state, random, step, resetMatch, resetPositions };
}
