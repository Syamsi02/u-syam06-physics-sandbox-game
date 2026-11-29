// TUMBLEYARD — all the drawing: sky, yard, materials with weight, ropes, the star,
// cannon and crane, particles, and the floating goal text. Canvas 2D only.

import { WORLD_W, WORLD_H, GROUND_Y } from './world.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function woodGrain(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  ctx.strokeStyle = 'rgba(90, 55, 20, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-b.w / 2 + 6, -b.h / 4);
  ctx.lineTo(b.w / 2 - 6, -b.h / 4);
  ctx.moveTo(-b.w / 2 + 6, b.h / 4);
  ctx.lineTo(b.w / 2 - 6, b.h / 4);
  ctx.stroke();
  ctx.restore();
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  if (b.shape === 'circle') {
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    // Spokes for wheels, shine for balls, fuse for barrels.
    if (b.kind === 'wheel') {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i += 1) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(-Math.cos(a) * (b.r - 5), -Math.sin(a) * (b.r - 5));
        ctx.lineTo(Math.cos(a) * (b.r - 5), Math.sin(a) * (b.r - 5));
        ctx.stroke();
      }
      ctx.fillStyle = '#dfe7ef';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.kind === 'barrel') {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, b.r - 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(-b.r * 0.35, -b.r * 0.35, b.r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = b.color;
    roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, Math.min(6, b.h / 2 - 1));
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, Math.min(6, b.h / 2 - 1));
    ctx.stroke();
    if (b.kind === 'plank' || b.kind === 'beam') woodGrain(ctx, b);
    if (b.kind === 'box') {
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-b.w / 2, -b.h / 2);
      ctx.lineTo(b.w / 2, b.h / 2);
      ctx.moveTo(b.w / 2, -b.h / 2);
      ctx.lineTo(-b.w / 2, b.h / 2);
      ctx.stroke();
    }
    if (b.nailed) {
      ctx.fillStyle = '#222';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-3, 0);
      ctx.lineTo(3, 0);
      ctx.moveTo(0, -3);
      ctx.lineTo(0, 3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawStar(ctx, star, t) {
  const pulse = 1 + Math.sin(t * 3) * 0.08;
  const r = star.r * pulse;
  ctx.save();
  ctx.translate(star.x, star.y);
  ctx.rotate(Math.sin(t * 0.8) * 0.15);
  ctx.fillStyle = star.lit ? '#ffd23f' : '#ffe98a';
  ctx.shadowColor = star.lit ? '#ffbf00' : '#fff3b0';
  ctx.shadowBlur = star.lit ? 30 : 12;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const ang = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const x = Math.cos(ang) * rad;
    const y = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawWorld(ctx, world, t, ghost) {
  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#7ec8e3');
  sky.addColorStop(0.6, '#a8dcf0');
  sky.addColorStop(1, '#e8f6df');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Sun + drifting clouds.
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.arc(1120, 90, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [cx, cy, s] of [[220, 110, 1], [520, 70, 0.7], [820, 150, 0.85]]) {
    const x = ((cx + t * 6) % (WORLD_W + 240)) - 120;
    ctx.beginPath();
    ctx.ellipse(x, cy, 70 * s, 22 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 40 * s, cy + 6, 50 * s, 18 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ground.
  ctx.fillStyle = '#5d7a4a';
  ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
  ctx.fillStyle = '#6d8a56';
  ctx.fillRect(0, GROUND_Y, WORLD_W, 8);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = 30; x < WORLD_W; x += 90) {
    ctx.fillRect(x, GROUND_Y + 22, 26, 4);
    ctx.fillRect(x + 44, GROUND_Y + 44, 20, 4);
  }

  // Chasm shading for the bridge scenario.
  if (world.scenario === 'bridge') {
    ctx.fillStyle = '#3d4a63';
    ctx.beginPath();
    ctx.moveTo(480, GROUND_Y - 120);
    ctx.lineTo(800, GROUND_Y - 120);
    ctx.lineTo(800, WORLD_H);
    ctx.lineTo(480, WORLD_H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2c3750';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THE CHASM', 640, WORLD_H - 14);
  }

  // Crane gantry in the free yard.
  if (world.crane) {
    ctx.strokeStyle = '#4a4a4a';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(world.crane.x - 70, 40);
    ctx.lineTo(world.crane.x + 70, 40);
    ctx.moveTo(world.crane.x - 70, 40);
    ctx.lineTo(world.crane.x - 70, GROUND_Y);
    ctx.moveTo(world.crane.x + 70, 40);
    ctx.lineTo(world.crane.x + 70, GROUND_Y);
    ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WRECKING CRANE — drag the ball, let go to swing', world.crane.x, 28);
  }

  // Cannon in the castle scenario.
  if (world.scenario === 'castle') {
    const c = world.cannon;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.fillStyle = '#5b4636';
    ctx.beginPath();
    ctx.arc(0, 6, 26, Math.PI, 0);
    ctx.fill();
    ctx.rotate(c.angle);
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(0, -9, 58, 18);
    ctx.fillStyle = '#444';
    ctx.fillRect(48, -11, 10, 22);
    ctx.restore();
    ctx.fillStyle = '#2b2b2b';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CANNON — click to fire', c.x + 40, c.y - 58);
  }

  // Star goal.
  drawStar(ctx, world.star, t);

  // Ropes first (under bodies), then bodies.
  for (const b of world.engine.bodies) {
    if (b.kind === 'rope') {
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const j of world.engine.joints) {
    const a = j.a;
    const b = j.b;
    if (a.kind === 'rope' || b.kind === 'rope') {
      ctx.strokeStyle = '#8a6b3f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  for (const b of world.engine.bodies) {
    if (b.kind === 'rope' || b.kind === 'anchor') continue;
    if (b.kind === 'ground' || b.kind === 'cliff') {
      // Ground slabs are drawn by the yard itself; draw cliffs as rock.
      if (b.kind === 'cliff') {
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, 10);
      }
      continue;
    }
    drawBody(ctx, b);
  }

  // Ghost preview while placing.
  if (ghost && ghost.visible) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.angle);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1d3557';
    ctx.lineWidth = 2;
    if (ghost.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, ghost.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(-ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h);
      ctx.strokeRect(-ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h);
    }
    ctx.restore();
  }

  // Particles.
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating goal text.
  for (const f of world.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = '#1d3557';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 5;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  // Wind streaks.
  if (Math.abs(world.engine.wind) > 30) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    const dir = Math.sign(world.engine.wind);
    for (let i = 0; i < 6; i += 1) {
      const y = 120 + i * 90;
      const x = ((i * 211 + t * 140 * dir) % (WORLD_W + 200)) - 100;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 46 * dir, y);
      ctx.stroke();
    }
  }
}
