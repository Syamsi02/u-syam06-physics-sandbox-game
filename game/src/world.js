// TUMBLEYARD — the yard itself: ground, cliffs, scenarios with goals, particles,
// and the score. One World owns the engine and everything in it.

import { Engine, makeBody } from './engine.js';
import { spawnPart, spawnRope } from './parts.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const GROUND_Y = 640;

export const SCENARIOS = [
  { id: 'tower', name: 'Reach the Star', blurb: 'Build a tower tall enough to touch the star.' },
  { id: 'bridge', name: 'Bridge the Gap', blurb: 'Span the chasm so the rover ball rolls across.' },
  { id: 'castle', name: 'Castle Siege', blurb: 'Knock every castle block off its platform.' },
  { id: 'yard', name: 'Free Yard', blurb: 'No goal — just build, swing and smash.' },
];

export class World {
  constructor() {
    this.engine = new Engine({ gravity: 980 });
    this.scenario = 'tower';
    this.playing = false;
    this.score = 0;
    this.goalsDone = {};
    this.particles = [];
    this.floaters = []; // {x, y, text, life}
    this.shake = 0;
    this.windTarget = 0;
    this.statics = [];
    this.dynamic = [];
    this.star = { x: WORLD_W / 2, y: 130, r: 26, lit: false };
    this.rover = null;
    this.cannon = { x: 90, y: GROUND_Y - 30, angle: -0.5, cooldown: 0 };
    this.crane = null; // {x, y, ball, ropePts}
    this.loadScenario('tower');
  }

  reset() {
    this.engine = new Engine({ gravity: this.engine.gravity });
    this.score = 0;
    this.goalsDone = {};
    this.particles = [];
    this.floaters = [];
    this.shake = 0;
    this.statics = [];
    this.dynamic = [];
    this.star.lit = false;
    this.rover = null;
    this.crane = null;
    this.playing = false;
  }

  addStatic(body) {
    this.engine.add(body);
    this.statics.push(body);
    return body;
  }

  addDynamic(body) {
    this.engine.add(body);
    this.dynamic.push(body);
    return body;
  }

  ground() {
    this.addStatic(makeBody({ shape: 'box', x: WORLD_W / 2, y: GROUND_Y + 40, w: WORLD_W + 400, h: 80, static: true, kind: 'ground', color: '#5d7a4a' }));
  }

  loadScenario(id) {
    this.reset();
    this.scenario = id;
    this.ground();
    if (id === 'tower') {
      // A low starter platform and a star high above the yard.
      this.addStatic(makeBody({ shape: 'box', x: WORLD_W / 2, y: GROUND_Y - 15, w: 220, h: 30, static: true, kind: 'platform', color: '#8a6b3f' }));
      this.star = { x: WORLD_W / 2, y: 130, r: 26, lit: false };
      this.addDynamic(spawnPart(this.engine, 'plank', WORLD_W / 2 - 160, GROUND_Y - 7, 0));
      this.addDynamic(spawnPart(this.engine, 'plank', WORLD_W / 2 + 160, GROUND_Y - 7, 0));
      this.addDynamic(spawnPart(this.engine, 'box', WORLD_W / 2 - 220, GROUND_Y - 22, 0));
      this.addDynamic(spawnPart(this.engine, 'box', WORLD_W / 2 + 220, GROUND_Y - 22, 0));
    } else if (id === 'bridge') {
      // Two cliffs with a chasm between them; rover waits on the left.
      this.addStatic(makeBody({ shape: 'box', x: 240, y: GROUND_Y - 60, w: 480, h: 120, static: true, kind: 'cliff', color: '#6b5d4f' }));
      this.addStatic(makeBody({ shape: 'box', x: 1040, y: GROUND_Y - 60, w: 480, h: 120, static: true, kind: 'cliff', color: '#6b5d4f' }));
      this.star = { x: 1040, y: GROUND_Y - 190, r: 26, lit: false };
      this.rover = spawnPart(this.engine, 'ball', 200, GROUND_Y - 138, 0);
      this.addDynamic(this.rover);
      this.addDynamic(spawnPart(this.engine, 'plank', 240, GROUND_Y - 127, 0));
      this.addDynamic(spawnPart(this.engine, 'plank', 360, GROUND_Y - 127, 0.03));
      this.addDynamic(spawnPart(this.engine, 'wheel', 140, GROUND_Y - 146, 0));
    } else if (id === 'castle') {
      // A block castle on a platform; a cannon waits on the left.
      this.addStatic(makeBody({ shape: 'box', x: 950, y: GROUND_Y - 15, w: 340, h: 30, static: true, kind: 'platform', color: '#8a6b3f' }));
      const bx = 950;
      const base = GROUND_Y - 30;
      for (let row = 0; row < 3; row += 1) {
        for (let i = -1; i <= 1; i += 1) {
          this.addDynamic(spawnPart(this.engine, 'box', bx + i * 46, base - 22 - row * 46, 0));
        }
      }
      this.addDynamic(spawnPart(this.engine, 'beam', bx, base - 22 - 3 * 46, 0));
      this.addDynamic(spawnPart(this.engine, 'barrel', bx - 90, base - 22, 0));
      this.addDynamic(spawnPart(this.engine, 'barrel', bx + 90, base - 22, 0));
      this.cannon = { x: 90, y: GROUND_Y - 30, angle: -0.45, cooldown: 0 };
      this.star = { x: 950, y: GROUND_Y - 300, r: 26, lit: false };
    } else {
      // Free yard: a crane with a wrecking ball, some starter parts, open sky.
      this.star = { x: 240, y: 120, r: 26, lit: false };
      const ball = spawnPart(this.engine, 'ball', 900, 220, 0);
      ball.r = 34;
      ball.mass = 14;
      ball.invMass = 1 / 14;
      ball.color = '#3a3a3a';
      ball.label = 'wrecker';
      this.addDynamic(ball);
      const beads = spawnRope(this.engine, 900, 60, 900, 220);
      // Pin the crane top bead to the sky and the last bead to the ball.
      const anchor = makeBody({ shape: 'circle', x: 900, y: 60, r: 2, static: true, kind: 'anchor', color: '#00000000' });
      this.engine.add(anchor);
      this.engine.pin(anchor, 900, 60, beads[0], beads[0].x, beads[0].y, 0);
      this.engine.pin(beads[beads.length - 1], beads[beads.length - 1].x, beads[beads.length - 1].y, ball, ball.x, ball.y, 0);
      this.crane = { x: 900, y: 60, ball, beads };
      this.addDynamic(makeBody({ shape: 'box', x: 300, y: GROUND_Y - 60, w: 200, h: 120, static: true, kind: 'platform', color: '#8a6b3f' }));
      this.addDynamic(spawnPart(this.engine, 'plank', 300, GROUND_Y - 140, 0.3));
      this.addDynamic(spawnPart(this.engine, 'plank', 340, GROUND_Y - 180, -0.4));
      this.addDynamic(spawnPart(this.engine, 'box', 420, GROUND_Y - 40, 0));
      this.addDynamic(spawnPart(this.engine, 'wheel', 520, GROUND_Y - 40, 0));
      this.addDynamic(spawnPart(this.engine, 'ball', 580, GROUND_Y - 40, 0));
    }
  }

  // --- goals ---------------------------------------------------------------

  checkGoals() {
    if (this.scenario === 'tower' && !this.goalsDone.tower) {
      for (const b of this.dynamic) {
        if (b.kind === 'rope' || b.kind === 'anchor') continue;
        const r = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
        const d = Math.hypot(b.x - this.star.x, b.y - this.star.y);
        if (d < this.star.r + r + 6) {
          this.completeGoal('tower', 'Star touched!', this.star.x, this.star.y);
          break;
        }
      }
    } else if (this.scenario === 'bridge' && !this.goalsDone.bridge) {
      if (this.rover && this.rover.x > 900 && this.rover.y < GROUND_Y - 40) {
        this.completeGoal('bridge', 'Rover crossed!', this.rover.x, this.rover.y - 30);
      }
    } else if (this.scenario === 'castle' && !this.goalsDone.castle) {
      const onPlatform = this.dynamic.filter(
        (b) => b.kind !== 'rope' && b.kind !== 'anchor' && b.x > 780 && b.x < 1120 && b.y < GROUND_Y - 10 && b.y > GROUND_Y - 320,
      );
      if (onPlatform.length === 0 && this.dynamic.length > 0) {
        this.completeGoal('castle', 'Castle toppled!', 950, GROUND_Y - 260);
      }
    }
  }

  completeGoal(key, text, x, y) {
    this.goalsDone[key] = true;
    this.star.lit = true;
    this.score += 100;
    this.burst(x, y, '#ffd23f', 90);
    this.floaters.push({ x, y: y - 20, text, life: 2.2 });
    if (this.onGoal) this.onGoal(key, text);
  }

  // --- particles -----------------------------------------------------------

  burst(x, y, color, n = 24, speed = 260) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 80,
        life: 0.6 + Math.random() * 0.7,
        maxLife: 1.3,
        size: 2 + Math.random() * 4,
        color,
      });
    }
  }

  step(dt) {
    if (this.playing) {
      this.engine.wind += (this.windTarget - this.engine.wind) * dt * 2;
      this.engine.step(dt);
      if (this.cannon.cooldown > 0) this.cannon.cooldown -= dt;
      this.checkGoals();
    }
    // Particles always animate.
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 500 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.floaters) {
      f.y -= 24 * dt;
      f.life -= dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 30);
  }

  fireCannon() {
    if (this.scenario !== 'castle' || this.cannon.cooldown > 0) return null;
    this.cannon.cooldown = 0.9;
    const speed = 780;
    const ball = spawnPart(this.engine, 'ball', this.cannon.x + Math.cos(this.cannon.angle) * 52, this.cannon.y + Math.sin(this.cannon.angle) * 52, 0);
    ball.vx = Math.cos(this.cannon.angle) * speed;
    ball.vy = Math.sin(this.cannon.angle) * speed;
    ball.color = '#2b2b2b';
    ball.label = 'cannonball';
    this.addDynamic(ball);
    this.burst(this.cannon.x + Math.cos(this.cannon.angle) * 52, this.cannon.y + Math.sin(this.cannon.angle) * 52, '#ffb703', 14, 180);
    this.shake = 6;
    if (this.onShoot) this.onShoot();
    return ball;
  }

  explodeBarrel(barrel) {
    if (barrel.kind !== 'barrel' || barrel._popped) return;
    barrel._popped = true;
    this.burst(barrel.x, barrel.y, '#ff6b35', 60, 420);
    this.burst(barrel.x, barrel.y, '#ffd23f', 30, 300);
    this.shake = 12;
    // Blast push: every nearby body gets shoved away from the blast.
    for (const b of this.engine.bodies) {
      if (b === barrel || b.invMass === 0) continue;
      const dx = b.x - barrel.x;
      const dy = b.y - barrel.y;
      const d = Math.hypot(dx, dy);
      if (d < 260 && d > 1) {
        const f = (1 - d / 260) * 620;
        b.vx += (dx / d) * f;
        b.vy += (dy / d) * f - 120;
        b.angVel += (Math.random() - 0.5) * 6;
      }
    }
    this.engine.remove(barrel);
    this.dynamic = this.dynamic.filter((b) => b !== barrel);
    if (this.onBoom) this.onBoom();
  }
}
