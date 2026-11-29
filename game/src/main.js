// TUMBLEYARD — the game itself: loop, DOM toolbar and scenario bar, keyboard,
// canvas scaling, and wiring the world to sound and goals. Play it in a desktop
// browser from static files, no network request. ?shot=1..4 stages a screenshot scene.

import { World, SCENARIOS, WORLD_W, WORLD_H } from './world.js';
import { drawWorld } from './render.js';
import { SoundBank } from './audio.js';
import { Pointer } from './input.js';
import { PARTS, partById } from './parts.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const world = new World();
const sound = new SoundBank();

const ui = {
  selectedPart: 'plank',
  ghost: { x: 0, y: 0, angle: 0, visible: false, shape: 'box', w: 120, h: 14, r: 18 },
  ropePreview: null,
  sound,
  toWorld: (cx, cy) => {
    const s = view.scale;
    return { x: (cx - view.ox) / s, y: (cy - view.oy) / s };
  },
};

const view = { scale: 1, ox: 0, oy: 0, w: WORLD_W, h: WORLD_H };

function resize() {
  // Measure the real chrome (top bar + goal line + toolbar + help) so the canvas
  // always fits the window exactly instead of overflowing below the fold.
  const chrome =
    document.getElementById('topbar').offsetHeight +
    document.getElementById('goal-line').offsetHeight +
    document.getElementById('toolbar').offsetHeight +
    document.getElementById('help').offsetHeight;
  const cw = window.innerWidth;
  const ch = Math.max(200, window.innerHeight - chrome);
  canvas.width = cw;
  canvas.height = ch;
  const s = Math.min(cw / WORLD_W, ch / WORLD_H);
  view.scale = s;
  view.ox = (cw - WORLD_W * s) / 2;
  view.oy = (ch - WORLD_H * s) / 2;
}
window.addEventListener('resize', resize);
resize();

const pointer = new Pointer(canvas, world, ui);

// --- toolbar ---------------------------------------------------------------

const toolbar = document.getElementById('toolbar');
const TOOLS = [
  { id: 'grab', name: 'Grab', icon: '✋', hint: 'Drag parts — throw them while playing' },
  { id: 'erase', name: 'Erase', icon: '⌫', hint: 'Click a part to remove it' },
  { id: 'cannon', name: 'Cannon', icon: '💣', hint: 'Castle only: click to aim and fire' },
];
function buildToolbar() {
  toolbar.innerHTML = '';
  for (const part of PARTS) {
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.tool = part.id;
    b.title = part.hint;
    b.innerHTML = `<span class="ico">${part.icon}</span><span class="nm">${part.name}</span>`;
    b.addEventListener('click', () => selectTool(part.id));
    toolbar.appendChild(b);
  }
  for (const tool of TOOLS) {
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.tool = tool.id;
    b.title = tool.hint;
    b.innerHTML = `<span class="ico">${tool.icon}</span><span class="nm">${tool.name}</span>`;
    b.addEventListener('click', () => selectTool(tool.id));
    toolbar.appendChild(b);
  }
  // Play / pause + world controls.
  const controls = document.createElement('div');
  controls.className = 'controls';
  controls.innerHTML = `
    <button id="btn-play" class="ctl" title="Space: run or pause the physics">▶ Play</button>
    <button id="btn-gravity" class="ctl" title="G: cycle gravity — Earth, Moon, Jupiter">🌍 Earth</button>
    <button id="btn-wind" class="ctl" title="W: cycle wind">🍃 Calm</button>
    <button id="btn-clear" class="ctl" title="C: start this scene over">↺ Clear</button>
    <button id="btn-sound" class="ctl" title="M: mute">🔊 Sound</button>`;
  toolbar.appendChild(controls);
  document.getElementById('btn-play').addEventListener('click', togglePlay);
  document.getElementById('btn-gravity').addEventListener('click', cycleGravity);
  document.getElementById('btn-wind').addEventListener('click', cycleWind);
  document.getElementById('btn-clear').addEventListener('click', () => world.loadScenario(world.scenario));
  document.getElementById('btn-sound').addEventListener('click', toggleSound);
}

function selectTool(id) {
  ui.selectedPart = id;
  document.querySelectorAll('#toolbar .tool').forEach((el) => {
    el.classList.toggle('active', el.dataset.tool === id);
  });
}

function togglePlay() {
  world.playing = !world.playing;
  document.getElementById('btn-play').textContent = world.playing ? '⏸ Pause' : '▶ Play';
}

const GRAVITIES = [
  { name: '🌍 Earth', g: 980 },
  { name: '🌙 Moon', g: 380 },
  { name: '🪐 Jupiter', g: 1650 },
];
let gravityIdx = 0;
function cycleGravity() {
  gravityIdx = (gravityIdx + 1) % GRAVITIES.length;
  const g = GRAVITIES[gravityIdx];
  world.engine.gravity = g.g;
  document.getElementById('btn-gravity').textContent = g.name;
}

const WINDS = [
  { name: '🍃 Calm', w: 0 },
  { name: '🌬️ Breeze →', w: 140 },
  { name: '🌪️ Gale ←', w: -220 },
];
let windIdx = 0;
function cycleWind() {
  windIdx = (windIdx + 1) % WINDS.length;
  world.windTarget = WINDS[windIdx].w;
  document.getElementById('btn-wind').textContent = WINDS[windIdx].name;
}

function toggleSound() {
  const muted = sound.toggleMute();
  document.getElementById('btn-sound').textContent = muted ? '🔇 Muted' : '🔊 Sound';
}

// --- scenario bar ----------------------------------------------------------

const scenBar = document.getElementById('scenarios');
function buildScenarios() {
  scenBar.innerHTML = '';
  for (const s of SCENARIOS) {
    const b = document.createElement('button');
    b.className = 'scen';
    b.dataset.scen = s.id;
    b.title = s.blurb;
    b.textContent = s.name;
    b.addEventListener('click', () => loadScenario(s.id));
    scenBar.appendChild(b);
  }
}

function loadScenario(id) {
  world.loadScenario(id);
  document.querySelectorAll('#scenarios .scen').forEach((el) => {
    el.classList.toggle('active', el.dataset.scen === id);
  });
  document.getElementById('goal-line').textContent = SCENARIOS.find((s) => s.id === id).blurb;
  document.getElementById('btn-play').textContent = '▶ Play';
}

// --- keyboard --------------------------------------------------------------

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
  const all = [...PARTS.map((p) => p.id), ...TOOLS.map((t) => t.id)];
  if (keys.includes(e.key)) {
    const idx = Number(e.key) - 1;
    if (all[idx]) selectTool(all[idx]);
  } else if (e.code === 'Space') {
    e.preventDefault();
    togglePlay();
  } else if (e.key === 'r' || e.key === 'R') {
    ui.ghost.angle += Math.PI / 12;
  } else if (e.key === 'g' || e.key === 'G') {
    cycleGravity();
  } else if (e.key === 'w' || e.key === 'W') {
    cycleWind();
  } else if (e.key === 'm' || e.key === 'M') {
    toggleSound();
  } else if (e.key === 'c' || e.key === 'C') {
    world.loadScenario(world.scenario);
  }
});

// --- sound + goal wiring ---------------------------------------------------

world.engine.onImpact = (a, b, speed, x, y) => {
  sound.thud(speed);
  const barrel = a.kind === 'barrel' ? a : b.kind === 'barrel' ? b : null;
  if (barrel && speed > 260) {
    world.explodeBarrel(barrel);
    sound.boom();
  }
  if (speed > 420) {
    world.burst(x, y, '#ffffff', 8, 140);
  }
};
world.onGoal = () => sound.fanfare();
world.onBoom = () => sound.boom();
world.onShoot = () => sound.knock();

// --- score line ------------------------------------------------------------

function updateHud() {
  document.getElementById('score').textContent = `★ ${world.score}`;
  const done = Object.keys(world.goalsDone).length;
  document.getElementById('goals').textContent = world.scenario === 'yard' ? 'Free play' : done > 0 ? '✓ Goal complete!' : 'Goal open';
}

// --- main loop -------------------------------------------------------------

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
let last = performance.now();
let elapsed = 0;

buildToolbar();
buildScenarios();
selectTool('plank');
loadScenario('tower');

if (shot) {
  // Screenshot mode: stage the scene deterministically, draw once, freeze.
  stageShot(shot, world);
  resize();
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  drawWorld(ctx, world, 1.7, null);
  document.getElementById('goal-line').textContent = SCENARIOS.find((s) => s.id === world.scenario)?.blurb || '';
  document.title = `TUMBLEYARD — shot ${shot}`;
} else {
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    elapsed += dt;
    // Fixed-step physics: two 1/120 substeps per frame keep towers stable.
    if (world.playing) {
      world.step(1 / 120);
      world.step(1 / 120);
    } else {
      world.step(0);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const shx = world.shake > 0 ? (Math.random() - 0.5) * world.shake : 0;
    const shy = world.shake > 0 ? (Math.random() - 0.5) * world.shake : 0;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox + shx, view.oy + shy);
    drawWorld(ctx, world, elapsed, ui.ghost);
    // Rope preview while tying.
    if (ui.ropePreview) {
      ctx.strokeStyle = '#8a6b3f';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ui.ropePreview.x1, ui.ropePreview.y1);
      ctx.lineTo(ui.ropePreview.x2, ui.ropePreview.y2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    updateHud();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
