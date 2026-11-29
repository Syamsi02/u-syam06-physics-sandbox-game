// TUMBLEYARD — a small rigid-body engine: circles and oriented boxes, SAT narrowphase,
// sequential-impulse solver with friction and restitution, pin joints and rope chains.
// Fixed timestep, deterministic for a given seed. No dependencies.

import { add, sub, scale, dot, cross, len, clamp } from './vec.js';

let NEXT_ID = 1;

export function makeBody(opts) {
  const b = {
    id: NEXT_ID++,
    shape: opts.shape || 'box', // 'box' | 'circle'
    x: opts.x || 0,
    y: opts.y || 0,
    vx: 0,
    vy: 0,
    angle: opts.angle || 0,
    angVel: 0,
    w: opts.w || 40, // box: full width
    h: opts.h || 40, // box: full height
    r: opts.r || 20, // circle: radius
    density: opts.density ?? 1,
    restitution: opts.restitution ?? 0.15,
    friction: opts.friction ?? 0.6,
    static: !!opts.static,
    kind: opts.kind || 'part',
    color: opts.color || '#c98f4e',
    label: opts.label || '',
    asleep: false,
    sleepTimer: 0,
  };
  if (b.shape === 'box') {
    b.mass = b.density * b.w * b.h / 1000;
    b.inertia = b.mass * (b.w * b.w + b.h * b.h) / 12;
  } else {
    b.mass = b.density * Math.PI * b.r * b.r / 1000;
    b.inertia = 0.5 * b.mass * b.r * b.r;
  }
  if (b.static) {
    b.mass = Infinity;
    b.inertia = Infinity;
  }
  b.invMass = b.mass === Infinity ? 0 : 1 / b.mass;
  b.invInertia = b.inertia === Infinity ? 0 : 1 / b.inertia;
  return b;
}

// World-space corners of a box body.
export function boxCorners(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const hw = b.w / 2;
  const hh = b.h / 2;
  const pts = [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ];
  return pts.map((p) => ({ x: b.x + p.x * c - p.y * s, y: b.y + p.x * s + p.y * c }));
}

function boxAxes(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return [
    { x: c, y: s },
    { x: -s, y: c },
  ];
}

// Narrowphase: returns an array of contacts {nx, ny, depth, px, py} (normal from A to
// B) or null. Box-box uses the Box2D-lite clipping manifold: the least-penetrating
// face of one box is the reference, the most anti-parallel face of the other is
// clipped against it, giving up to two contact points — a single midpoint contact
// makes stacks explode, so this matters.
function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    const depth = a.r + b.r - d;
    if (depth <= 0) return null;
    const n = d > 0.0001 ? { x: dx / d, y: dy / d } : { x: 1, y: 0 };
    return [{ nx: n.x, ny: n.y, depth, px: a.x + n.x * (a.r - depth / 2), py: a.y + n.y * (a.r - depth / 2) }];
  }
  if (a.shape === 'circle' && b.shape === 'box') {
    const hit = collideCircleBox(a, b);
    if (!hit) return null;
    return [{ nx: -hit.nx, ny: -hit.ny, depth: hit.depth, px: hit.px, py: hit.py }];
  }
  if (a.shape === 'box' && b.shape === 'circle') {
    const hit = collideCircleBox(b, a);
    if (!hit) return null;
    return [hit];
  }
  return collideBoxBox(a, b);
}

// For each face normal of A, how far B's nearest point sits past A's face plane.
// sep > 0 on any axis means separated; the returned sep is the least penetration.
function findAxisLeastPenetration(A, B) {
  const ca = boxCorners(A);
  const cb = boxCorners(B);
  let bestSep = -Infinity;
  let bestAxis = null;
  for (const ax of boxAxes(A)) {
    for (const sgn of [1, -1]) {
      const n = scale(ax, sgn);
      let v = ca[0];
      let best = -Infinity;
      for (const p of ca) {
        const d = dot(p, n);
        if (d > best) {
          best = d;
          v = p;
        }
      }
      let s = cb[0];
      best = -Infinity;
      for (const p of cb) {
        const d = dot(p, scale(n, -1));
        if (d > best) {
          best = d;
          s = p;
        }
      }
      const sep = dot(sub(s, v), n);
      if (sep > bestSep) {
        bestSep = sep;
        bestAxis = n;
      }
    }
  }
  return { axis: bestAxis, sep: bestSep };
}

function collideBoxBox(a, b) {
  const fa = findAxisLeastPenetration(a, b);
  if (fa.sep > 0) return null;
  const fb = findAxisLeastPenetration(b, a);
  if (fb.sep > 0) return null;
  // Reference face = the one with the least penetration; normal points from A to B.
  const flip = fb.sep > fa.sep;
  const ref = flip ? b : a;
  const inc = flip ? a : b;
  const n = flip ? scale(fb.axis, -1) : fa.axis;
  // The reference face's outward normal (points at the incident body). The incident
  // face is the one most anti-parallel to it — using n here instead of nRef picks
  // the incident body's FAR face when the reference is B, which invents a huge
  // depth and teleports the bodies apart.
  const nRef = flip ? fb.axis : fa.axis;
  // Incident face of the other box: its face most anti-parallel to nRef.
  const ci = boxCorners(inc);
  const axesI = boxAxes(inc);
  let incAxis = axesI[0];
  if (dot(axesI[1], nRef) < dot(axesI[0], nRef)) incAxis = axesI[1];
  if (dot(incAxis, nRef) > 0) incAxis = scale(incAxis, -1);
  let seg = ci.filter((p) => {
    const d = dot(sub(p, { x: inc.x, y: inc.y }), incAxis);
    return d > Math.max(...ci.map((q) => dot(sub(q, { x: inc.x, y: inc.y }), incAxis))) - 0.01;
  });
  if (seg.length !== 2) return null;
  // Clip the incident segment to the reference face's side planes.
  const t = { x: -n.y, y: n.x };
  const rc = { x: ref.x, y: ref.y };
  const half = Math.max(...boxCorners(ref).map((p) => Math.abs(dot(sub(p, rc), t))));
  const clip = (p1, p2, keep) => {
    const d1 = dot(sub(p1, rc), t);
    const d2 = dot(sub(p2, rc), t);
    const in1 = keep === 1 ? d1 <= half : d1 >= -half;
    const in2 = keep === 1 ? d2 <= half : d2 >= -half;
    if (in1 && in2) return [p1, p2];
    if (!in1 && !in2) return [];
    const f = (keep === 1 ? half - d1 : -half - d1) / (d2 - d1);
    const crossPt = { x: p1.x + (p2.x - p1.x) * f, y: p1.y + (p2.y - p1.y) * f };
    return in1 ? [p1, crossPt] : [crossPt, p2];
  };
  seg = clip(seg[0], seg[1], 1);
  if (seg.length < 2) return null;
  seg = clip(seg[0], seg[1], -1);
  if (seg.length < 2) return null;
  // Keep the clipped points that are at or below the reference face plane. The
  // reference vertex is the ref box's support point along the reference face's
  // outward normal (nRef) — using n here picks the ref box's FAR face when the
  // reference is B, which invents a full box-height of depth and teleports bodies.
  const rv = boxCorners(ref).reduce((best, p) => (dot(p, nRef) > dot(best, nRef) ? p : best));
  const hits = [];
  for (const p of seg) {
    const sep = dot(sub(p, rv), n);
    if (sep <= 0.01) hits.push({ nx: n.x, ny: n.y, depth: Math.max(0, -sep), px: p.x, py: p.y });
  }
  return hits.length > 0 ? hits : null;
}

function collideCircleBox(circle, box) {
  // Closest point on the (rotated) box to the circle centre, in box-local space.
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const qx = clamp(lx, -box.w / 2, box.w / 2);
  const qy = clamp(ly, -box.h / 2, box.h / 2);
  const ox = lx - qx;
  const oy = ly - qy;
  const d2 = ox * ox + oy * oy;
  if (d2 > circle.r * circle.r) return null;
  let nx;
  let ny;
  let depth;
  if (d2 > 0.000001) {
    const d = Math.sqrt(d2);
    depth = circle.r - d;
    // Local normal points from box toward circle.
    const lnx = ox / d;
    const lny = oy / d;
    const cc = Math.cos(box.angle);
    const ss = Math.sin(box.angle);
    nx = lnx * cc - lny * ss;
    ny = lnx * ss + lny * cc;
  } else {
    // Centre inside the box: push out along the smallest penetration axis.
    const px = box.w / 2 - Math.abs(lx);
    const py = box.h / 2 - Math.abs(ly);
    const cc = Math.cos(box.angle);
    const ss = Math.sin(box.angle);
    if (px < py) {
      const sgn = lx >= 0 ? 1 : -1;
      nx = sgn * cc;
      ny = sgn * ss;
      depth = circle.r + px;
    } else {
      const sgn = ly >= 0 ? 1 : -1;
      nx = -sgn * ss;
      ny = sgn * cc;
      depth = circle.r + py;
    }
  }
  const px = circle.x - nx * (circle.r - depth / 2);
  const py = circle.y - ny * (circle.r - depth / 2);
  return { nx, ny, depth, px, py };
}

function applyImpulse(b, ix, iy, px, py) {
  if (b.invMass === 0) return;
  b.vx += ix * b.invMass;
  b.vy += iy * b.invMass;
  const rx = px - b.x;
  const ry = py - b.y;
  b.angVel += b.invInertia * (rx * iy - ry * ix);
}

function velocityAt(b, px, py) {
  const rx = px - b.x;
  const ry = py - b.y;
  return { x: b.vx - b.angVel * ry, y: b.vy + b.angVel * rx };
}

export class Engine {
  constructor(opts = {}) {
    this.bodies = [];
    this.joints = []; // {a, b, ax, ay, bx, by, rest, stiff}
    this.gravity = opts.gravity ?? 980;
    this.wind = 0;
    this.time = 0;
    this.onImpact = null; // (a, b, speed, px, py) => void
  }

  add(body) {
    // Idempotent: spawnPart() already adds its body, and callers like
    // World.addDynamic() add it again — a body twice in this list collides with
    // itself and wrecks stacks, so never store it twice.
    if (!this.bodies.includes(body)) this.bodies.push(body);
    return body;
  }

  remove(body) {
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
    this.joints = this.joints.filter((j) => j.a !== body && j.b !== body);
  }

  // Pin two bodies together at world points (ax, ay on a; bx, by on b). rest=0 welds them.
  pin(a, ax, ay, b, bx, by, rest = 0) {
    const j = { a, b, ax, ay, bx, by, rest, stiff: 1 };
    this.joints.push(j);
    return j;
  }

  // A rope: a chain of small circle bodies between two anchor points.
  rope(x1, y1, x2, y2, segments = 8) {
    const pts = [];
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const p = makeBody({
        shape: 'circle',
        x: x1 + (x2 - x1) * t,
        y: y1 + (y2 - y1) * t,
        r: 3,
        density: 0.2,
        friction: 0.2,
        restitution: 0,
        kind: 'rope',
        color: '#8a6b3f',
      });
      this.add(p);
      pts.push(p);
    }
    const segLen = Math.hypot(x2 - x1, y2 - y1) / segments;
    for (let i = 0; i < segments; i += 1) {
      this.pin(pts[i], pts[i].x, pts[i].y, pts[i + 1], pts[i + 1].x, pts[i + 1].y, segLen);
    }
    return pts;
  }

  step(dt) {
    this.time += dt;
    const g = this.gravity;
    for (const b of this.bodies) {
      if (b.invMass === 0) continue;
      b.vy += g * dt;
      b.vx += this.wind * dt * 0.4;
      // Mild air drag keeps wild spins readable.
      b.vx *= 0.9995;
      b.vy *= 0.9995;
      b.angVel *= 0.999;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.angVel * dt;
    }
    this.solveJoints();
    this.solveCollisions();
  }

  solveJoints() {
    for (let iter = 0; iter < 20; iter += 1) {
      for (const j of this.joints) {
        const pa = worldPoint(j.a, j.ax, j.ay);
        const pb = worldPoint(j.b, j.bx, j.by);
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const d = Math.hypot(dx, dy);
        const err = d - j.rest;
        if (Math.abs(err) < 0.01 || d < 0.0001) continue;
        const nx = dx / d;
        const ny = dy / d;
        const totalInv = j.a.invMass + j.b.invMass;
        if (totalInv === 0) continue;
        const corr = (err * 0.5 * j.stiff) / totalInv;
        j.a.x += nx * corr * j.a.invMass;
        j.a.y += ny * corr * j.a.invMass;
        j.b.x -= nx * corr * j.b.invMass;
        j.b.y -= ny * corr * j.b.invMass;
      }
    }
  }

  solveCollisions() {
    const bodies = this.bodies;
    // Uniform-grid broadphase.
    const cell = 120;
    const grid = new Map();
    for (const b of bodies) {
      const r = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
      const minX = Math.floor((b.x - r) / cell);
      const maxX = Math.floor((b.x + r) / cell);
      const minY = Math.floor((b.y - r) / cell);
      const maxY = Math.floor((b.y + r) / cell);
      for (let gx = minX; gx <= maxX; gx += 1) {
        for (let gy = minY; gy <= maxY; gy += 1) {
          const key = `${gx},${gy}`;
          let arr = grid.get(key);
          if (!arr) {
            arr = [];
            grid.set(key, arr);
          }
          arr.push(b);
        }
      }
    }
    const seen = new Set();
    const contacts = [];
    for (const arr of grid.values()) {
      for (let i = 0; i < arr.length; i += 1) {
        for (let k = i + 1; k < arr.length; k += 1) {
          const a = arr[i];
          const b = arr[k];
          if (a === b) continue; // same body twice in one cell: no self-collision
          const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
          if (seen.has(key)) continue;
          seen.add(key);
          if (a.invMass === 0 && b.invMass === 0) continue;
          const hits = collide(a, b);
          if (hits) {
            for (const hit of hits) {
              const c = { a, b, ...hit, jnAcc: 0, jtAcc: 0, targetVn: 0 };
              // Restitution target from the approach speed at detection: only a
              // real hit (faster than 120 px/s) bounces, and only once per step.
              const va0 = velocityAt(a, c.px, c.py);
              const vb0 = velocityAt(b, c.px, c.py);
              const vn0 = (vb0.x - va0.x) * c.nx + (vb0.y - va0.y) * c.ny;
              const impact0 = -vn0;
              if (impact0 > 120) {
                c.targetVn = Math.min(a.restitution, b.restitution) * impact0;
                if (this.onImpact) this.onImpact(a, b, impact0, c.px, c.py);
              }
              contacts.push(c);
            }
          }
        }
      }
    }
    // Warm starting: a resting stack's contacts carry nearly the same impulse
    // every step, so start each contact from last step's accumulated impulse
    // (applied to the velocities now) instead of from zero. Without this, tall
    // stacks need dozens of iterations to converge and walk themselves apart.
    const warm = this.warmStarts ?? new Map();
    for (const c of contacts) {
      const w = warm.get(contactKey(c));
      if (!w) continue;
      c.jnAcc = w.jn;
      c.jtAcc = w.jt;
      applyImpulse(c.a, -c.nx * w.jn, -c.ny * w.jn, c.px, c.py);
      applyImpulse(c.b, c.nx * w.jn, c.ny * w.jn, c.px, c.py);
      const tx = -c.ny;
      const ty = c.nx;
      applyImpulse(c.a, -tx * w.jt, -ty * w.jt, c.px, c.py);
      applyImpulse(c.b, tx * w.jt, ty * w.jt, c.px, c.py);
    }
    // Sequential impulses, twenty passes, warm-started (see above): enough for a
    // tall aligned stack to converge; tilted stacks lean on their corners and
    // topple instead of standing, which is the game working, not a bug.
    for (let iter = 0; iter < 20; iter += 1) {
      for (const c of contacts) {
        this.resolveContact(c);
      }
    }
    // Debug hook: the contacts found this step, for tests and screenshots.
    this.lastContacts = contacts;
    // Remember this step's accumulated impulses for next step's warm start.
    const nextWarm = new Map();
    for (const c of contacts) {
      nextWarm.set(contactKey(c), { jn: c.jnAcc, jt: c.jtAcc });
    }
    this.warmStarts = nextWarm;
    // Positional correction.
    for (const c of contacts) {
      const totalInv = c.a.invMass + c.b.invMass;
      if (totalInv === 0) continue;
      const slop = 0.5;
      const corr = Math.max(c.depth - slop, 0) * 0.4 / totalInv;
      c.a.x -= c.nx * corr * c.a.invMass;
      c.a.y -= c.ny * corr * c.a.invMass;
      c.b.x += c.nx * corr * c.b.invMass;
      c.b.y += c.ny * corr * c.b.invMass;
    }
  }

  // One contact, one iteration. Impulses ACCUMULATE across iterations (Box2D-lite
  // style): each pass applies only the change from the previous pass, clamped so a
  // contact can only push, never pull. Re-applying the full impulse every pass made
  // two-point contacts fight each other — each corner spun the box, the other corner
  // over-corrected, and stacks walked themselves apart.
  resolveContact(c) {
    const { a, b } = c;
    const raX = c.px - a.x;
    const raY = c.py - a.y;
    const rbX = c.px - b.x;
    const rbY = c.py - b.y;
    // Normal impulse.
    const va = velocityAt(a, c.px, c.py);
    const vb = velocityAt(b, c.px, c.py);
    const vn = (vb.x - va.x) * c.nx + (vb.y - va.y) * c.ny;
    const raCn = raX * c.ny - raY * c.nx;
    const rbCn = rbX * c.ny - rbY * c.nx;
    const massN = a.invMass + b.invMass + a.invInertia * raCn * raCn + b.invInertia * rbCn * rbCn;
    if (massN > 0) {
      let dJn = -(vn - c.targetVn) / massN;
      const oldJn = c.jnAcc;
      c.jnAcc = Math.max(0, oldJn + dJn);
      dJn = c.jnAcc - oldJn;
      applyImpulse(a, -c.nx * dJn, -c.ny * dJn, c.px, c.py);
      applyImpulse(b, c.nx * dJn, c.ny * dJn, c.px, c.py);
    }
    // Friction impulse, capped by the accumulated normal impulse.
    const tx = -c.ny;
    const ty = c.nx;
    const va2 = velocityAt(a, c.px, c.py);
    const vb2 = velocityAt(b, c.px, c.py);
    const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
    const raCt = raX * ty - raY * tx;
    const rbCt = rbX * ty - rbY * tx;
    const massT = a.invMass + b.invMass + a.invInertia * raCt * raCt + b.invInertia * rbCt * rbCt;
    if (massT > 0) {
      const mu = Math.sqrt(a.friction * b.friction);
      let dJt = -vt / massT;
      const maxFriction = mu * c.jnAcc;
      const oldJt = c.jtAcc;
      c.jtAcc = clamp(oldJt + dJt, -maxFriction, maxFriction);
      dJt = c.jtAcc - oldJt;
      applyImpulse(a, -tx * dJt, -ty * dJt, c.px, c.py);
      applyImpulse(b, tx * dJt, ty * dJt, c.px, c.py);
    }
  }
}

function contactKey(c) {
  // Matches a contact to the same contact last step: same pair, same corner
  // (quantized so a millimetre of drift still matches), same normal direction.
  return `${c.a.id}:${c.b.id}:${Math.round(c.px / 2)}:${Math.round(c.py / 2)}:${c.nx.toFixed(1)}:${c.ny.toFixed(1)}`;
}

function worldPoint(b, lx, ly) {
  // (lx, ly) is a world point captured at pin time; track it through the body's motion
  // by storing the local offset on first use.
  if (b._pinLocal === undefined) b._pinLocal = new Map();
  const key = `${lx},${ly}`;
  let local = b._pinLocal.get(key);
  if (!local) {
    const dx = lx - b.x;
    const dy = ly - b.y;
    const c = Math.cos(-b.angle);
    const s = Math.sin(-b.angle);
    local = { x: dx * c - dy * s, y: dx * s + dy * c };
    b._pinLocal.set(key, local);
  }
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return { x: b.x + local.x * c - local.y * s, y: b.y + local.x * s + local.y * c };
}

export { add, sub, scale, dot, cross, len };
