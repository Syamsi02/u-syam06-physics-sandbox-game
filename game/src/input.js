// TUMBLEYARD — pointer input: placing parts, grabbing and throwing bodies, tying ropes,
// nailing parts down, erasing, and aiming the cannon. The canvas is scaled to fit the
// window; toWorld maps client pixels back into yard coordinates.

import { partById, spawnPart, spawnRope, nailBody } from './parts.js';

export class Pointer {
  constructor(canvas, world, ui) {
    this.canvas = canvas;
    this.world = world;
    this.ui = ui; // {toWorld, selectedPart, setSelectedPart, ghost, sound, onAction}
    this.dragging = null; // {body, ox, oy} grabbed body + grab offset
    this.ropeStart = null; // {x, y, body}
    this.placing = false;
    this.downPos = null;
    this.attach(canvas);
  }

  attach(canvas) {
    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('pointerleave', () => {
      this.ui.ghost.visible = false;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.ui.ghost.angle += (e.deltaY > 0 ? 1 : -1) * Math.PI / 12;
    }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  pos(e) {
    const rect = this.canvas.getBoundingClientRect();
    return this.ui.toWorld(e.clientX - rect.left, e.clientY - rect.top);
  }

  bodyAt(x, y) {
    // Topmost dynamic body under the point (skip ropes/anchors).
    const bodies = this.world.engine.bodies;
    for (let i = bodies.length - 1; i >= 0; i -= 1) {
      const b = bodies[i];
      if (b.invMass === 0 || b.kind === 'rope' || b.kind === 'anchor') continue;
      if (b.shape === 'circle') {
        if (Math.hypot(x - b.x, y - b.y) <= b.r + 4) return b;
      } else {
        const c = Math.cos(-b.angle);
        const s = Math.sin(-b.angle);
        const dx = x - b.x;
        const dy = y - b.y;
        const lx = dx * c - dy * s;
        const ly = dx * s + dy * c;
        if (Math.abs(lx) <= b.w / 2 + 4 && Math.abs(ly) <= b.h / 2 + 4) return b;
      }
    }
    return null;
  }

  onDown(e) {
    const p = this.pos(e);
    this.downPos = p;
    this.ui.sound.ensure();
    const tool = this.ui.selectedPart;
    if (tool === 'grab') {
      const b = this.bodyAt(p.x, p.y);
      if (b) this.dragging = { body: b, ox: p.x - b.x, oy: p.y - b.y };
      return;
    }
    if (tool === 'erase') {
      const b = this.bodyAt(p.x, p.y);
      if (b) {
        this.world.engine.remove(b);
        this.world.dynamic = this.world.dynamic.filter((d) => d !== b);
        this.ui.sound.knock();
      }
      return;
    }
    if (tool === 'nail') {
      const b = this.bodyAt(p.x, p.y);
      if (b && !b.nailed) {
        nailBody(this.world.engine, b, p.x, p.y);
        this.ui.sound.knock();
      }
      return;
    }
    if (tool === 'rope') {
      this.ropeStart = { x: p.x, y: p.y, body: this.bodyAt(p.x, p.y) };
      return;
    }
    if (tool === 'cannon' && this.world.scenario === 'castle') {
      // Aim at the click and fire.
      const c = this.world.cannon;
      c.angle = Math.atan2(p.y - c.y, p.x - c.x);
      this.world.fireCannon();
      return;
    }
    // Placing a part.
    this.placing = true;
    this.placeAt(p.x, p.y);
  }

  placeAt(x, y) {
    const part = partById(this.ui.selectedPart);
    if (!part.make) return;
    const b = spawnPart(this.world.engine, part.id, x, y, this.ui.ghost.angle);
    if (b) {
      this.world.dynamic.push(b);
      this.world.burst(x, y, '#ffffff', 6, 90);
      this.ui.sound.knock();
    }
  }

  onMove(e) {
    const p = this.pos(e);
    const part = partById(this.ui.selectedPart);
    const g = this.ui.ghost;
    g.x = p.x;
    g.y = p.y;
    g.visible = !!part.make;
    g.shape = part.make ? (part.id === 'wheel' || part.id === 'ball' || part.id === 'barrel' ? 'circle' : 'box') : 'box';
    if (part.make) {
      const probe = part.make(0, 0, 0);
      g.w = probe.w;
      g.h = probe.h;
      g.r = probe.r;
    }
    if (this.dragging) {
      const { body, ox, oy } = this.dragging;
      const tx = p.x - ox;
      const ty = p.y - oy;
      if (this.world.playing) {
        // Spring toward the pointer while the world runs.
        body.vx += (tx - body.x) * 0.9;
        body.vy += (ty - body.y) * 0.9;
        body.vx *= 0.86;
        body.vy *= 0.86;
      } else {
        body.x = tx;
        body.y = ty;
        body.vx = 0;
        body.vy = 0;
        body.angVel = 0;
      }
    }
    if (this.ropeStart) {
      this.ui.ropePreview = { x1: this.ropeStart.x, y1: this.ropeStart.y, x2: p.x, y2: p.y };
    }
  }

  onUp(e) {
    const p = this.pos(e);
    if (this.dragging) {
      const { body } = this.dragging;
      if (this.world.playing) {
        // A fling: keep the throw velocity.
        body.vx = Math.max(-900, Math.min(900, body.vx));
        body.vy = Math.max(-900, Math.min(900, body.vy));
      }
      this.dragging = null;
    }
    if (this.ropeStart) {
      const endBody = this.bodyAt(p.x, p.y);
      const beads = spawnRope(this.world.engine, this.ropeStart.x, this.ropeStart.y, p.x, p.y);
      if (beads.length > 0) {
        // Tie the ends to whatever they touch.
        if (this.ropeStart.body) {
          this.world.engine.pin(beads[0], beads[0].x, beads[0].y, this.ropeStart.body, this.ropeStart.x, this.ropeStart.y, 0);
        }
        if (endBody) {
          this.world.engine.pin(beads[beads.length - 1], beads[beads.length - 1].x, beads[beads.length - 1].y, endBody, p.x, p.y, 0);
        }
        this.ui.sound.knock();
      }
      this.ropeStart = null;
      this.ui.ropePreview = null;
    }
    this.placing = false;
  }
}
