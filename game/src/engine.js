// CHAINMARK — rules engine.
//
// One verb runs the whole game: every enemy MARKS one of your units (or the
// gate) and telegraphs a two-beat chain — NEXT the strike, THEN the
// follow-up. The counter is printed on the marked unit. On your turn you
// break chains: kill the marker, move the target out of reach, guard, shove
// the marker, stun it. Whatever chains survive resolve in the enemy phase,
// exactly as the PLAN strip forecast them.
//
// Everything is deterministic from a seed so screenshots come from real
// playthroughs and replays match.

import {
  CLASSES, ARMS, TRAITS, FACTIONS, ROLES, REGIONS, LAYOUTS,
  CHARM_EFFECTS, NAMES, buildName, foeName,
} from './data.js';

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export const GRID_W = 10;
export const GRID_H = 7;

let nextId = 1;

function makeUnit(r, cls, arm, trait, name) {
  const hp = cls.hp + trait.hp;
  return {
    id: nextId++, side: 'player', name,
    cls, arm, trait,
    build: buildName(cls, arm, trait),
    x: 0, y: 0, hp, maxHp: hp,
    move: cls.move + trait.move,
    atk: cls.atk + arm.dmg + trait.atk,
    range: Math.max(arm.range, cls.id === 'archer' ? 4 : cls.id === 'hexer' || cls.id === 'mender' ? 3 : 1),
    guardStat: cls.guard,
    acted: false, moved: false, guarding: false, alive: true,
    kills: 0, chainsBroken: 0,
  };
}

function makeFoe(r, faction, role, scale) {
  const hp = Math.round(role.hp * scale);
  return {
    id: nextId++, side: 'enemy',
    name: foeName(faction, role),
    faction, role,
    x: 0, y: 0, hp, maxHp: hp,
    move: role.move,
    next: Math.round(role.next * (0.9 + scale * 0.1)),
    then: Math.round(role.then * (0.9 + scale * 0.1)),
    range: role.range,
    alive: true, stunned: false, hexed: false, pinned: false,
    mark: null, // {targetId|'gate', broken:bool, reason}
  };
}

export function newCampaign(seed) {
  const r = rng(seed);
  nextId = 1;
  const names = [...NAMES].sort(() => r() - 0.5);
  const startClasses = ['shield', 'blade', 'archer', 'mender', 'lancer'];
  const squad = startClasses.map((cid, i) => {
    const cls = CLASSES.find((c) => c.id === cid);
    const arm = pick(r, ARMS);
    const trait = pick(r, TRAITS);
    return makeUnit(r, cls, arm, trait, names[i]);
  });
  // 12 battles: region i, layout rotates; faction rotates with a boss finale.
  const battles = REGIONS.map((region, i) => ({
    index: i,
    region,
    layout: LAYOUTS[i % LAYOUTS.length],
    mapName: `${region} ${LAYOUTS[i % LAYOUTS.length]}`,
    faction: FACTIONS[i % FACTIONS.length],
    foeCount: 5 + Math.floor(i * 0.45),
    scale: 1 + i * 0.06,
    boss: i === 11,
    result: null,
  }));
  return {
    seed, squad, battles, battleIndex: 0,
    gold: 40, charms: [], fallen: [],
    chainsBroken: 0, chainsLanded: 0, kills: 0, turns: 0,
    score: 0, over: false, won: false,
  };
}

function terrainFor(r, layout) {
  // 0 plain, 1 forest (cover -4 NEXT), 2 rock (blocked), 3 water (slow, -1 move to leave)
  const t = Array.from({ length: GRID_H }, () => Array(GRID_W).fill(0));
  const scatter = (kind, n) => {
    for (let i = 0; i < n; i++) {
      const x = 1 + Math.floor(r() * (GRID_W - 2));
      const y = Math.floor(r() * GRID_H);
      if (t[y][x] === 0) t[y][x] = kind;
    }
  };
  if (layout === 'Crossing') { scatter(3, 8); scatter(1, 6); scatter(2, 3); }
  if (layout === 'Bastion') { scatter(2, 7); scatter(1, 5); }
  if (layout === 'Ambush') { scatter(1, 14); scatter(2, 3); }
  if (layout === 'Last Stand') { scatter(2, 5); scatter(3, 5); scatter(1, 4); }
  return t;
}

export function startBattle(camp) {
  const spec = camp.battles[camp.battleIndex];
  const r = rng(camp.seed * 7919 + camp.battleIndex * 104729);
  const terrain = terrainFor(r, spec.layout);
  const gate = { x: 0, y: 3, hp: 30 + camp.battleIndex * 2, maxHp: 30 + camp.battleIndex * 2 };
  const occupied = new Set([`${gate.x},${gate.y}`]);
  const free = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H
    && terrain[y][x] !== 2 && !occupied.has(`${x},${y}`);
  const place = (unit, xs) => {
    for (let tries = 0; tries < 200; tries++) {
      const x = pick(r, xs);
      const y = Math.floor(r() * GRID_H);
      if (free(x, y)) { unit.x = x; unit.y = y; occupied.add(`${x},${y}`); return; }
    }
    unit.x = xs[0]; unit.y = 0;
  };
  for (const u of camp.squad) {
    if (!u.alive) continue;
    if (camp.battleIndex > 0) u.hp = Math.min(u.maxHp, u.hp + Math.ceil(u.maxHp * 0.5));
    u.acted = false; u.moved = false; u.guarding = false;
    place(u, [1, 1, 2, 2, 3]);
  }
  const foes = [];
  for (let i = 0; i < spec.foeCount; i++) {
    const role = spec.boss && i === 0
      ? ROLES.find((x) => x.id === 'champion')
      : pick(r, ROLES.filter((x) => x.id !== 'champion'));
    const foe = makeFoe(r, spec.faction, role, spec.scale * (spec.boss && i === 0 ? 1.6 : 1));
    place(foe, [6, 7, 7, 8, 8, 9]);
    foes.push(foe);
  }
  const battle = {
    camp, spec, terrain, gate, foes, turn: 1, phase: 'player',
    log: [], lastEvents: [], over: false, won: false,
    chainsBrokenHere: 0, chainsLandedHere: 0, killsHere: 0,
  };
  assignMarks(battle);
  return battle;
}

export function livingUnits(battle) {
  return battle.camp.squad.filter((u) => u.alive);
}
export function livingFoes(battle) {
  return battle.foes.filter((f) => f.alive);
}
export function unitAt(battle, x, y) {
  return [...livingUnits(battle), ...livingFoes(battle)].find((u) => u.x === x && u.y === y) || null;
}

function reachTiles(battle, unit) {
  // BFS movement range; rock and units block, water costs 2.
  const seen = new Map([[`${unit.x},${unit.y}`, 0]]);
  const queue = [[unit.x, unit.y, 0]];
  while (queue.length) {
    const [x, y, c] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      if (battle.terrain[ny][nx] === 2) continue;
      if (battle.gate.x === nx && battle.gate.y === ny) continue;
      const occ = unitAt(battle, nx, ny);
      if (occ && occ.id !== unit.id) continue;
      const cost = c + (battle.terrain[ny][nx] === 3 ? 2 : 1);
      const key = `${nx},${ny}`;
      if (cost <= unit.move && (seen.get(key) === undefined || cost < seen.get(key))) {
        seen.set(key, cost);
        queue.push([nx, ny, cost]);
      }
    }
  }
  seen.delete(`${unit.x},${unit.y}`);
  return [...seen.keys()].map((k) => k.split(',').map(Number));
}
export { reachTiles };

function chooseTarget(battle, foe) {
  const units = livingUnits(battle);
  if (!units.length) return 'gate';
  const aim = foe.faction.aim;
  const byDist = [...units].sort((a, b) => dist(foe, a) - dist(foe, b));
  switch (aim) {
    case 'weakest': return [...units].sort((a, b) => a.hp - b.hp)[0].id;
    case 'healer': {
      const m = units.find((u) => u.cls.id === 'mender');
      return m ? m.id : byDist[0].id;
    }
    case 'gate': return dist(foe, battle.gate) <= foe.move + foe.range ? 'gate' : byDist[0].id;
    case 'isolated': {
      const iso = units.filter((u) => !units.some((o) => o.id !== u.id && dist(u, o) === 1));
      return (iso[0] || byDist[0]).id;
    }
    case 'strongest': return [...units].sort((a, b) => b.atk - a.atk)[0].id;
    default: return byDist[0].id; // nearest
  }
}

export function assignMarks(battle) {
  for (const foe of livingFoes(battle)) {
    foe.mark = { targetId: chooseTarget(battle, foe), broken: false, reason: '' };
  }
}

export function markTarget(battle, foe) {
  if (!foe.mark) return null;
  if (foe.mark.targetId === 'gate') return battle.gate;
  return battle.camp.squad.find((u) => u.id === foe.mark.targetId) || null;
}

// Is this chain currently able to land? Recomputed live so moving/guarding
// the target visibly breaks it before the enemy phase.
export function chainState(battle, foe) {
  if (!foe.alive) return { lands: false, reason: 'marker dead' };
  if (foe.stunned) return { lands: false, reason: 'marker stunned' };
  const target = markTarget(battle, foe);
  if (!target || (target.hp !== undefined && target.hp <= 0)) {
    return { lands: false, reason: 'target gone' };
  }
  const d = dist(foe, target);
  if (d > foe.move + foe.range) return { lands: false, reason: 'target out of reach' };
  return { lands: true, reason: '' };
}

export function chainDamage(battle, foe) {
  const target = markTarget(battle, foe);
  let next = foe.next;
  let then = foe.then;
  if (foe.hexed) next = Math.ceil(next / 2);
  if (foe.pinned) { next = Math.ceil(next / 2); then = Math.ceil(then / 2); }
  if (target && target.side === 'player') {
    if (battle.terrain[target.y][target.x] === 1) next = Math.max(0, next - 4); // forest cover
    if (target.guarding) next = Math.ceil(next / 2);
    if (target.trait.id === 'calm') { next = Math.max(0, next - 2); then = Math.max(0, then - 2); }
    const shieldNear = livingUnits(battle).some(
      (u) => u.cls.id === 'shield' && u.id !== target.id && dist(u, target) === 1);
    if (shieldNear) { next = Math.max(0, next - 3); then = Math.max(0, then - 3); }
    const wardenNear = livingUnits(battle).some(
      (u) => u.cls.id === 'warden' && dist(u, target) <= 2);
    if (wardenNear) then = Math.max(0, then - 4);
    if (battle.camp.charms.some((c) => c.id === 'ward')) {
      next = Math.max(0, next - 2); then = Math.max(0, then - 2);
    }
  }
  return { next, then, total: next + then };
}

// The PLAN strip: forecast the enemy phase exactly as it would resolve now.
export function forecast(battle) {
  const parts = [];
  let totalTaken = 0;
  let chainsLanding = 0;
  let chainsBroken = 0;
  const hpAfter = new Map(livingUnits(battle).map((u) => [u.id, u.hp]));
  let gateAfter = battle.gate.hp;
  for (const foe of livingFoes(battle)) {
    const state = chainState(battle, foe);
    const target = markTarget(battle, foe);
    if (!state.lands) {
      chainsBroken++;
      if (target && target.side === 'player') parts.push(`${target.name} SAFE`);
      continue;
    }
    chainsLanding++;
    const dmg = chainDamage(battle, foe);
    if (target === battle.gate) {
      gateAfter -= dmg.total;
      totalTaken += dmg.total;
      parts.push(`GATE -${dmg.total}`);
    } else if (target) {
      const left = (hpAfter.get(target.id) ?? target.hp) - dmg.total;
      hpAfter.set(target.id, left);
      totalTaken += dmg.total;
      parts.push(left <= 0 ? `${target.name.toUpperCase()} FALLS`
        : dmg.total === 0 ? `${target.name} HOLDS` : `${target.name} -${dmg.total}`);
    }
  }
  return { parts, totalTaken, chainsLanding, chainsBroken, gateAfter };
}

function damageUnit(battle, unit, dmg, events, source) {
  unit.hp -= dmg;
  events.push({ kind: 'hit', x: unit.x, y: unit.y, text: `-${dmg}`, source });
  if (unit.hp <= 0 && unit.alive) {
    const heart = battle.camp.charms.find((c) => c.id === 'heart' && !c.spent);
    if (unit.side === 'player' && heart) {
      heart.spent = true;
      unit.hp = 1;
      events.push({ kind: 'save', x: unit.x, y: unit.y, text: 'SECOND HEART!' });
      return;
    }
    unit.alive = false;
    unit.hp = 0;
    events.push({ kind: 'fall', x: unit.x, y: unit.y, text: `${unit.name} FALLS` });
    if (unit.side === 'player') battle.camp.fallen.push(unit.name);
  }
}

export function playerMove(battle, unit, x, y) {
  if (unit.moved || unit.acted || !unit.alive) return false;
  const ok = reachTiles(battle, unit).some(([tx, ty]) => tx === x && ty === y);
  if (!ok) return false;
  unit.x = x; unit.y = y; unit.moved = true;
  return true;
}

export function playerAttack(battle, unit, foe, r) {
  if (unit.acted || !unit.alive || !foe.alive) return null;
  if (dist(unit, foe) > unit.range) return null;
  unit.acted = true;
  const events = [];
  let dmg = unit.atk;
  if (unit.arm.id === 'dagger' && foe.mark) dmg += 4;
  if (unit.cls.id === 'blade' && foe.mark && foe.mark.targetId === unit.id) dmg += 3;
  if (battle.camp.charms.some((c) => c.id === 'banner')
      && !livingFoes(battle).some((f) => f.mark)) dmg += 1;
  if (battle.turn === 1 && battle.camp.charms.some((c) => c.id === 'drum')) dmg += 2;
  damageUnit(battle, foe, dmg, events, unit.name);
  if (!foe.alive) {
    unit.kills++; battle.killsHere++; battle.camp.kills++;
    if (foe.mark) { unit.chainsBroken++; }
  } else {
    if (unit.cls.id === 'lancer') {
      // Shove the marker away from its target: chain breaks if out of reach.
      const dx = Math.sign(foe.x - unit.x), dy = Math.sign(foe.y - unit.y);
      const push = battle.camp.charms.some((c) => c.id === 'chain') ? 2 : 1;
      for (let i = 0; i < push; i++) {
        const nx = foe.x + dx, ny = foe.y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) break;
        if (battle.terrain[ny][nx] === 2 || unitAt(battle, nx, ny)) break;
        foe.x = nx; foe.y = ny;
      }
      events.push({ kind: 'shove', x: foe.x, y: foe.y, text: 'SHOVED' });
    }
    if (unit.cls.id === 'archer') { foe.pinned = true; events.push({ kind: 'pin', x: foe.x, y: foe.y, text: 'PINNED' }); }
    if (unit.cls.id === 'hexer' || unit.arm.id === 'staff') {
      foe.hexed = true; events.push({ kind: 'hex', x: foe.x, y: foe.y, text: 'HEXED' });
    }
    if (unit.arm.id === 'mace' && r() < 0.25) {
      foe.stunned = true; events.push({ kind: 'stun', x: foe.x, y: foe.y, text: 'STUNNED' });
    }
  }
  checkBattleEnd(battle);
  return events;
}

export function playerHeal(battle, unit, ally) {
  if (unit.acted || unit.cls.id !== 'mender' || !ally.alive) return null;
  if (dist(unit, ally) > 3) return null;
  unit.acted = true;
  const amount = 9 + (battle.camp.charms.some((c) => c.id === 'vial') ? 4 : 0);
  ally.hp = Math.min(ally.maxHp, ally.hp + amount);
  return [{ kind: 'heal', x: ally.x, y: ally.y, text: `+${amount}` }];
}

export function playerGuard(battle, unit) {
  if (unit.acted || !unit.alive) return false;
  unit.acted = true;
  unit.guarding = true;
  return true;
}

export function endPlayerTurn(battle, r) {
  const events = [];
  battle.camp.turns++;
  // Caller bonus: living callers add +2 to every landing chain's THEN.
  const callers = livingFoes(battle).filter((f) => f.role.id === 'caller' && !f.stunned).length;
  for (const foe of livingFoes(battle)) {
    const state = chainState(battle, foe);
    const target = markTarget(battle, foe);
    if (!state.lands) {
      battle.chainsBrokenHere++;
      battle.camp.chainsBroken++;
      // Broken chain or not, the marker closes in — pressure builds.
      if (!foe.stunned && target) {
        let steps = foe.move;
        while (steps-- > 0 && dist(foe, target) > foe.range) {
          const dx = Math.sign(target.x - foe.x), dy = Math.sign(target.y - foe.y);
          const tries = Math.abs(target.x - foe.x) >= Math.abs(target.y - foe.y)
            ? [[foe.x + dx, foe.y], [foe.x, foe.y + dy]]
            : [[foe.x, foe.y + dy], [foe.x + dx, foe.y]];
          let moved = false;
          for (const [nx, ny] of tries) {
            if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
            if (battle.terrain[ny][nx] === 2 || unitAt(battle, nx, ny)) continue;
            if (battle.gate.x === nx && battle.gate.y === ny) continue;
            foe.x = nx; foe.y = ny; moved = true; break;
          }
          if (!moved) break;
        }
      }
      if (target && target.side === 'player' && target.alive
          && battle.camp.charms.some((c) => c.id === 'bell')) {
        target.hp = Math.min(target.maxHp, target.hp + 3);
      }
      continue;
    }
    // Move into range first, then strike NEXT, then THEN.
    let guard = 0;
    while (target && dist(foe, target) > foe.range && guard++ < foe.move + 2) {
      const dx = Math.sign(target.x - foe.x), dy = Math.sign(target.y - foe.y);
      const tries = Math.abs(target.x - foe.x) >= Math.abs(target.y - foe.y)
        ? [[foe.x + dx, foe.y], [foe.x, foe.y + dy]]
        : [[foe.x, foe.y + dy], [foe.x + dx, foe.y]];
      let moved = false;
      for (const [nx, ny] of tries) {
        if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
        if (battle.terrain[ny][nx] === 2 || unitAt(battle, nx, ny)) continue;
        if (battle.gate.x === nx && battle.gate.y === ny) continue;
        foe.x = nx; foe.y = ny; moved = true; break;
      }
      if (!moved) break;
    }
    const dmg = chainDamage(battle, foe);
    const thenBonus = callers > 0 && foe.role.id !== 'caller' ? 1 : 0;
    battle.chainsLandedHere++;
    battle.camp.chainsLanded++;
    if (target === battle.gate) {
      battle.gate.hp -= dmg.total + thenBonus;
      events.push({ kind: 'hit', x: battle.gate.x, y: battle.gate.y, text: `GATE -${dmg.total + thenBonus}` });
    } else if (target && target.alive) {
      events.push({ kind: 'chain', x: target.x, y: target.y, text: `NEXT ${dmg.next}` });
      damageUnit(battle, target, dmg.next, events, foe.name);
      if (target.alive && dmg.then + thenBonus > 0) {
        events.push({ kind: 'chain', x: target.x, y: target.y, text: `THEN ${dmg.then + thenBonus}` });
        damageUnit(battle, target, dmg.then + thenBonus, events, foe.name);
      }
    }
    if (battle.camp.charms.some((c) => c.id === 'thorn') && foe.alive) {
      damageUnit(battle, foe, 2, events, 'Thorn Sigil');
    }
  }
  for (const foe of battle.foes) { foe.stunned = false; foe.hexed = false; foe.pinned = false; }
  for (const u of battle.camp.squad) { u.acted = false; u.moved = false; u.guarding = false; }
  battle.turn++;
  checkBattleEnd(battle);
  if (!battle.over) assignMarks(battle);
  return events;
}

function checkBattleEnd(battle) {
  if (battle.over) return;
  if (!livingFoes(battle).length) {
    battle.over = true; battle.won = true;
  } else if (!livingUnits(battle).length || battle.gate.hp <= 0) {
    battle.over = true; battle.won = false;
  }
  if (battle.over) {
    const gold = battle.won
      ? Math.round((26 + battle.camp.battleIndex * 6)
        * (battle.camp.charms.some((c) => c.id === 'coin') ? 1.3 : 1))
      : 0;
    battle.spec.result = {
      won: battle.won, turns: battle.turn, kills: battle.killsHere,
      broken: battle.chainsBrokenHere, landed: battle.chainsLandedHere,
      gateHp: Math.max(0, battle.gate.hp), gold,
    };
    battle.camp.gold += gold;
    battle.camp.score += battle.won
      ? 400 + battle.killsHere * 60 + battle.chainsBrokenHere * 35
        + Math.max(0, battle.gate.hp) * 4 - battle.turn * 12
      : battle.killsHere * 40;
  }
}

export function rewardChoices(camp, r) {
  // Three tradeoffs side by side: recruit / charm / mend, with prices.
  const cls = pick(r, CLASSES);
  const arm = pick(r, ARMS);
  const trait = pick(r, TRAITS);
  const effect = pick(r, CHARM_EFFECTS.filter((e) => !camp.charms.some((c) => c.id === e.id)));
  const tier = 1 + Math.floor(r() * 3);
  return [
    {
      kind: 'recruit', title: `Recruit ${buildName(cls, arm, trait)}`,
      note: `${cls.blurb} HP ${cls.hp + trait.hp}, atk ${cls.atk + arm.dmg + trait.atk}.`,
      price: 60, cls, arm, trait,
    },
    {
      kind: 'charm', title: `${effect.name} ${'I'.repeat(tier)}`,
      note: effect.note, price: 25 + tier * 10, effect, tier,
    },
    {
      kind: 'mend', title: 'Field hospital',
      note: 'Heal the whole squad 40% and raise the gate +10 next battle.',
      price: 30,
    },
  ];
}

export function applyReward(camp, choice, r) {
  if (camp.gold < choice.price) return false;
  camp.gold -= choice.price;
  if (choice.kind === 'recruit') {
    const used = new Set(camp.squad.map((u) => u.name));
    const name = NAMES.find((n) => !used.has(n)) || `Recruit ${camp.squad.length}`;
    camp.squad.push(makeUnit(r, choice.cls, choice.arm, choice.trait, name));
  } else if (choice.kind === 'charm') {
    camp.charms.push({ id: choice.effect.id, name: choice.effect.name, tier: choice.tier, spent: false });
  } else if (choice.kind === 'mend') {
    for (const u of camp.squad) {
      if (u.alive) u.hp = Math.min(u.maxHp, u.hp + Math.ceil(u.maxHp * 0.4));
    }
  }
  return true;
}

export function gradeFor(camp) {
  const wins = camp.battles.filter((b) => b.result && b.result.won).length;
  const ratio = camp.chainsBroken / Math.max(1, camp.chainsBroken + camp.chainsLanded);
  if (camp.won && ratio > 0.55 && camp.fallen.length <= 1) return 'S';
  if (camp.won && ratio > 0.4) return 'A';
  if (wins >= 9) return 'B';
  if (wins >= 6) return 'C';
  if (wins >= 3) return 'D';
  return 'F';
}
