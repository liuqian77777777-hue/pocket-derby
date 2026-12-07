// The brains of every player the human does not drive: formation shape, pressing,
// support runs, passing, shooting and goalkeeping. The same function drives the
// human's player in screenshot scenes, so a staged frame plays by the real rules.

import { BALL, FORMATION, PITCH, PLAYER } from './config.js';

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The x of the goal this team attacks, and the one it defends. */
function attackGoalX(team) {
  return team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
}

function ownGoalX(team) {
  return team === 'home' ? PITCH.x : PITCH.x + PITCH.width;
}

function goalCenterY() {
  return PITCH.y + PITCH.height / 2;
}

/** The formation anchor of a player, shifted toward the ball. */
function anchorFor(world, p) {
  const f = FORMATION[p.slot];
  const fx = p.team === 'home' ? f.x : 1 - f.x;
  const ball = world.state.ball;
  const shift = ((ball.x - (PITCH.x + PITCH.width / 2)) / PITCH.width) * 0.3;
  const ax = PITCH.x + clamp(fx + (p.team === 'home' ? shift : -shift), 0.04, 0.96) * PITCH.width;
  const ay = PITCH.y + f.y * PITCH.height + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.12;
  return { x: ax, y: ay };
}

function nearestOpponent(world, x, y, team) {
  let best = null;
  let bestDist = Infinity;
  for (const p of world.state.players) {
    if (p.team === team) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { player: best, dist: bestDist };
}

/** Where the ball will be when a chaser running at it gets there, roughly. */
function interceptPoint(ball, chaser) {
  const d = dist(chaser.x, chaser.y, ball.x, ball.y);
  const speed = Math.hypot(ball.vx, ball.vy);
  const t = speed > 50 ? Math.min(0.5, d / Math.max(120, speed)) : 0;
  return { x: ball.x + ball.vx * t, y: ball.y + ball.vy * t };
}

function nearestTeammate(world, x, y, team, except) {
  let best = null;
  let bestDist = Infinity;
  for (const p of world.state.players) {
    if (p.team !== team || p === except) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { player: best, dist: bestDist };
}

/** Pick the best team-mate to pass to: open, making progress up the pitch, and
 * with a lane no defender stands in. */
function bestPassTarget(world, carrier) {
  let best = null;
  let bestScore = -Infinity;
  for (const p of world.state.players) {
    if (p.team !== carrier.team || p === carrier) continue;
    const openness = nearestOpponent(world, p.x, p.y, carrier.team).dist;
    const progress = carrier.team === 'home' ? p.x - carrier.x : carrier.x - p.x;
    const d = dist(carrier.x, carrier.y, p.x, p.y);
    let score = openness * 0.7 + progress * 0.9 - d * 0.35;
    // A defender standing in the pass lane kills the pass.
    for (const o of world.state.players) {
      if (o.team === carrier.team) continue;
      const segX = p.x - carrier.x;
      const segY = p.y - carrier.y;
      const segLenSq = segX * segX + segY * segY || 1;
      let t = ((o.x - carrier.x) * segX + (o.y - carrier.y) * segY) / segLenSq;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = carrier.x + segX * t;
      const cy = carrier.y + segY * t;
      if (dist(o.x, o.y, cx, cy) < 34) score -= 220;
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

function moveToward(p, tx, ty, sprint) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const len = Math.hypot(dx, dy);
  if (len < 6) return { mx: 0, my: 0, sprint: false };
  return { mx: dx / len, my: dy / len, sprint: !!sprint };
}

/**
 * Decide one player's action for a step: { mx, my, sprint, pass, passTarget,
 * shoot, aimY }. The world passes itself in, so the decision sees the ball,
 * the clock and every other player.
 */
export function decidePlayer(world, p) {
  const state = world.state;
  const ball = state.ball;
  const random = world.random;
  const gx = attackGoalX(p.team);
  const ownX = ownGoalX(p.team);
  const gy = goalCenterY();

  // --- Goalkeeper: hold the line between the ball and the goal, rush a close ball.
  if (p.role === 'GK') {
    if (ball.owner === p) {
      const target = bestPassTarget(world, p);
      if (target) return { mx: 0, my: 0, sprint: false, pass: true, passTarget: target, shoot: false, aimY: gy };
      return { mx: 0, my: 0, sprint: false, pass: false, shoot: false, aimY: gy };
    }
    const ballComing = ball.owner === null && Math.hypot(ball.vx, ball.vy) > 260;
    const closing = ballComing && ((p.team === 'home' && ball.vx < 0) || (p.team === 'away' && ball.vx > 0));
    if (closing && dist(ball.x, ball.y, ownX, gy) < 420) {
      const t = 0.3;
      return moveToward(p, ball.x + ball.vx * t, ball.y + ball.vy * t, true);
    }
    const nearOwnGoal = dist(ball.x, ball.y, ownX, gy) < 260;
    if (nearOwnGoal && !ball.owner) {
      return moveToward(p, ball.x, ball.y, true);
    }
    const holdX = ownX + (p.team === 'home' ? 26 : -26);
    const holdY = clamp(ball.y * 0.75 + gy * 0.25, gy - 70, gy + 70);
    return moveToward(p, holdX, holdY, false);
  }

  // --- Ball carrier: dribble up, pass when pressed, shoot when close.
  if (ball.owner === p) {
    const goalDist = dist(p.x, p.y, gx, gy);
    const press = nearestOpponent(world, p.x, p.y, p.team);
    const pressured = press.dist < 48;
    if (goalDist < 300 && random() < 0.03) {
      const aimY = gy + (random() - 0.5) * 110;
      return { mx: 0, my: 0, sprint: false, pass: false, shoot: true, aimY };
    }
    if (goalDist < 210) {
      const aimY = gy + (random() < 0.5 ? -1 : 1) * (40 + random() * 40);
      return { mx: 0, my: 0, sprint: false, pass: false, shoot: true, aimY };
    }
    if (pressured && p.settleTimer <= 0) {
      const target = bestPassTarget(world, p);
      if (target) return { mx: 0, my: 0, sprint: false, pass: true, passTarget: target, shoot: false, aimY: gy };
    }
    // Dribble: toward goal, veering away from the nearest opponent.
    let tx = gx;
    let ty = gy + (p.slot % 2 === 0 ? -30 : 30);
    if (press.player) {
      const away = Math.atan2(p.y - press.player.y, p.x - press.player.x);
      tx = p.x + Math.cos(away) * 120 + (gx - p.x) * 0.4;
      ty = p.y + Math.sin(away) * 120;
    }
    return moveToward(p, tx, ty, goalDist > 380);
  }

  const myTeamHasBall = ball.owner && ball.owner.team === p.team;

  // --- Loose ball: the intended receiver and the nearest player of each team
  // chase where the ball will be, not where it is.
  if (!ball.owner) {
    const ip = interceptPoint(ball, p);
    if (ball.receiver === p) return moveToward(p, ip.x, ip.y, true);
    const mine = nearestTeammate(world, ball.x, ball.y, p.team, null);
    if (mine.player === p) return moveToward(p, ip.x, ip.y, true);
    const a = anchorFor(world, p);
    return moveToward(p, a.x, a.y, false);
  }

  // --- My team has the ball: support run, spread out from the carrier.
  if (myTeamHasBall) {
    const carrier = ball.owner;
    const a = anchorFor(world, p);
    const dx = p.x - carrier.x;
    const dy = p.y - carrier.y;
    const d = Math.hypot(dx, dy) || 1;
    let tx = a.x;
    let ty = a.y;
    if (d < 110) {
      tx = carrier.x + (dx / d) * 150;
      ty = carrier.y + (dy / d) * 150;
    }
    // Push up toward goal when the carrier advances.
    tx += (gx - p.x) * 0.08;
    return moveToward(p, tx, ty, false);
  }

  // --- Defending: nearest presses the carrier, next covers goal-side, rest hold shape.
  const carrier = ball.owner;
  const presser = nearestTeammate(world, carrier.x, carrier.y, p.team, null);
  if (presser.player === p) {
    return moveToward(p, carrier.x, carrier.y, dist(p.x, p.y, carrier.x, carrier.y) > 130);
  }
  const second = nearestTeammate(world, carrier.x, carrier.y, p.team, presser.player);
  if (second.player === p) {
    const mx = (carrier.x + ownX) / 2;
    const my = (carrier.y + gy) / 2;
    return moveToward(p, mx, my, false);
  }
  const a = anchorFor(world, p);
  return moveToward(p, a.x, a.y, false);
}
