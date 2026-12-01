// Emberkeep — boot and the one loop. Read input every frame, advance the
// world in fixed 1/60 s steps, paint. Four screens: title, play, paused,
// game over. A ?shot= URL stages one of the deterministic screenshot scenes
// instead of normal play; painting it twice then setting window.__shotReady
// tells the screenshot tool the frame is final.

import { CFG } from './config.js';
import { createWorld, stepWorld, EVT, isNight } from './world.js';
import { createInput, readInput, readScreenEdges } from './input.js';
import { createRenderer, render } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const BEST_KEY = 'emberkeep.best';

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Best score is a nicety; a browser that blocks storage still plays.
  }
}

function freshSeed() {
  return (Math.random() * 0x7fffffff) | 0;
}

function boot() {
  const canvas = document.getElementById('game');
  const statusEl = document.getElementById('status');
  const renderer = createRenderer(canvas);
  const input = createInput(canvas);
  const audio = createAudio();

  let world = createWorld(freshSeed());
  world.best = loadBest();
  let screen = 'title';
  let banner = '';
  let bannerT = 0;
  let shotMode = null;
  let shotCam = null;
  let paints = 0;
  let nightAnnounced = false;

  const params = new URLSearchParams(location.search);
  const shotName = params.get('shot');
  if (shotName) {
    const seed = Number(params.get('seed') || '1') || 1;
    const staged = stageShot(shotName, seed);
    world = staged.world;
    world.best = loadBest();
    screen = staged.screen;
    shotMode = shotName;
    shotCam = staged.camX !== undefined
      ? { x: staged.camX, y: staged.camY }
      : null;
  }

  function announce(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function mouseToField(mx, my) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.width / dpr;
    const cssH = canvas.height / dpr;
    const scale = Math.min(cssW / CFG.fieldW, cssH / CFG.fieldH);
    const ox = (cssW - CFG.fieldW * scale) / 2;
    const oy = (cssH - CFG.fieldH * scale) / 2;
    const camX = Math.max(0, Math.min(CFG.worldW - CFG.fieldW, world.player.x - CFG.fieldW / 2));
    const camY = Math.max(0, Math.min(CFG.worldH - CFG.fieldH, world.player.y - CFG.fieldH / 2));
    return {
      x: camX + (mx - ox) / scale,
      y: camY + (my - oy) / scale,
    };
  }

  function playSounds(events) {
    if (events & EVT.KILL) audio.kill();
    else if (events & EVT.HIT) audio.chop();
    if (events & EVT.GATHER) audio.pickup();
    if (events & EVT.BUILD) audio.craft();
    if (events & EVT.COOK) audio.cook();
    if (events & EVT.EAT) audio.eat();
    if (events & EVT.HURT) audio.hurt();
    if (events & EVT.DAWN) {
      audio.dawn();
      banner = `Day ${world.day}`;
      bannerT = 3;
      announce(`Day ${world.day} begins. Health ${Math.ceil(world.player.hp)}, hunger ${Math.ceil(world.player.hunger)}.`);
    }
    if (events & EVT.OVER) {
      audio.gameOver();
      const finalScore = world.score;
      if (finalScore > world.best) {
        world.best = finalScore;
        saveBest(finalScore);
      }
      announce(`Game over. You survived ${world.day - 1} nights with a score of ${finalScore}. Best score ${world.best}. Press R to play again.`);
    }
  }

  function startGame() {
    audio.ensure();
    world = createWorld(freshSeed());
    world.best = loadBest();
    screen = 'play';
    banner = 'Day 1 — gather while the sun is up';
    bannerT = 3.5;
    nightAnnounced = false;
    announce('Day 1. Gather wood, stone and berries. Build before nightfall.');
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') screen = 'paused';
  });

  let last = performance.now();
  let acc = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;

    // Screenshot staging: a frozen frame, painted twice, then signalled.
    // A staged scene may pin its own camera; otherwise centre on the keeper.
    if (shotMode) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      render(renderer, world, screen, {
        dpr,
        camX: shotCam ? shotCam.x : world.player.x - CFG.fieldW / 2,
        camY: shotCam ? shotCam.y : world.player.y - CFG.fieldH / 2,
        banner: '',
        bannerT: 0,
        muted: audio.muted,
      });
      paints += 1;
      if (paints >= 2) window.__shotReady = true;
      return;
    }

    const edges = readScreenEdges(input);

    if (edges.mute) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }

    if (screen === 'title') {
      if (edges.start || input.clicked) {
        input.clicked = false;
        startGame();
      }
    } else if (screen === 'paused') {
      if (edges.pause || edges.start || input.clicked) {
        input.clicked = false;
        screen = 'play';
      }
    } else if (screen === 'over') {
      if (edges.restart || edges.start || input.clicked) {
        input.clicked = false;
        startGame();
      }
    } else if (screen === 'play') {
      if (edges.pause) {
        screen = 'paused';
      } else {
        acc += dt;
        let guard = 0;
        while (acc >= CFG.step && guard < 8) {
          acc -= CFG.step;
          guard++;
          const worldInput = readInput(input, mouseToField);
          const events = stepWorld(world, worldInput, CFG.step, false);
          playSounds(events);
          if (isNight(world.clock) && !nightAnnounced) {
            nightAnnounced = true;
            audio.night();
            banner = `Night ${world.day} — the Hollow stirs`;
            bannerT = 3;
            announce(`Night ${world.day}. Wisps and wolves are coming. Stay in the light.`);
          }
          if (!isNight(world.clock)) nightAnnounced = false;
          if (events & EVT.OVER) screen = 'over';
        }
        if (guard >= 8) acc = 0;
      }
    }

    if (bannerT > 0) bannerT -= dt;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    render(renderer, world, screen, {
      dpr,
      camX: world.player.x - CFG.fieldW / 2,
      camY: world.player.y - CFG.fieldH / 2,
      banner,
      bannerT,
      muted: audio.muted,
    });
  }

  // A small handle for the playtest script: read the live world and screen.
  window.__emberkeep = {
    get world() { return world; },
    get screen() { return screen; },
    start: startGame,
  };

  announce('Emberkeep. A survival game. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

boot();
