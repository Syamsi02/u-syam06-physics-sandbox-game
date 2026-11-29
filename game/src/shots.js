// TUMBLEYARD — screenshot scenes behind ?shot=1|2|3|4. Each one builds a real
// scenario, places real parts, then steps the physics forward a fixed number of
// steps, so the frame is what a short game really looks like. Same seed, same frame.

import { spawnPart, spawnRope, nailBody } from './parts.js';
import { GROUND_Y, WORLD_W } from './world.js';

const STEP = 1 / 120;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function runSteps(world, seconds) {
  world.playing = true;
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) world.step(STEP);
  world.playing = false;
}

// Shot 1 — tower: a tall straight crate tower mid-topple under the star. Straight
// and level, so it stands until the shove; tilted crates pivot on their corners
// and the engine walks them apart, so the lean stays out of the shot.
function shotTower(world) {
  world.loadScenario('tower');
  const cx = WORLD_W / 2;
  const base = GROUND_Y - 30; // the starter platform's top: level 0 rests on it
  for (let level = 0; level < 8; level += 1) {
    const y = base - 22 - level * 44;
    world.addDynamic(spawnPart(world.engine, 'box', cx - 23, y, 0));
    world.addDynamic(spawnPart(world.engine, 'box', cx + 23, y, 0));
  }
  // A wheel and a ball waiting on the ground at the foot of the tower.
  world.addDynamic(spawnPart(world.engine, 'wheel', cx - 170, GROUND_Y - 26, 0));
  world.addDynamic(spawnPart(world.engine, 'ball', cx + 180, GROUND_Y - 18, 0));
  // Shove the top level so the tower is visibly mid-collapse.
  const top = world.dynamic[world.dynamic.length - 3];
  if (top) {
    top.vx = 170;
    top.angVel = 1.3;
  }
  runSteps(world, 0.65);
}

// Shot 2 — bridge: planks spanning the chasm, rover ball rolling across mid-span.
function shotBridge(world) {
  world.loadScenario('bridge');
  const rng = mulberry32(7);
  // A plank bridge laid flat on the cliff tops. Each plank is nailed at BOTH ends
  // — a plank nailed at one end pivots around the nail and the bridge folds — so
  // the span holds while the rover rolls across it.
  const planks = [530, 640, 750].map((x, i) => {
    const angle = (i - 1) * 0.02 + (rng() - 0.5) * 0.02;
    const p = spawnPart(world.engine, 'plank', x, GROUND_Y - 127, angle);
    world.addDynamic(p);
    return p;
  });
  for (const p of planks) {
    nailBody(world.engine, p, p.x - 50, p.y);
    nailBody(world.engine, p, p.x + 50, p.y);
  }
  // A beam on the bridge for the rover to roll over.
  world.addDynamic(spawnPart(world.engine, 'beam', 700, GROUND_Y - 149, 0.05));
  // The rover starts rolling from the left cliff onto the bridge.
  if (world.rover) {
    world.rover.x = 520;
    world.rover.y = GROUND_Y - 152;
    world.rover.vx = 230;
  }
  runSteps(world, 1.3);
}

// Shot 3 — castle: cannonball mid-flight, a second ball arcing in, blocks about
// to take the hit.
function shotCastle(world) {
  world.loadScenario('castle');
  world.cannon.angle = -0.42;
  const ball = world.fireCannon();
  if (ball) {
    // A second ball already arcing, for a busier frame.
    const second = spawnPart(world.engine, 'ball', 620, 330, 0);
    second.vx = 380;
    second.vy = -140;
    second.color = '#2b2b2b';
    second.label = 'cannonball';
    world.addDynamic(second);
  }
  runSteps(world, 0.75);
}

// Shot 4 — free yard: the wrecking ball mid-swing into a plank tower.
function shotYard(world) {
  world.loadScenario('yard');
  const cx = 900;
  // A plank tower right under the crane's swing.
  const base = GROUND_Y - 30;
  for (let row = 0; row < 4; row += 1) {
    const y = base - 15 - row * 46;
    world.addDynamic(spawnPart(world.engine, 'plank', cx - 40, y, 0.05));
    world.addDynamic(spawnPart(world.engine, 'box', cx + 30, y - 8, -0.08));
  }
  world.addDynamic(spawnPart(world.engine, 'barrel', cx - 110, base - 24, 0));
  // Pull the wrecking ball back and let it fly.
  if (world.crane) {
    const ball = world.crane.ball;
    ball.x = cx - 260;
    ball.y = 300;
    ball.vx = 420;
    ball.vy = 120;
  }
  runSteps(world, 1.2);
}

export function stageShot(name, world) {
  if (name === '2') shotBridge(world);
  else if (name === '3') shotCastle(world);
  else if (name === '4') shotYard(world);
  else shotTower(world);
  world.playing = false;
}
