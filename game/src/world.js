// Emberkeep — rules and state only. No drawing, no browser APIs, no Math.random:
// every random choice comes from the world's seeded RNG, so a world built from
// one seed always plays out the same way when fed the same inputs.
//
// One fixed step is stepWorld(world, input, dt, harmless). It returns event
// bit flags so the loop can play sounds and announce them without the world
// knowing about audio or the DOM.

import { CFG } from './config.js';
import { mulberry32, range, intIn } from './random.js';

export const EVT = {
  GATHER: 1, // wood / stone / berries collected
  HIT: 2, // an axe swing landed on something
  KILL: 4, // a creature died
  COOK: 8, // a meal was cooked
  BUILD: 16, // something was built
  EAT: 32, // something was eaten
  OVER: 64, // the keeper died
  DAWN: 128, // a new day began
  HURT: 256, // the keeper took damage
};

const TAU = Math.PI * 2;

// Daylight factor for a clock value 0..1: 1 in full day, dipping to near 0
// through dusk, darkest in the deep night, then a quick dawn ramp.
export function daylightAt(clock) {
  if (clock < CFG.dayEnd) return 1;
  if (clock < CFG.duskEnd) {
    const f = (clock - CFG.dayEnd) / (CFG.duskEnd - CFG.dayEnd);
    return 1 - f * 0.88;
  }
  if (clock < 0.97) {
    const f = (clock - CFG.duskEnd) / (0.97 - CFG.duskEnd);
    return 0.12 - f * 0.07;
  }
  const f = (clock - 0.97) / 0.03;
  return 0.05 + f * 0.95;
}

export function isNight(clock) {
  return clock >= CFG.duskEnd;
}

export function scoreOf(w) {
  return (w.day - 1) * CFG.scorePerDay + w.gathered + w.kills * 10;
}

// All light pools in the world right now, each {x, y, radius}. The renderer
// cuts these holes in the night darkness; the rules use them to repel wisps.
export function lightSources(w) {
  const out = [{ x: w.player.x, y: w.player.y, radius: CFG.lanternRadius }];
  for (const b of w.buildings) {
    if (b.kind === 'fire') out.push({ x: b.x, y: b.y, radius: CFG.hearthRadius });
    else if (b.kind === 'torch') out.push({ x: b.x, y: b.y, radius: CFG.torchRadius });
  }
  return out;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function inPond(w, x, y) {
  for (const p of w.ponds) {
    const dx = (x - p.x) / p.rx;
    const dy = (y - p.y) / p.ry;
    if (dx * dx + dy * dy < 1) return true;
  }
  return false;
}

function placeNodes(w, rng, count, minCenter, minGap, radius) {
  const nodes = [];
  let guard = 0;
  while (nodes.length < count && guard < 4000) {
    guard++;
    const x = range(rng, 90, CFG.worldW - 90);
    const y = range(rng, 90, CFG.worldH - 90);
    if (dist(x, y, CFG.worldW / 2, CFG.worldH / 2) < minCenter) continue;
    if (inPond(w, x, y)) continue;
    let ok = true;
    for (const n of nodes) {
      if (dist(x, y, n.x, n.y) < minGap) { ok = false; break; }
    }
    if (!ok) continue;
    for (const other of w.trees.concat(w.rocks, w.bushes)) {
      if (dist(x, y, other.x, other.y) < minGap) { ok = false; break; }
    }
    if (!ok) continue;
    nodes.push({ x, y, radius });
  }
  return nodes;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const cx = CFG.worldW / 2;
  const cy = CFG.worldH / 2;
  const w = {
    seed,
    rng,
    clock: 0, // 0..1 through the day/night cycle
    day: 1,
    time: 0, // total seconds played
    player: {
      x: cx + 80, y: cy + 40,
      hp: CFG.playerHealth, hunger: CFG.playerHunger,
      wood: 0, stone: 0, berry: 0, meal: 0, ember: 0,
      faceX: 1, faceY: 0,
      swingCd: 0, swingT: 0, swingAngle: 0,
      hurtT: 99, dead: false, moving: false, sprinting: false,
    },
    trees: [],
    rocks: [],
    bushes: [],
    creatures: [],
    buildings: [{ kind: 'fire', x: cx, y: cy, hp: Infinity, lit: true, flicker: 0 }],
    particles: [],
    floats: [],
    ponds: [],
    fireflies: [],
    rain: { active: false, left: 0, drops: [] },
    spawn: { wisps: 0, wolves: 0, timer: 0 },
    nightStarted: false,
    gathered: 0,
    kills: 0,
    score: 0,
    best: 0,
    over: false,
  };

  // Two still ponds, kept away from the centre clearing.
  for (let i = 0; i < 2; i++) {
    let px = 0;
    let py = 0;
    let guard = 0;
    do {
      px = range(rng, 260, CFG.worldW - 260);
      py = range(rng, 260, CFG.worldH - 260);
      guard++;
    } while (dist(px, py, cx, cy) < 520 && guard < 200);
    w.ponds.push({ x: px, y: py, rx: range(rng, 80, 125), ry: range(rng, 55, 85) });
  }

  w.trees = placeNodes(w, rng, CFG.treeCount, 240, 110, 20).map((n) => ({
    ...n, hits: CFG.treeHits, alive: true, sway: rng() * TAU,
  }));
  w.rocks = placeNodes(w, rng, CFG.rockCount, 240, 110, 18).map((n) => ({
    ...n, hits: CFG.rockHits, alive: true, rot: rng() * TAU,
  }));
  w.bushes = placeNodes(w, rng, CFG.bushCount, 200, 90, 16).map((n) => ({
    ...n, ready: true, regrowT: 0,
  }));

  for (let i = 0; i < CFG.fireflyCount; i++) {
    w.fireflies.push({
      x: range(rng, 60, CFG.worldW - 60),
      y: range(rng, 60, CFG.worldH - 60),
      phase: rng() * TAU,
      speed: range(rng, 0.15, 0.5),
    });
  }
  return w;
}

function spawnParticles(w, x, y, kind, count, color) {
  for (let i = 0; i < count; i++) {
    if (w.particles.length > 240) return;
    const a = w.rng() * TAU;
    const sp = range(w.rng, 30, 130);
    w.particles.push({
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
      life: range(w.rng, 0.35, 0.8), maxLife: 0.8,
      size: range(w.rng, 2, 5), color, kind,
    });
  }
}

function addFloat(w, x, y, text, color) {
  if (w.floats.length > 24) w.floats.shift();
  // A small sideways jitter keeps two quick hits from printing on top of
  // each other.
  w.floats.push({ x: x + (w.rng() - 0.5) * 28, y, text, life: 1.1, color });
}

// A build spot is free when it is inside the world, clear of ponds, clear of
// resource nodes, and not too close to another building.
export function canBuildAt(w, x, y) {
  if (x < 50 || y < 50 || x > CFG.worldW - 50 || y > CFG.worldH - 50) return false;
  if (inPond(w, x, y)) return false;
  for (const b of w.buildings) {
    if (dist(x, y, b.x, b.y) < CFG.buildMinGap) return false;
  }
  for (const n of w.trees.concat(w.rocks)) {
    if (n.alive && dist(x, y, n.x, n.y) < CFG.buildClearRadius) return false;
  }
  return true;
}

function tryBuild(w, kind, x, y) {
  const p = w.player;
  const cost = kind === 'fire' ? CFG.costCampfire : kind === 'wall' ? CFG.costWall : CFG.costTorch;
  if ((cost.wood || 0) > p.wood || (cost.stone || 0) > p.stone) return 0;
  if (!canBuildAt(w, x, y)) return 0;
  p.wood -= cost.wood || 0;
  p.stone -= cost.stone || 0;
  if (kind === 'fire') w.buildings.push({ kind, x, y, hp: Infinity, lit: true, flicker: 0 });
  else if (kind === 'wall') w.buildings.push({ kind, x, y, hp: CFG.wallHealth, lit: false, flicker: 0 });
  else w.buildings.push({ kind, x, y, hp: Infinity, lit: true, flicker: 0 });
  spawnParticles(w, x, y, 'build', 10, '#d9c9a3');
  return EVT.BUILD;
}

function nearLitFire(w, x, y, radius) {
  for (const b of w.buildings) {
    if (b.kind === 'fire' && b.lit && dist(x, y, b.x, b.y) < radius) return b;
  }
  return null;
}

function tryEat(w) {
  const p = w.player;
  const fire = nearLitFire(w, p.x, p.y, 110);
  // Cook by the fire — unless the keeper is starving, in which case eating
  // comes first: a hungry keeper should never have to walk away from the
  // fire just to eat a berry.
  if (fire && p.berry >= 2 && p.hunger > 25) {
    p.berry -= 2;
    p.meal += 1;
    addFloat(w, p.x, p.y - 26, '+1 cooked meal', '#ffb347');
    return EVT.COOK;
  }
  if (p.berry >= 1) {
    p.berry -= 1;
    p.hunger = Math.min(CFG.playerHunger, p.hunger + CFG.berryHunger);
    addFloat(w, p.x, p.y - 26, '+hunger', '#ffb347');
    return EVT.EAT;
  }
  if (p.meal >= 1) {
    p.meal -= 1;
    p.hunger = Math.min(CFG.playerHunger, p.hunger + CFG.mealHunger);
    p.hp = Math.min(CFG.playerHealth, p.hp + CFG.mealHeal);
    addFloat(w, p.x, p.y - 26, '+meal', '#ffb347');
    return EVT.EAT;
  }
  return 0;
}

function spawnCreature(w, kind) {
  // Appear at a map edge, at least spawnMinDistance from the keeper.
  for (let tries = 0; tries < 14; tries++) {
    const edge = intIn(w.rng, 0, 3);
    let x = 0;
    let y = 0;
    if (edge === 0) { x = range(w.rng, 40, CFG.worldW - 40); y = 40; }
    else if (edge === 1) { x = range(w.rng, 40, CFG.worldW - 40); y = CFG.worldH - 40; }
    else if (edge === 2) { x = 40; y = range(w.rng, 40, CFG.worldH - 40); }
    else { x = CFG.worldW - 40; y = range(w.rng, 40, CFG.worldH - 40); }
    if (dist(x, y, w.player.x, w.player.y) < CFG.spawnMinDistance) continue;
    const base = kind === 'wisp'
      ? { kind, hp: CFG.wispHealth, speed: CFG.wispSpeed, damage: CFG.wispDamage, radius: 13 }
      : { kind, hp: CFG.wolfHealth, speed: CFG.wolfSpeed, damage: CFG.wolfDamage, radius: 18 };
    w.creatures.push({ ...base, x, y, attackCd: 0, hitT: 0, phase: w.rng() * TAU });
    return;
  }
}

function swingAxe(w) {
  const p = w.player;
  p.swingCd = CFG.axeCooldown;
  p.swingT = 0.22;
  p.swingAngle = Math.atan2(p.faceY, p.faceX);
  let events = 0;

  // The nearest interactable inside the axe arc, trees first, then rocks,
  // bushes, creatures — in that priority, as the rules promise.
  const inArc = (tx, ty, extra) => {
    const d = dist(p.x, p.y, tx, ty);
    if (d > CFG.axeReach + extra) return -1;
    const a = Math.atan2(ty - p.y, tx - p.x);
    let diff = Math.abs(a - p.swingAngle);
    if (diff > Math.PI) diff = TAU - diff;
    if (diff > CFG.axeArc) return -1;
    return d;
  };

  let target = null;
  let targetKind = '';
  let bestD = Infinity;
  const consider = (list, kind, aliveKey) => {
    for (const n of list) {
      if (aliveKey && !n[aliveKey]) continue;
      const d = inArc(n.x, n.y, n.radius || 0);
      if (d >= 0 && d < bestD) { bestD = d; target = n; targetKind = kind; }
    }
  };
  consider(w.trees, 'tree', 'alive');
  if (!target) consider(w.rocks, 'rock', 'alive');
  if (!target) {
    for (const b of w.bushes) {
      if (!b.ready) continue;
      const d = inArc(b.x, b.y, b.radius || 0);
      if (d >= 0 && d < bestD) { bestD = d; target = b; targetKind = 'bush'; }
    }
  }
  if (!target) {
    for (const c of w.creatures) {
      const d = inArc(c.x, c.y, c.radius || 0);
      if (d >= 0 && d < bestD) { bestD = d; target = c; targetKind = 'creature'; }
    }
  }
  if (!target) return 0;

  events |= EVT.HIT;
  if (targetKind === 'tree') {
    target.hits -= 1;
    p.wood += CFG.woodPerHit;
    w.gathered += CFG.woodPerHit;
    spawnParticles(w, target.x, target.y, 'wood', 8, '#c98a4a');
    addFloat(w, target.x, target.y - 24, `+${CFG.woodPerHit} wood`, '#e8c98a');
    if (target.hits <= 0) {
      target.alive = false;
      spawnParticles(w, target.x, target.y, 'wood', 14, '#8a5a2e');
    }
  } else if (targetKind === 'rock') {
    target.hits -= 1;
    p.stone += CFG.stonePerHit;
    w.gathered += CFG.stonePerHit;
    spawnParticles(w, target.x, target.y, 'stone', 8, '#b9b9c0');
    addFloat(w, target.x, target.y - 24, `+${CFG.stonePerHit} stone`, '#d5d5da');
    if (target.hits <= 0) {
      target.alive = false;
      spawnParticles(w, target.x, target.y, 'stone', 14, '#8d8d94');
    }
  } else if (targetKind === 'bush') {
    target.ready = false;
    target.regrowT = CFG.bushRegrowSeconds;
    p.berry += CFG.berriesPerBush;
    w.gathered += CFG.berriesPerBush;
    spawnParticles(w, target.x, target.y, 'berry', 8, '#e04848');
    addFloat(w, target.x, target.y - 24, `+${CFG.berriesPerBush} berries`, '#ff9a9a');
  } else {
    target.hp -= CFG.axeDamage;
    target.hitT = 0.18;
    spawnParticles(w, target.x, target.y, 'hit', 10, '#ffe08a');
    if (target.hp <= 0) {
      const isWolf = target.kind === 'wolf';
      w.creatures.splice(w.creatures.indexOf(target), 1);
      w.kills += 1;
      p.ember += 1;
      w.gathered += 0;
      addFloat(w, target.x, target.y - 24, isWolf ? '+25 slain' : '+10 slain', '#ffd27a');
      spawnParticles(w, target.x, target.y, 'kill', 18, isWolf ? '#8a8a99' : '#b678f0');
      events |= EVT.KILL;
    }
  }
  return events | EVT.GATHER;
}

function stepCreatures(w, dt, harmless) {
  const p = w.player;
  for (let i = w.creatures.length - 1; i >= 0; i--) {
    const c = w.creatures[i];
    if (c.hitT > 0) c.hitT -= dt;
    if (c.attackCd > 0) c.attackCd -= dt;

    // Chase the keeper.
    let dx = p.x - c.x;
    let dy = p.y - c.y;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    let speed = c.speed;

    // Wolves slow down and burn inside campfire light.
    if (c.kind === 'wolf') {
      for (const b of w.buildings) {
        if (b.kind === 'fire' && dist(c.x, c.y, b.x, b.y) < CFG.hearthRadius) {
          speed *= CFG.fireWolfSlow;
          c.hp -= CFG.fireWolfBurn * dt;
          if (c.hp <= 0) {
            w.creatures.splice(i, 1);
            w.kills += 1;
            p.ember += 1;
            spawnParticles(w, c.x, c.y, 'kill', 14, '#8a8a99');
            continue;
          }
          break;
        }
      }
    }

    let nx = c.x + dx * speed * dt;
    let ny = c.y + dy * speed * dt;

    // Wisps will not enter campfire or torch light: any step that would put
    // one inside a lit pool slides it back out to the pool's edge, so the
    // hearth stays a real safe zone. The keeper's own lantern lights the
    // ground but does not repel them — out in the dark, wisps can close in
    // and touch, which is why night is for staying by the fire.
    if (c.kind === 'wisp') {
      for (const b of w.buildings) {
        if ((b.kind !== 'fire' && b.kind !== 'torch') || !b.lit) continue;
        const radius = b.kind === 'fire' ? CFG.hearthRadius : CFG.torchRadius;
        const after = dist(nx, ny, b.x, b.y);
        if (after < radius) {
          const a = Math.atan2(ny - b.y, nx - b.x);
          // Spread wisps along the light's edge so a pack doesn't stack
          // onto one point and read as a single creature.
          const spread = ((c.phase % 1) - 0.5) * 56;
          nx = b.x + Math.cos(a) * radius - Math.sin(a) * spread;
          ny = b.y + Math.sin(a) * radius + Math.cos(a) * spread;
        }
      }
    }

    // Spike walls block creatures: push out and chew on the wall.
    let blocked = false;
    for (const b of w.buildings) {
      if (b.kind !== 'wall') continue;
      const bd = dist(nx, ny, b.x, b.y);
      if (bd < 34) {
        blocked = true;
        const a = Math.atan2(ny - b.y, nx - b.x);
        nx = b.x + Math.cos(a) * 34;
        ny = b.y + Math.sin(a) * 34;
        if (c.attackCd <= 0 && !harmless) {
          c.attackCd = CFG.creatureAttackCooldown;
          b.hp -= CFG.wallHitDamage;
          c.hp -= CFG.wallThorns;
          spawnParticles(w, b.x, b.y, 'hit', 6, '#d9c9a3');
          if (b.hp <= 0) {
            w.buildings.splice(w.buildings.indexOf(b), 1);
            spawnParticles(w, b.x, b.y, 'wood', 16, '#8a5a2e');
          }
          if (c.hp <= 0) {
            w.creatures.splice(i, 1);
            w.kills += 1;
            p.ember += 1;
            continue;
          }
        }
      }
    }
    void blocked;

    c.x = Math.max(24, Math.min(CFG.worldW - 24, nx));
    c.y = Math.max(24, Math.min(CFG.worldH - 24, ny));

    // Touch attack on the keeper.
    if (!harmless && dist(c.x, c.y, p.x, p.y) < CFG.creatureTouchRadius && c.attackCd <= 0) {
      c.attackCd = CFG.creatureAttackCooldown;
      p.hp -= c.damage;
      p.hurtT = 0;
      spawnParticles(w, p.x, p.y, 'hit', 10, '#ff6a5a');
    }
  }
}

export function stepWorld(w, input, dt, harmless = false) {
  if (w.over) return 0;
  let events = 0;
  const p = w.player;
  w.time += dt;

  // Day/night clock.
  const prevClock = w.clock;
  w.clock += dt / CFG.cycleSeconds;
  if (w.clock >= 1) {
    w.clock -= 1;
    w.day += 1;
    w.nightStarted = false;
    events |= EVT.DAWN;
  }
  const night = isNight(w.clock);
  if (night && !w.nightStarted) {
    w.nightStarted = true;
    w.spawn.wisps = 3 + w.day;
    w.spawn.wolves = w.day >= 2 ? w.day - 1 : 0;
    w.spawn.timer = 1.5;
  }
  if (!night) w.nightStarted = false;

  // Night spawns, one creature every few seconds until the quota is met.
  if (night && !harmless) {
    w.spawn.timer -= dt;
    if (w.spawn.timer <= 0 && (w.spawn.wisps > 0 || w.spawn.wolves > 0)) {
      if (w.spawn.wisps > 0) { spawnCreature(w, 'wisp'); w.spawn.wisps -= 1; }
      else { spawnCreature(w, 'wolf'); w.spawn.wolves -= 1; }
      w.spawn.timer = CFG.spawnInterval;
    }
  }

  // Face the cursor.
  const fx = (input.aimX ?? p.x + 1) - p.x;
  const fy = (input.aimY ?? p.y) - p.y;
  const fl = Math.hypot(fx, fy);
  if (fl > 1) { p.faceX = fx / fl; p.faceY = fy / fl; }

  // Move, with sprint as a hunger trade-off.
  let mx = input.moveX || 0;
  let my = input.moveY || 0;
  const ml = Math.hypot(mx, my);
  p.moving = ml > 0.01;
  p.sprinting = p.moving && !!input.sprint;
  if (ml > 1) { mx /= ml; my /= ml; }
  const speed = p.sprinting ? CFG.playerSprint : CFG.playerSpeed;
  let nx = p.x + mx * speed * dt;
  let ny = p.y + my * speed * dt;
  nx = Math.max(24, Math.min(CFG.worldW - 24, nx));
  ny = Math.max(24, Math.min(CFG.worldH - 24, ny));
  // Solid circles: trees and rocks push the keeper out.
  for (const n of w.trees.concat(w.rocks)) {
    if (!n.alive) continue;
    const d = dist(nx, ny, n.x, n.y);
    const min = n.radius + CFG.playerRadius - 2;
    if (d < min && d > 0.01) {
      nx = n.x + ((nx - n.x) / d) * min;
      ny = n.y + ((ny - n.y) / d) * min;
    }
  }
  p.x = nx;
  p.y = ny;

  if (p.swingCd > 0) p.swingCd -= dt;
  if (p.swingT > 0) p.swingT -= dt;
  if (input.swing && p.swingCd <= 0) events |= swingAxe(w);
  if (input.build) events |= tryBuild(w, input.build, input.aimX, input.aimY);
  if (input.eat) events |= tryEat(w);

  // Hunger and health.
  if (!harmless) {
    const drain = (night ? CFG.hungerDrainNight : CFG.hungerDrainDay)
      + (p.sprinting ? CFG.hungerDrainSprint : 0);
    p.hunger = Math.max(0, p.hunger - drain * dt);
    p.hurtT += dt;
    if (p.hunger <= 0) {
      p.hp -= CFG.starveDamage * dt;
    } else if (p.hunger > 50 && p.hurtT > CFG.regenDelay) {
      p.hp = Math.min(CFG.playerHealth, p.hp + CFG.healthRegen * dt);
    }
  }

  stepCreatures(w, dt, harmless);

  // Bushes regrow.
  for (const b of w.bushes) {
    if (!b.ready) {
      b.regrowT -= dt;
      if (b.regrowT <= 0) b.ready = true;
    }
  }

  // Weather: occasional cosmetic rain.
  if (w.rain.active) {
    w.rain.left -= dt;
    for (const d of w.rain.drops) {
      d.y += d.speed * dt;
      d.x += 18 * dt;
      if (d.y > CFG.worldH) { d.y = -20; d.x = w.rng() * CFG.worldW; }
    }
    if (w.rain.left <= 0) { w.rain.active = false; w.rain.drops = []; }
  } else if (w.rng() < CFG.rainChancePerSecond * dt) {
    w.rain.active = true;
    w.rain.left = range(w.rng, CFG.rainMinSeconds, CFG.rainMaxSeconds);
    for (let i = 0; i < 70; i++) {
      w.rain.drops.push({
        x: w.rng() * CFG.worldW, y: w.rng() * CFG.worldH,
        speed: range(w.rng, 700, 1100), len: range(w.rng, 10, 18),
      });
    }
  }

  // Fireflies drift.
  for (const f of w.fireflies) {
    f.x += Math.sin(w.time * f.speed + f.phase) * 9 * dt;
    f.y += Math.cos(w.time * f.speed * 0.8 + f.phase) * 7 * dt;
  }

  // Particles and floating text age out.
  for (let i = w.particles.length - 1; i >= 0; i--) {
    const pt = w.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 160 * dt;
    if (pt.life <= 0) w.particles.splice(i, 1);
  }
  for (let i = w.floats.length - 1; i >= 0; i--) {
    const f = w.floats[i];
    f.life -= dt;
    f.y -= 26 * dt;
    if (f.life <= 0) w.floats.splice(i, 1);
  }

  // Campfire flicker.
  for (const b of w.buildings) {
    if (b.kind === 'fire' || b.kind === 'torch') b.flicker = w.rng();
  }

  w.score = scoreOf(w);
  void prevClock;

  if (p.hp <= 0 && !w.over) {
    p.hp = 0;
    p.dead = true;
    w.over = true;
    events |= EVT.OVER;
    spawnParticles(w, p.x, p.y, 'kill', 24, '#b678f0');
  }
  return events;
}
