// CHAINMARK — entry point: state machine, input, autopilot.
//
// Screens: title → battle ⇄ reward → atlas/codex overlays → end.
// ?seed=N fixes the campaign. ?shot=1..4 stages the four dossier
// screenshots from a real autopilot playthrough of the same rules.

import {
  newCampaign, startBattle, livingUnits, livingFoes, unitAt, reachTiles,
  playerMove, playerAttack, playerHeal, playerGuard, endPlayerTurn,
  rewardChoices, applyReward, rng, chainState, markTarget, forecast,
} from './engine.js';
import {
  W, H, drawBattle, drawAtlas, drawCodex, drawReward, drawEnd, drawTitle,
  tileXY, TILE, BX, BY,
} from './render.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 42);
const shot = Number(params.get('shot') || 0);

const canvas = document.createElement('canvas');
canvas.width = W;
canvas.height = H;
canvas.id = 'game';
document.getElementById('app').appendChild(canvas);
const ctx = canvas.getContext('2d');

let camp = newCampaign(seed);
let battle = null;
let screen = 'title';
let choices = null;
const ui = { selected: null, events: [], endTurnBtn: null, guardBtn: null, codexBtn: null, rewardCards: [] };
let playRng = rng(seed * 31 + 7);

// --- tiny synth -------------------------------------------------------------
let audioCtx = null;
function blip(freq, dur = 0.08, type = 'triangle', gain = 0.05) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch { /* audio is decoration */ }
}

// --- flow -------------------------------------------------------------------
function beginBattle() {
  battle = startBattle(camp);
  ui.selected = null;
  ui.events = [];
  screen = 'battle';
}

function afterBattle() {
  if (!battle.won) {
    camp.over = true; camp.won = false;
    screen = 'end';
    return;
  }
  if (camp.battleIndex >= 11) {
    camp.over = true; camp.won = true;
    screen = 'end';
    return;
  }
  choices = rewardChoices(camp, playRng);
  screen = 'reward';
}

function takeReward(choice) {
  applyReward(camp, choice, playRng);
  camp.battleIndex++;
  beginBattle();
}

function doEndTurn() {
  if (!battle || battle.over) return;
  ui.events = endPlayerTurn(battle, playRng).map((e) => ({ ...e, age: 0 }));
  ui.selected = null;
  blip(220, 0.12, 'sawtooth', 0.04);
  if (battle.over) setTimeout(afterBattle, 900);
}

function draw() {
  if (screen === 'title') drawTitle(ctx, camp);
  else if (screen === 'battle') drawBattle(ctx, camp, battle, ui);
  else if (screen === 'atlas') drawAtlas(ctx, camp);
  else if (screen === 'codex') drawCodex(ctx, camp);
  else if (screen === 'reward') drawReward(ctx, camp, choices, ui);
  else if (screen === 'end') drawEnd(ctx, camp);
}

let last = performance.now();
function frame(now) {
  const dt = (now - last) / 1000;
  last = now;
  for (const e of ui.events) e.age = (e.age || 0) + dt * 1.4;
  ui.events = ui.events.filter((e) => (e.age || 0) < 1.1);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// --- input ------------------------------------------------------------------
function inRect(x, y, r) {
  return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

canvas.addEventListener('click', (ev) => {
  const rect = canvas.getBoundingClientRect();
  const x = (ev.clientX - rect.left) * (W / rect.width);
  const y = (ev.clientY - rect.top) * (H / rect.height);
  blip(660, 0.05);
  if (screen === 'title') { beginBattle(); return; }
  if (screen === 'end') {
    camp = newCampaign(seed + Math.floor(Math.random() * 100000));
    playRng = rng(camp.seed * 31 + 7);
    screen = 'title';
    return;
  }
  if (screen === 'atlas' || screen === 'codex') {
    screen = battle && !camp.over ? 'battle' : camp.over ? 'end' : 'title';
    return;
  }
  if (screen === 'reward') {
    const card = (ui.rewardCards || []).find((c) => inRect(x, y, c));
    if (card && camp.gold >= card.choice.price) takeReward(card.choice);
    return;
  }
  if (screen !== 'battle') return;
  if (battle.over) { afterBattle(); return; }
  if (inRect(x, y, ui.endTurnBtn)) { doEndTurn(); return; }
  if (inRect(x, y, ui.codexBtn)) { screen = 'codex'; return; }
  if (inRect(x, y, ui.guardBtn)) {
    if (ui.selected && ui.selected.side === 'player' && playerGuard(battle, ui.selected)) {
      blip(440, 0.09);
      ui.selected = null;
    }
    return;
  }
  const tx = Math.floor((x - BX) / TILE);
  const ty = Math.floor((y - BY) / TILE);
  if (tx < 0 || ty < 0 || tx >= 10 || ty >= 7) return;
  const clicked = unitAt(battle, tx, ty);
  const sel = ui.selected;
  if (sel && sel.side === 'player' && !sel.acted) {
    if (clicked && clicked.side === 'enemy') {
      const events = playerAttack(battle, sel, clicked, playRng);
      if (events) {
        ui.events = events.map((e) => ({ ...e, age: 0 }));
        blip(clicked.alive ? 180 : 90, 0.14, 'square', 0.05);
        if (battle.over) setTimeout(afterBattle, 900);
        return;
      }
    }
    if (clicked && clicked.side === 'player' && sel.cls.id === 'mender' && clicked.id !== sel.id) {
      const events = playerHeal(battle, sel, clicked);
      if (events) { ui.events = events.map((e) => ({ ...e, age: 0 })); blip(880, 0.12); return; }
    }
    if (!clicked && !sel.moved) {
      if (playerMove(battle, sel, tx, ty)) { blip(520, 0.06); return; }
    }
  }
  ui.selected = clicked;
});

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'c') screen = screen === 'codex' ? (battle ? 'battle' : 'title') : 'codex';
  else if (k === 'm') screen = screen === 'atlas' ? (battle ? 'battle' : 'title') : 'atlas';
  else if (k === 'e' && screen === 'battle') doEndTurn();
  else if (k === 'g' && screen === 'battle' && ui.selected && ui.selected.side === 'player') {
    if (playerGuard(battle, ui.selected)) ui.selected = null;
  } else if (k === 'enter' && screen === 'title') beginBattle();
});

// --- autopilot (real rules, greedy chain-breaking) --------------------------
function autopilotTurn() {
  const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  for (const unit of livingUnits(battle)) {
    if (battle.over) break;
    if (unit.acted) continue;
    // Mender heals the most wounded ally in reach.
    if (unit.cls.id === 'mender') {
      const wounded = livingUnits(battle)
        .filter((u) => u.hp < u.maxHp * 0.65 && dist(unit, u) <= 3)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (wounded && playerHeal(battle, unit, wounded)) continue;
    }
    // Marked and exposed? Step out of every marker's reach first — that
    // breaks the chain outright and still leaves the strike.
    const markers = livingFoes(battle).filter(
      (f) => f.mark && f.mark.targetId === unit.id && chainState(battle, f).lands);
    if (markers.length && !unit.moved) {
      const safe = reachTiles(battle, unit).filter(([tx, ty]) =>
        markers.every((f) => Math.abs(f.x - tx) + Math.abs(f.y - ty) > f.move + f.range));
      if (safe.length) {
        safe.sort((a, b) => (battle.terrain[b[1]][b[0]] === 1) - (battle.terrain[a[1]][a[0]] === 1));
        playerMove(battle, unit, safe[0][0], safe[0][1]);
      }
    }
    // Best target: a marker whose chain lands on an ally, then lowest HP.
    const targets = livingFoes(battle).sort((a, b) => {
      const score = (f) => (chainState(battle, f).lands ? 100 : 0) + (40 - f.hp);
      return score(b) - score(a);
    });
    let acted = false;
    for (const foe of targets) {
      if (dist(unit, foe) <= unit.range) {
        if (playerAttack(battle, unit, foe, playRng)) { acted = true; break; }
      }
    }
    if (acted || battle.over) continue;
    // Move toward the most dangerous marker, then strike if possible.
    const goal = targets[0];
    if (goal && !unit.moved) {
      const tiles = reachTiles(battle, unit);
      tiles.sort((a, b) => {
        const da = Math.abs(a[0] - goal.x) + Math.abs(a[1] - goal.y);
        const db = Math.abs(b[0] - goal.x) + Math.abs(b[1] - goal.y);
        const coverA = battle.terrain[a[1]][a[0]] === 1 ? -1 : 0;
        const coverB = battle.terrain[b[1]][b[0]] === 1 ? -1 : 0;
        return (da + coverA) - (db + coverB);
      });
      if (tiles.length) playerMove(battle, unit, tiles[0][0], tiles[0][1]);
      for (const foe of targets) {
        if (dist(unit, foe) <= unit.range && playerAttack(battle, unit, foe, playRng)) {
          acted = true; break;
        }
      }
    }
    if (!acted && !unit.acted) {
      // Marked and exposed? Guard. Otherwise hold.
      const marked = livingFoes(battle).some(
        (f) => f.mark && f.mark.targetId === unit.id && chainState(battle, f).lands);
      if (marked) playerGuard(battle, unit);
      else unit.acted = true;
    }
  }
  if (!battle.over) {
    ui.events = endPlayerTurn(battle, playRng).map((e) => ({ ...e, age: 0 }));
  }
}

function autopilotBattle(maxTurns = 40) {
  let turns = 0;
  while (!battle.over && turns++ < maxTurns) autopilotTurn();
  return battle.won;
}

function autopilotCampaign(stopAtBattle = 99) {
  beginBattle();
  while (!camp.over && camp.battleIndex < stopAtBattle) {
    const won = autopilotBattle();
    if (!won) { afterBattle(); break; }
    if (camp.battleIndex >= 11) { afterBattle(); break; }
    if (camp.battleIndex + 1 >= stopAtBattle) {
      // Claim a reward, advance, and stop at the start of the target battle.
      const cs = rewardChoices(camp, playRng);
      const affordable = cs.filter((c) => camp.gold >= c.price);
      if (affordable.length) applyReward(camp, affordable[0], playRng);
      camp.battleIndex++;
      beginBattle();
      break;
    }
    const cs = rewardChoices(camp, playRng);
    const affordable = cs.filter((c) => camp.gold >= c.price);
    const wantCharm = camp.squad.filter((u) => u.alive).length >= 8 || camp.battleIndex % 3 === 2;
    affordable.sort((a, b) => {
      const rank = (c) => (wantCharm ? (c.kind === 'charm' ? 0 : 1) : (c.kind === 'recruit' ? 0 : 1));
      return rank(a) - rank(b);
    });
    if (affordable.length) applyReward(camp, affordable[0], playRng);
    camp.battleIndex++;
    beginBattle();
  }
  return camp;
}

// --- screenshot staging -------------------------------------------------------
if (shot === 1) {
  // Cover: mid-campaign battle, two turns in, chains aimed, a marked unit picked.
  autopilotCampaign(5);
  autopilotTurn();
  if (battle.over) { /* staged battle ended early; restart it fresh for the shot */ beginBattle(); autopilotTurn(); }
  const marked = livingUnits(battle).find((u) =>
    livingFoes(battle).some((f) => f.mark && f.mark.targetId === u.id && chainState(battle, f).lands));
  ui.selected = marked || livingUnits(battle)[0] || null;
  if (ui.selected) { ui.selected.moved = false; ui.selected.acted = false; }
  screen = 'battle';
} else if (shot === 2) {
  autopilotCampaign(5);
  screen = 'atlas';
} else if (shot === 3) {
  autopilotCampaign(2);
  screen = 'codex';
} else if (shot === 4) {
  // End ledger from a full winning playthrough (fixed seed 555).
  camp = newCampaign(555);
  playRng = rng(555 * 31 + 7);
  autopilotCampaign(99);
  screen = 'end';
}

window.__game = {
  get camp() { return camp; },
  get battle() { return battle; },
  get screen() { return screen; },
  forecast: () => (battle ? forecast(battle) : null),
  playthrough(seedToUse) {
    camp = newCampaign(seedToUse);
    playRng = rng(seedToUse * 31 + 7);
    const started = performance.now();
    autopilotCampaign(99);
    return {
      won: camp.won, score: camp.score, battlesWon: camp.battles.filter((b) => b.result?.won).length,
      kills: camp.kills, chainsBroken: camp.chainsBroken, chainsLanded: camp.chainsLanded,
      turns: camp.turns, fallen: camp.fallen, ms: Math.round(performance.now() - started),
    };
  },
};
