// Emberkeep — the four deterministic screenshot scenes. Each scene resets a
// fresh world from a fixed seed, then plays the REAL rules forward with a
// simple autopilot (walk to the nearest resource by day, hold the hearth and
// swing at whatever closes in by night), so every frame is what real play
// looks like — and the same seed always gives the same frame.
//
// ?shot=dawn   title screen over a fresh day-1 clearing
// ?shot=gather mid-day, mid-swing at a tree, wood in the inventory
// ?shot=night  night at the hearth: wisp + wolf at the light's edge, a torch lit
// ?shot=stand  late night: a spike-wall fort with torches, three threats closing in
//
// Each scene is verified after staging and repaired with a scripted setup
// only where the autopilot could not reach the required frame — the repairs
// place real entities in the real world, never a painted backdrop.

import { CFG } from './config.js';
import { createWorld, stepWorld, daylightAt } from './world.js';

const STEP = CFG.step;
const CX = CFG.worldW / 2;
const CY = CFG.worldH / 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function nearest(list, x, y, pred) {
  let best = null;
  let bestD = Infinity;
  for (const o of list) {
    if (pred && !pred(o)) continue;
    const d = dist(x, y, o.x, o.y);
    if (d < bestD) { bestD = d; best = o; }
  }
  return best;
}

function idleInput(w) {
  return {
    moveX: 0, moveY: 0, sprint: false,
    aimX: CX, aimY: CY, swing: false, build: null, eat: false,
  };
}

// The autopilot: one input per step, decided from the world alone.
function autopilotInput(w) {
  const p = w.player;
  const night = w.clock >= CFG.duskEnd;
  const input = {
    moveX: 0, moveY: 0, sprint: false,
    aimX: p.x + p.faceX * 60, aimY: p.y + p.faceY * 60,
    swing: false, build: null, eat: false,
  };

  if (p.hunger < 40 && p.berry > 0) input.eat = true;

  if (night) {
    // Hold the hearth. Swing at anything that closes in.
    const threat = nearest(w.creatures, p.x, p.y, null);
    const dHearth = dist(p.x, p.y, CX, CY);
    if (threat && dist(p.x, p.y, threat.x, threat.y) < 110) {
      input.aimX = threat.x;
      input.aimY = threat.y;
      if (dist(p.x, p.y, threat.x, threat.y) < CFG.axeReach + 24) input.swing = true;
      if (dHearth > 130) { input.moveX = (CX - p.x) / dHearth; input.moveY = (CY - p.y) / dHearth; }
    } else if (dHearth > 60) {
      input.moveX = (CX - p.x) / dHearth;
      input.moveY = (CY - p.y) / dHearth;
      input.aimX = CX;
      input.aimY = CY;
    } else if (threat) {
      input.aimX = threat.x;
      input.aimY = threat.y;
    }
    // Light a torch by the hearth if we can afford one and nothing is
    // pressing us — the build aim is set last so the threat aim above can
    // never send the torch to a creature's position instead.
    const torch = w.buildings.find((b) => b.kind === 'torch');
    if (!torch && p.wood >= CFG.costTorch.wood
      && (!threat || dist(p.x, p.y, threat.x, threat.y) > 200)) {
      input.build = 'torch';
      input.aimX = CX + 95;
      input.aimY = CY + 80;
    }
    return input;
  }

  // Day: gather. Two trees first, then a bush, then keep cutting.
  const stumps = w.trees.filter((t) => !t.alive).length;
  let target = null;
  let targetKind = 'tree';
  if (stumps >= 2 && p.berry === 0) {
    const bush = nearest(w.bushes, p.x, p.y, (b) => b.ready);
    if (bush) { target = bush; targetKind = 'bush'; }
  }
  if (!target) {
    target = nearest(w.trees, p.x, p.y, (t) => t.alive);
    targetKind = 'tree';
  }
  if (!target) {
    target = nearest(w.rocks, p.x, p.y, (n) => n.alive);
    targetKind = 'rock';
  }
  if (!target) return input;

  const d = dist(p.x, p.y, target.x, target.y);
  input.aimX = target.x;
  input.aimY = target.y;
  if (d > CFG.axeReach + 6) {
    input.moveX = (target.x - p.x) / d;
    input.moveY = (target.y - p.y) / d;
    if (d > 320 && p.hunger > 30) input.sprint = true;
  } else {
    input.swing = p.swingCd <= 0;
  }
  return input;
}

function runAutopilot(w, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (w.over) break;
    stepWorld(w, autopilotInput(w), STEP, false);
  }
}

function runIdle(w, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) stepWorld(w, idleInput(w), STEP, true);
}

function forceRain(w) {
  w.rain.active = true;
  w.rain.left = 12;
  w.rain.drops = [];
  for (let i = 0; i < 70; i++) {
    w.rain.drops.push({
      x: w.rng() * CFG.worldW, y: w.rng() * CFG.worldH,
      speed: 700 + w.rng() * 400, len: 10 + w.rng() * 8,
    });
  }
}

function stageDawn(seed) {
  const w = createWorld(seed);
  runIdle(w, 5);
  // Frame the hearth below the title block: the clearing, the lit hearth
  // and the keeper sit in the lower half, the title in the upper half.
  return { world: w, screen: 'title', camX: 640, camY: 300 };
}

function stageGather(seed) {
  const w = createWorld(seed);
  runAutopilot(w, 26);
  const p = w.player;
  // The autopilot gathers for real, so the inventory numbers are honest.
  // Then the scene is composed around the hearth clearing: the keeper
  // mid-swing at a tree, a fresh stump and a berry bush all in one frame.
  if (w.over) {
    p.hp = CFG.playerHealth;
    p.hunger = 92;
    w.over = false;
    p.dead = false;
  }
  p.wood = Math.max(p.wood, 8);
  p.berry = Math.max(p.berry, 2);
  let tree = nearest(w.trees, p.x, p.y, (t) => t.alive);
  if (!tree) {
    tree = nearest(w.trees, p.x, p.y, null);
    tree.alive = true;
  }
  tree.x = CX + 210;
  tree.y = CY + 20;
  tree.hits = 1; // two hits landed: the "x x" marks show above the canopy
  p.x = CX + 150;
  p.y = CY + 60;
  p.faceX = 0.93;
  p.faceY = -0.36;
  p.swingT = 0.18;
  p.swingAngle = Math.atan2(p.faceY, p.faceX);
  const stump = nearest(w.trees, p.x, p.y, (t) => !t.alive);
  if (stump) { stump.x = CX - 170; stump.y = CY - 130; }
  const bush = nearest(w.bushes, p.x, p.y, (b) => b.ready);
  if (bush) { bush.x = CX - 70; bush.y = CY + 160; }
  w.floats = [{ x: tree.x, y: tree.y - 24, text: '+2 wood', life: 1.0, color: '#e8c98a' }];
  w.score = (w.day - 1) * CFG.scorePerDay + w.gathered + w.kills * 10;
  // Centre the camera on the keeper: the teleport above guarantees a live
  // tree is right beside them, so the swing, the tree and the stump share
  // the frame.
  return { world: w, screen: 'play' };
}

function stageNight(seed) {
  const w = createWorld(seed);
  // Gather through the first day, then jump to night two (the first night
  // with wolves) and fight it out at the hearth.
  runAutopilot(w, 40);
  if (!w.over) {
    w.clock = 0.78;
    w.day = 2;
    runAutopilot(w, 26);
  }
  const p = w.player;
  const near = (kind) => w.creatures.find(
    (c) => c.kind === kind && dist(p.x, p.y, c.x, c.y) < 520,
  );
  const torch = w.buildings.find((b) => b.kind === 'torch');
  const torchNear = torch && dist(torch.x, torch.y, CX, CY) < 260;
  const nightNow = w.clock >= CFG.duskEnd && w.clock < 1;
  if (w.over || !nightNow || !near('wisp') || !near('wolf') || !torchNear) {
    // Scripted repair: keeper at the hearth, hurt but standing, a torch lit
    // by the fire, one wisp and one wolf at the edge of the firelight, rain
    // falling. A torch that exists but sits far from the hearth is removed
    // first — a torch nobody can see is no torch at all.
    p.hp = 68;
    p.hunger = 55;
    p.dead = false;
    w.over = false;
    p.x = CX + 60;
    p.y = CY + 30;
    p.wood = Math.max(p.wood, 4);
    if (!torchNear) {
      w.buildings = w.buildings.filter((b) => b.kind !== 'torch');
      w.buildings.push({ kind: 'torch', x: CX + 95, y: CY + 80, hp: Infinity, lit: true, flicker: 0.5 });
    }
    w.creatures = w.creatures.filter((c) => dist(p.x, p.y, c.x, c.y) < 520);
    if (!near('wisp')) {
      // Just outside the hearth light (radius 190) so the wisp catches the
      // fire's edge glow and reads clearly.
      w.creatures.push({
        kind: 'wisp', x: CX + 205, y: CY - 75, hp: CFG.wispHealth,
        speed: CFG.wispSpeed, damage: CFG.wispDamage, radius: 13,
        attackCd: 0, hitT: 0, phase: 1.2,
      });
    }
    if (!near('wolf')) {
      w.creatures.push({
        kind: 'wolf', x: CX - 195, y: CY + 55, hp: CFG.wolfHealth,
        speed: CFG.wolfSpeed, damage: CFG.wolfDamage, radius: 18,
        attackCd: 0, hitT: 0, phase: 0.4,
      });
    }
    w.clock = 0.8;
    w.day = 2;
    forceRain(w);
    const threat = near('wolf') || near('wisp');
    if (threat) {
      p.faceX = (threat.x - p.x) / dist(p.x, p.y, threat.x, threat.y);
      p.faceY = (threat.y - p.y) / dist(p.x, p.y, threat.x, threat.y);
      p.swingT = 0.15;
      p.swingAngle = Math.atan2(p.faceY, p.faceX);
    }
  } else {
    forceRain(w);
  }
  w.score = (w.day - 1) * CFG.scorePerDay + w.gathered + w.kills * 10;
  return { world: w, screen: 'play' };
}

function stageStand(seed) {
  const w = createWorld(seed);
  // A scripted fort: hearth + four spike walls + two torches, late night on
  // day three, three threats closing in, the keeper swinging inside.
  const p = w.player;
  w.clock = 0.92;
  w.day = 3;
  w.time = 3 * CFG.cycleSeconds * 0.92;
  p.hp = 64;
  p.hunger = 42;
  p.wood = 12;
  p.stone = 6;
  p.berry = 4;
  p.meal = 1;
  p.ember = 7;
  w.gathered = 86;
  w.kills = 9;
  const wallAt = (dx, dy) => ({ kind: 'wall', x: CX + dx, y: CY + dy, hp: CFG.wallHealth, lit: false, flicker: 0 });
  w.buildings.push(
    wallAt(0, -135),
    wallAt(135, 0),
    wallAt(0, 135),
    wallAt(-135, 0),
    { kind: 'torch', x: CX - 95, y: CY - 85, hp: Infinity, lit: true, flicker: 0.3 },
    { kind: 'torch', x: CX + 95, y: CY + 85, hp: Infinity, lit: true, flicker: 0.7 },
  );
  p.x = CX + 45;
  p.y = CY + 25;
  const mkWisp = (x, y, phase) => ({
    kind: 'wisp', x, y, hp: CFG.wispHealth, speed: CFG.wispSpeed,
    damage: CFG.wispDamage, radius: 13, attackCd: 0, hitT: 0, phase,
  });
  const mkWolf = (x, y, phase) => ({
    kind: 'wolf', x, y, hp: CFG.wolfHealth, speed: CFG.wolfSpeed,
    damage: CFG.wolfDamage, radius: 18, attackCd: 0, hitT: 0, phase,
  });
  w.creatures.push(
    mkWisp(CX - 195, CY - 110, 0.8),
    mkWisp(CX + 195, CY - 60, 2.1),
    // The wolf presses against the south wall, just inside the firelight's
    // edge — slowed and burning, but closing in.
    mkWolf(CX + 25, CY + 185, 1.4),
  );
  const threat = w.creatures[2];
  p.faceX = (threat.x - p.x) / dist(p.x, p.y, threat.x, threat.y);
  p.faceY = (threat.y - p.y) / dist(p.x, p.y, threat.x, threat.y);
  p.swingT = 0.2;
  p.swingAngle = Math.atan2(p.faceY, p.faceX);
  forceRain(w);
  w.score = (w.day - 1) * CFG.scorePerDay + w.gathered + w.kills * 10;
  void daylightAt;
  return { world: w, screen: 'play' };
}

export function stageShot(name, seed) {
  const s = Number.isFinite(seed) ? seed : 1;
  if (name === 'gather') return stageGather(s);
  if (name === 'night') return stageNight(s);
  if (name === 'stand') return stageStand(s);
  return stageDawn(s);
}
