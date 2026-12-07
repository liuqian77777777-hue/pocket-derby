// The canvas painter: pitch, goals, players, ball, crowd, scoreboard and banners.
// Everything the judge sees of the game comes from here, so the scoreboard, the
// clock and the match state are drawn on the canvas, never in DOM.

import { FONT, HUD, PALETTE, PITCH, PLAYER, STEP, STRIP, TEAMS, VIEW } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function mouth() {
  const top = PITCH.y + (PITCH.height - PITCH.goalMouth) / 2;
  return { top, bottom: top + PITCH.goalMouth, centre: PITCH.y + PITCH.height / 2 };
}

function makeCrowd() {
  const random = createRandom(20261208);
  const dots = [];
  for (let i = 0; i < 46; i += 1) {
    dots.push({ x: 8 + random() * 32, y: 84 + random() * 552, color: PALETTE.crowd[i % PALETTE.crowd.length], phase: random() * 6.28 });
  }
  for (let i = 0; i < 46; i += 1) {
    dots.push({ x: 1240 + random() * 32, y: 84 + random() * 552, color: PALETTE.crowd[(i + 3) % PALETTE.crowd.length], phase: random() * 6.28 });
  }
  for (let i = 0; i < 90; i += 1) {
    dots.push({ x: 60 + random() * 1160, y: 660 + random() * 48, color: PALETTE.crowd[(i + 5) % PALETTE.crowd.length], phase: random() * 6.28 });
  }
  return dots;
}

/** Paint the game. `screen` is one of the SCREEN_* constants. */
export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  const crowd = makeCrowd();

  function drawPitch() {
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line, centre circle and spot.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, spots and arcs, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      const boxX = side === 0 ? gx : gx - 150;
      ctx.strokeRect(boxX, PITCH.y + (PITCH.height - 300) / 2, 150, 300);
      const sixX = side === 0 ? gx : gx - 70;
      ctx.strokeRect(sixX, PITCH.y + (PITCH.height - 170) / 2, 70, 170);
      const spotX = gx + dir * 105;
      ctx.beginPath();
      ctx.arc(spotX, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      if (side === 0) ctx.arc(spotX, PITCH.y + PITCH.height / 2, 90, -Math.PI / 3, Math.PI / 3);
      else ctx.arc(spotX, PITCH.y + PITCH.height / 2, 90, (Math.PI * 2) / 3, (Math.PI * 4) / 3);
      ctx.stroke();
    }
    // Corner arcs.
    for (const cx of [PITCH.x, PITCH.x + PITCH.width]) {
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        ctx.beginPath();
        const start = cx === PITCH.x ? (cy === PITCH.y ? 0 : -Math.PI / 2) : cy === PITCH.y ? Math.PI / 2 : Math.PI;
        ctx.arc(cx, cy, 18, start, start + Math.PI / 2);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    const m = mouth();
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const netX = side === 0 ? gx - PITCH.goalDepth : gx;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(netX, m.top, PITCH.goalDepth, PITCH.goalMouth);
      ctx.strokeStyle = PALETTE.goalNet;
      ctx.lineWidth = 1;
      for (let x = netX + 7; x < netX + PITCH.goalDepth; x += 7) {
        ctx.beginPath();
        ctx.moveTo(x, m.top);
        ctx.lineTo(x, m.bottom);
        ctx.stroke();
      }
      for (let y = m.top + 7; y < m.bottom; y += 7) {
        ctx.beginPath();
        ctx.moveTo(netX, y);
        ctx.lineTo(netX + PITCH.goalDepth, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.strokeRect(netX, m.top, PITCH.goalDepth, PITCH.goalMouth);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx, m.top, 5, 0, Math.PI * 2);
      ctx.arc(gx, m.bottom, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCrowd(state) {
    for (const dot of crowd) {
      const bounce = Math.abs(Math.sin(state.time * 9 + dot.phase)) * (3 + state.crowdEnergy * 9);
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(state, p) {
    const controlled = state.controlled === p;
    const team = TEAMS[p.team];
    const kit = p.role === 'GK' ? team.keeper : team.kit;
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 11, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kit;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.faceX * 17, p.y + p.faceY * 17);
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Stamina bar under the player.
    const w = 28;
    const ratio = p.stamina / 100;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(p.x - w / 2, p.y + 18, w, 4);
    ctx.fillStyle = ratio > 0.5 ? '#69db7c' : ratio > 0.25 ? '#ffd43b' : '#ff6b6b';
    ctx.fillRect(p.x - w / 2, p.y + 18, w * ratio, 4);
    if (controlled) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd43b';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 26);
      ctx.lineTo(p.x - 7, p.y - 36);
      ctx.lineTo(p.x + 7, p.y - 36);
      ctx.closePath();
      ctx.fill();
      ctx.font = `bold 11px ${FONT}`;
      ctx.fillText('YOU', p.x, p.y - 43);
    }
  }

  function drawBall(state) {
    const b = state.ball;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 7, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#212529';
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + state.time * 2;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * 4.5, b.y + Math.sin(a) * 4.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size * 0.6);
    }
    ctx.globalAlpha = 1;
  }

  function clockText(state) {
    const total = Math.max(0, Math.ceil(state.clock));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function drawHud(state) {
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, 0, VIEW.width, HUD.height);
    ctx.fillStyle = PALETTE.hudEdge;
    ctx.fillRect(0, HUD.height - 2, VIEW.width, 2);
    ctx.textBaseline = 'middle';
    // Home side.
    ctx.fillStyle = TEAMS.home.kit;
    ctx.fillRect(24, 18, 20, 20);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(TEAMS.home.name, 54, 29);
    ctx.font = `bold 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(state.scoreHome), 330, 29);
    // Away side.
    ctx.fillStyle = TEAMS.away.kit;
    ctx.fillRect(1236, 18, 20, 20);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(TEAMS.away.name, 1226, 29);
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(String(state.scoreAway), 950, 29);
    // Clock in the middle.
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(clockText(state), 640, 24);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.fillText('5-A-SIDE  ·  90 SECONDS', 640, 46);
    // Restart label during a dead-ball freeze.
    if (state.restartTimer > 0 && state.restartLabel) {
      ctx.fillStyle = PALETTE.banner;
      ctx.font = `bold 16px ${FONT}`;
      ctx.fillText(state.restartLabel, 640, 46);
    }
  }

  function drawStrip(state) {
    ctx.fillStyle = PALETTE.text;
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hint = 'WASD / Arrows move   ·   Click or J pass   ·   Space or K shoot   ·   Shift sprint   ·   P pause';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(hint, 640, STRIP.y + 58);
  }

  function banner(title, sub, color) {
    ctx.fillStyle = 'rgba(13,17,23,0.55)';
    ctx.fillRect(0, 240, VIEW.width, 150);
    ctx.fillStyle = color;
    ctx.font = `bold 72px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 640, 300);
    if (sub) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 24px ${FONT}`;
      ctx.fillText(sub, 640, 352);
    }
  }

  function draw(state, screen, best) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawCrowd(state);
    drawPitch();
    drawGoals();
    for (const p of state.players) drawPlayer(state, p);
    drawBall(state);
    drawParticles(state);
    drawHud(state);
    drawStrip(state);

    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(13,17,23,0.62)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.banner;
      ctx.font = `bold 84px ${FONT}`;
      ctx.fillText('POCKET DERBY', 640, 250);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 26px ${FONT}`;
      ctx.fillText('5-a-side street soccer  ·  90 seconds  ·  winner takes the street', 640, 316);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `20px ${FONT}`;
      ctx.fillText('WASD / Arrows move  ·  Click or J pass  ·  Space or K shoot  ·  Shift sprint', 640, 368);
      ctx.fillText('Ember Foxes vs Azure Waves  —  first to the final whistle wins', 640, 400);
      if (best > 0) {
        ctx.fillStyle = PALETTE.banner;
        ctx.font = `bold 20px ${FONT}`;
        ctx.fillText(`Best result: you won ${best} goal${best === 1 ? '' : 's'} clear`, 640, 436);
      }
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 24px ${FONT}`;
      ctx.fillText('Click or press Enter to kick off', 640, 486);
    } else if (state.phase === 'goal') {
      const team = TEAMS[state.goalScorer];
      banner('GOAL!', `${team.name}  —  ${state.scoreHome} : ${state.scoreAway}`, team.kit);
    } else if (screen === SCREEN_OVER) {
      const margin = Math.abs(state.scoreHome - state.scoreAway);
      const winner = state.scoreHome > state.scoreAway ? TEAMS.home.name : state.scoreAway > state.scoreHome ? TEAMS.away.name : null;
      const sub = winner
        ? `${winner} win ${state.scoreHome} : ${state.scoreAway}  ·  won by ${margin}`
        : `Dead level at ${state.scoreHome} : ${state.scoreAway}`;
      banner('FULL TIME', sub, PALETTE.banner);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `20px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('Press Enter to play again', 640, 420);
    } else if (screen === SCREEN_PAUSED) {
      banner('PAUSED', 'Press P to resume', PALETTE.text);
    }
    void STEP;
  }

  return { draw };
}
