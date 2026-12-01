// Emberkeep — every tuning number and colour lives here, so the rules can be
// retuned without touching the simulation, the renderer or the input code.

export const CFG = {
  // Logical playfield (the renderer scales this to the window).
  fieldW: 1280,
  fieldH: 720,
  worldW: 2400,
  worldH: 1600,
  step: 1 / 60,

  // One full day/night cycle in seconds.
  cycleSeconds: 150,
  dayEnd: 0.6, // clock 0..0.6 is day (90 s)
  duskEnd: 0.7, // clock 0.6..0.7 is dusk (15 s), the rest is night (45 s)

  // The keeper.
  playerSpeed: 260,
  playerSprint: 380,
  playerRadius: 16,
  playerHealth: 100,
  playerHunger: 100,
  axeDamage: 34,
  axeReach: 64,
  axeCooldown: 0.38,
  axeArc: 1.35, // radians of aim cone that counts as "in front"
  hungerDrainDay: 0.55,
  hungerDrainNight: 0.9,
  hungerDrainSprint: 0.8,
  starveDamage: 4, // health per second at 0 hunger
  healthRegen: 2, // per second while hunger > 50 and unhurt for 4 s
  regenDelay: 4,
  berryHunger: 22,
  mealHunger: 60,
  mealHeal: 10,

  // Resource nodes.
  treeCount: 20,
  treeHits: 3,
  woodPerHit: 2,
  rockCount: 12,
  rockHits: 3,
  stonePerHit: 2,
  bushCount: 14,
  berriesPerBush: 2,
  bushRegrowSeconds: 45,

  // Crafting. Costs are paid at the cursor when keys 1/2/3 are pressed.
  costCampfire: { wood: 5, stone: 3 },
  costWall: { wood: 4 },
  costTorch: { wood: 2 },
  buildMinGap: 46, // buildings must stay this far apart
  buildClearRadius: 40, // no building within this of a tree/rock

  // Buildings.
  hearthRadius: 190, // light radius of a lit campfire
  torchRadius: 120, // light radius of a torch
  lanternRadius: 150, // light radius carried by the keeper
  wallHealth: 60,
  wallThorns: 8, // damage a creature takes for hitting a wall
  wallHitDamage: 12, // damage a creature deals to a wall per hit
  fireWolfSlow: 0.65, // wolf speed factor inside campfire light
  fireWolfBurn: 6, // damage per second a wolf takes inside campfire light

  // Creatures. Night n spawns (3 + n) wisps and (n - 1) wolves (wolves from night 2).
  wispSpeed: 170,
  wispHealth: 20,
  wispDamage: 8,
  wispScore: 10,
  wolfSpeed: 120,
  wolfHealth: 70,
  wolfDamage: 18,
  wolfScore: 25,
  creatureAttackCooldown: 0.9,
  creatureTouchRadius: 28,
  spawnInterval: 4, // seconds between spawns in a night wave
  spawnMinDistance: 500, // spawns stay this far from the player

  // Score.
  scorePerDay: 100,
  scorePerKillWisp: 10,
  scorePerKillWolf: 25,

  // Weather and mood (cosmetic only — rain never changes the rules).
  rainChancePerSecond: 0.03,
  rainMinSeconds: 8,
  rainMaxSeconds: 14,
  fireflyCount: 42,
};

// One cohesive palette: mossy greens by day, amber firelight, deep hollow blue
// by night. The HUD draws from these same colours so it reads as one world.
export const PALETTE = {
  grass: '#4a7c3f',
  grassDark: '#3c6a35',
  grassLight: '#568a49',
  dirt: '#8a6b4a',
  dirtDark: '#75593d',
  pond: '#2f5a75',
  pondEdge: '#4f7288',
  trunk: '#6b4a2f',
  trunkDark: '#54371f',
  canopy: '#2f6b2f',
  canopyLight: '#3f8a37',
  canopyDark: '#26582a',
  rock: '#8d8d94',
  rockDark: '#6f6f76',
  bush: '#2e7d32',
  bushDark: '#256b2a',
  berry: '#e04848',
  stump: '#7a5a38',
  wall: '#8a5a2e',
  wallDark: '#6e4522',
  wallSpike: '#d9c9a3',
  torchPole: '#5a3d22',
  flameCore: '#ffd76a',
  flameMid: '#ff9a2e',
  flameEdge: '#e85d1f',
  ember: '#ff7a3c',
  playerCloak: '#d98a3d',
  playerCloakDark: '#a86528',
  playerHood: '#7a4a22',
  playerSkin: '#f2c89b',
  lanternGlow: '#ffd27a',
  wisp: '#b678f0',
  wispCore: '#e3c8ff',
  wolf: '#6a6a78',
  wolfDark: '#454552',
  wolfEye: '#ff5a4a',
  nightSky: '#070a22',
  nightTint: 'rgba(7, 10, 34, 0.85)',
  duskTint: 'rgba(64, 32, 8, 0.28)',
  hudPanel: 'rgba(18, 24, 16, 0.78)',
  hudBorder: 'rgba(242, 232, 201, 0.35)',
  hudText: '#f2e8c9',
  hudMuted: '#c9bd93',
  health: '#5ec95e',
  healthLow: '#e04848',
  hunger: '#ffb347',
  accent: '#ffb347',
};
