// TUMBLEYARD — the buildable parts: what the toolbar offers, what each part is made of,
// and how to spawn one into the engine. Materials differ in weight, bounce and grip,
// so a tower of planks behaves nothing like a pile of rubber balls.

import { makeBody } from './engine.js';

export const PARTS = [
  {
    id: 'plank',
    name: 'Plank',
    icon: '▬',
    hint: 'Long light beam — bridge spans, tower walls',
    make: (x, y, angle) => makeBody({ shape: 'box', x, y, angle, w: 120, h: 14, density: 0.7, restitution: 0.1, friction: 0.7, kind: 'plank', color: '#c98f4e', label: 'plank' }),
  },
  {
    id: 'beam',
    name: 'Beam',
    icon: '▭',
    hint: 'Short heavy block — foundations, counterweight',
    make: (x, y, angle) => makeBody({ shape: 'box', x, y, angle, w: 64, h: 30, density: 1.4, restitution: 0.05, friction: 0.8, kind: 'beam', color: '#7a6a58', label: 'beam' }),
  },
  {
    id: 'wheel',
    name: 'Wheel',
    icon: '◉',
    hint: 'Rolls freely — carts, cranes, catapults',
    make: (x, y, angle) => makeBody({ shape: 'circle', x, y, r: 26, density: 0.9, restitution: 0.3, friction: 0.25, kind: 'wheel', color: '#3e5c76', label: 'wheel' }),
  },
  {
    id: 'ball',
    name: 'Bouncy Ball',
    icon: '●',
    hint: 'Very bouncy — the rover, the test weight',
    make: (x, y, angle) => makeBody({ shape: 'circle', x, y, r: 18, density: 0.8, restitution: 0.85, friction: 0.4, kind: 'ball', color: '#e4572e', label: 'ball' }),
  },
  {
    id: 'box',
    name: 'Crate',
    icon: '▣',
    hint: 'Sturdy cube — stack it, stand on it',
    make: (x, y, angle) => makeBody({ shape: 'box', x, y, angle, w: 44, h: 44, density: 1.0, restitution: 0.1, friction: 0.75, kind: 'box', color: '#d9a441', label: 'crate' }),
  },
  {
    id: 'barrel',
    name: 'Boom Barrel',
    icon: '⬤',
    hint: 'Pops with a bang when hit hard — demolition',
    make: (x, y, angle) => makeBody({ shape: 'circle', x, y, r: 20, density: 0.6, restitution: 0.2, friction: 0.5, kind: 'barrel', color: '#8e2f32', label: 'barrel' }),
  },
  {
    id: 'rope',
    name: 'Rope',
    icon: '〜',
    hint: 'Drag from one part to another to tie them',
    make: null, // ropes are made by dragging, see spawnRope
  },
  {
    id: 'nail',
    name: 'Nail',
    icon: '✚',
    hint: 'Pins a part to the world — click a part to nail it',
    make: null,
  },
];

export function partById(id) {
  return PARTS.find((p) => p.id === id) || PARTS[0];
}

// Spawn a part body at a world point. Returns the body (already added to the engine).
export function spawnPart(engine, partId, x, y, angle = 0) {
  const part = partById(partId);
  if (!part.make) return null;
  const body = part.make(x, y, angle);
  engine.add(body);
  return body;
}

// A rope between two world points, made of chained beads. Returns the bead bodies.
export function spawnRope(engine, x1, y1, x2, y2) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 24) return [];
  const segments = Math.max(4, Math.min(14, Math.round(length / 22)));
  return engine.rope(x1, y1, x2, y2, segments);
}

// Nail a body to the world at a point: pin it to a static anchor body.
export function nailBody(engine, body, x, y) {
  const anchor = makeBody({ shape: 'circle', x, y, r: 2, static: true, kind: 'anchor', color: '#00000000' });
  engine.add(anchor);
  engine.pin(anchor, x, y, body, x, y, 0);
  body.nailed = true;
  return anchor;
}
