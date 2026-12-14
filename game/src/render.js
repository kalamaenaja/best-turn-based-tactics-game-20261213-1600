// CHAINMARK — canvas renderer. The screenshot is the product: full-frame
// board, intent chains drawn between actors, counters printed on targets,
// PLAN strip resolving the turn in words, count strip on every frame.

import { COUNTS, CLASSES, ARMS, TRAITS, FACTIONS, ROLES, AIM_RULES, REGIONS, LAYOUTS } from './data.js';
import {
  GRID_W, GRID_H, livingUnits, livingFoes, markTarget, chainState,
  chainDamage, forecast, reachTiles, gradeFor,
} from './engine.js';

export const W = 1280;
export const H = 800;
const TILE = 84;
const BX = 24;          // board origin x
const BY = 78;          // board origin y
const PANEL_X = BX + GRID_W * TILE + 16;

const INK = '#1d2430';
const CREAM = '#fdf6e3';
const RED = '#c0392b';
const GOLD = '#d9a441';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color = INK, align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function wrap(ctx, s, x, y, maxW, size, color = INK, lh = null, weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = s.split(' ');
  let line = '';
  let cy = y;
  for (const w of words) {
    const trial = line ? `${line} ${w}` : w;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, cy, size, color, 'left', weight);
      cy += lh || size * 1.25;
      line = w;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, color, 'left', weight);
  return cy;
}

export function countStrip(ctx) {
  ctx.fillStyle = '#22304a';
  ctx.fillRect(0, H - 30, W, 30);
  const s = `${COUNTS.builds} UNIT BUILDS  ·  ${COUNTS.foes} FOE TYPES  ·  ${COUNTS.maps} MAPS  ·  `
    + `${COUNTS.charms} CHARMS  ·  ${COUNTS.factions} FACTIONS  ·  ${COUNTS.aimRules} AIM RULES  ·  `
    + `${COUNTS.battles} BATTLES A RUN`;
  text(ctx, s, W / 2, H - 15, 17, '#f5e9c9', 'center', 800);
}

function banner(ctx, camp, battle) {
  const g = ctx.createLinearGradient(0, 0, 0, 68);
  g.addColorStop(0, '#2c4a7c');
  g.addColorStop(1, '#1d3557');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 68);
  text(ctx, 'CHAINMARK', 24, 24, 30, '#ffd166', 'left', 900);
  text(ctx, 'Every enemy marks one of your units — NEXT the strike, THEN the follow-up. Break the chain or bleed.',
    24, 52, 16.5, '#eaf2ff', 'left', 600);
  const chips = battle
    ? [`BATTLE ${camp.battleIndex + 1}/${COUNTS.battles}`, battle.spec.mapName.toUpperCase(),
       `TURN ${battle.turn}`, `GOLD ${camp.gold}`,
       `SQUAD ${livingUnits(battle).length} · FOES ${livingFoes(battle).length}`]
    : [`BATTLE ${Math.min(camp.battleIndex + 1, COUNTS.battles)}/${COUNTS.battles}`, `GOLD ${camp.gold}`,
       `CHAINS BROKEN ${camp.chainsBroken}`];
  let cx = W - 20;
  ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
  for (let i = chips.length - 1; i >= 0; i--) {
    const w = ctx.measureText(chips[i]).width + 22;
    cx -= w;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    rr(ctx, cx, 16, w, 36, 8); ctx.fill();
    text(ctx, chips[i], cx + w / 2, 34, 15, '#ffffff', 'center', 800);
    cx -= 8;
  }
}

function sky(ctx) {
  const g = ctx.createLinearGradient(0, 68, 0, H - 30);
  g.addColorStop(0, '#bfe3f2');
  g.addColorStop(0.5, '#e8f3d8');
  g.addColorStop(1, '#f7ead0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 68, W, H - 98);
  // distant hills + sun
  ctx.fillStyle = 'rgba(255,214,120,0.9)';
  ctx.beginPath(); ctx.arc(1170, 120, 42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(120,170,110,0.35)';
  ctx.beginPath();
  ctx.moveTo(0, 210);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 190 + Math.sin(x * 0.01) * 26);
  ctx.lineTo(W, 68); ctx.lineTo(0, 68); ctx.closePath(); ctx.fill();
}

const tileXY = (x, y) => [BX + x * TILE, BY + y * TILE];
const center = (u) => [BX + u.x * TILE + TILE / 2, BY + u.y * TILE + TILE / 2];

function drawTerrain(ctx, battle) {
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const [px, py] = tileXY(x, y);
      const t = battle.terrain[y][x];
      const checker = (x + y) % 2 === 0;
      if (t === 3) {
        ctx.fillStyle = checker ? '#7ec8e3' : '#6bb8d6';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(px + 18 + i * 24, py + 26 + (i % 2) * 26, 9, 0.2, Math.PI - 0.2);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = checker ? '#a8d08d' : '#9cc67f';
        ctx.fillRect(px, py, TILE, TILE);
        // grass tufts, deterministic per tile
        ctx.strokeStyle = 'rgba(70,130,60,0.5)';
        ctx.lineWidth = 2;
        const seed = (x * 31 + y * 17) % 5;
        for (let i = 0; i < 3; i++) {
          const gx = px + 12 + ((seed * 13 + i * 23) % 58);
          const gy = py + TILE - 10 - ((seed * 7 + i * 11) % 18);
          ctx.beginPath();
          ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 9);
          ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 7, gy - 10);
          ctx.stroke();
        }
        if (t === 1) {
          // forest: three pines
          for (const [ox, oy, s] of [[22, 30, 1], [52, 22, 0.8], [38, 52, 0.9]]) {
            ctx.fillStyle = '#5b4636';
            ctx.fillRect(px + ox - 3, py + oy + 14 * s, 6, 10 * s);
            ctx.fillStyle = '#2e7d4f';
            ctx.beginPath();
            ctx.moveTo(px + ox, py + oy - 18 * s);
            ctx.lineTo(px + ox - 15 * s, py + oy + 16 * s);
            ctx.lineTo(px + ox + 15 * s, py + oy + 16 * s);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#37935f';
            ctx.beginPath();
            ctx.moveTo(px + ox, py + oy - 18 * s);
            ctx.lineTo(px + ox, py + oy + 16 * s);
            ctx.lineTo(px + ox + 15 * s, py + oy + 16 * s);
            ctx.closePath(); ctx.fill();
          }
          ctx.fillStyle = 'rgba(20,60,35,0.85)';
          rr(ctx, px + 16, py + TILE - 17, 52, 14, 4); ctx.fill();
          text(ctx, 'COVER -4', px + TILE / 2, py + TILE - 10, 10.5, '#dff5e2', 'center', 800);
        }
        if (t === 2) {
          ctx.fillStyle = '#8d99ae';
          ctx.beginPath();
          ctx.moveTo(px + 10, py + TILE - 8);
          ctx.lineTo(px + 26, py + 22);
          ctx.lineTo(px + 48, py + 10);
          ctx.lineTo(px + 72, py + 34);
          ctx.lineTo(px + TILE - 8, py + TILE - 8);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#aebacd';
          ctx.beginPath();
          ctx.moveTo(px + 48, py + 10);
          ctx.lineTo(px + 72, py + 34);
          ctx.lineTo(px + TILE - 8, py + TILE - 8);
          ctx.lineTo(px + 48, py + TILE - 8);
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.strokeStyle = 'rgba(60,90,50,0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
  // board frame
  ctx.strokeStyle = '#4a5d3a';
  ctx.lineWidth = 3;
  ctx.strokeRect(BX - 1.5, BY - 1.5, GRID_W * TILE + 3, GRID_H * TILE + 3);
}

function drawGate(ctx, battle) {
  const [px, py] = tileXY(battle.gate.x, battle.gate.y);
  ctx.fillStyle = '#b08968';
  ctx.fillRect(px + 6, py + 14, TILE - 12, TILE - 14);
  ctx.fillStyle = '#8a6a4f';
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 6 + i * 19, py + 4, 12, 16);
  ctx.fillStyle = '#5b4636';
  ctx.fillRect(px + TILE / 2 - 13, py + 38, 26, TILE - 38);
  ctx.strokeStyle = '#3d2f23';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + TILE / 2 - 13, py + 38, 26, TILE - 38);
  // banner
  ctx.fillStyle = '#2c4a7c';
  ctx.beginPath();
  ctx.moveTo(px + TILE / 2, py - 2);
  ctx.lineTo(px + TILE / 2 + 26, py + 6);
  ctx.lineTo(px + TILE / 2, py + 14);
  ctx.closePath(); ctx.fill();
  hpBar(ctx, px + 8, py + TILE - 12, TILE - 16, battle.gate.hp / battle.gate.maxHp, '#e9c46a');
  text(ctx, `GATE ${Math.max(0, battle.gate.hp)}`, px + TILE / 2, py + 28, 13, '#fff8e6', 'center', 900);
}

function hpBar(ctx, x, y, w, frac, color) {
  ctx.fillStyle = 'rgba(20,26,36,0.75)';
  rr(ctx, x - 1, y - 1, w + 2, 9, 3); ctx.fill();
  ctx.fillStyle = frac > 0.45 ? color : frac > 0.22 ? '#e9a13b' : '#d64541';
  if (frac > 0) { rr(ctx, x, y, Math.max(4, w * Math.min(1, frac)), 7, 3); ctx.fill(); }
}

function drawFigure(ctx, u, isFoe) {
  const [cx, cy] = center(u);
  const hue = isFoe ? u.faction.hue : u.cls.hue;
  const body = `hsl(${hue} 55% ${isFoe ? 42 : 48}%)`;
  const dark = `hsl(${hue} 60% 30%)`;
  // shadow
  ctx.fillStyle = 'rgba(30,50,30,0.3)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 30, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
  // cloak / body
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(cx - 17, cy + 30);
  ctx.quadraticCurveTo(cx - 20, cy - 6, cx - 9, cy - 14);
  ctx.lineTo(cx + 9, cy - 14);
  ctx.quadraticCurveTo(cx + 20, cy - 6, cx + 17, cy + 30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 14);
  ctx.lineTo(cx + 9, cy - 14);
  ctx.quadraticCurveTo(cx + 20, cy - 6, cx + 17, cy + 30);
  ctx.lineTo(cx, cy + 30);
  ctx.closePath(); ctx.fill();
  // belt + chest emblem
  ctx.fillStyle = '#f4e3b2';
  ctx.fillRect(cx - 12, cy + 12, 24, 5);
  ctx.beginPath(); ctx.arc(cx, cy + 2, 6, 0, Math.PI * 2); ctx.fill();
  // head
  ctx.fillStyle = isFoe ? '#d8c9a8' : '#f2c99a';
  ctx.beginPath(); ctx.arc(cx, cy - 24, 11, 0, Math.PI * 2); ctx.fill();
  // helm / hood
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.arc(cx, cy - 27, 12, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(cx - 12, cy - 28, 24, 4);
  if (isFoe) {
    // horns
    ctx.strokeStyle = dark; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 10, cy - 32); ctx.quadraticCurveTo(cx - 18, cy - 42, cx - 13, cy - 48); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 10, cy - 32); ctx.quadraticCurveTo(cx + 18, cy - 42, cx + 13, cy - 48); ctx.stroke();
  } else {
    // plume
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy - 38); ctx.quadraticCurveTo(cx + 8, cy - 46, cx + 14, cy - 42); ctx.stroke();
  }
  // weapon by arm / role
  const armId = isFoe ? (u.role.range >= 4 ? 'bow' : u.role.range >= 3 ? 'staff' : 'sword') : u.arm.id;
  ctx.strokeStyle = '#4a3b2a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  const hx = cx + (isFoe ? -18 : 18), hy = cy + 6;
  if (armId === 'bow') {
    ctx.beginPath(); ctx.arc(hx, hy - 8, 17, -1.2, 1.2); ctx.stroke();
    ctx.lineWidth = 1.6; ctx.strokeStyle = '#e8e0cc';
    ctx.beginPath();
    ctx.moveTo(hx + 17 * Math.cos(-1.2), hy - 8 + 17 * Math.sin(-1.2));
    ctx.lineTo(hx + 17 * Math.cos(1.2), hy - 8 + 17 * Math.sin(1.2));
    ctx.stroke();
  } else if (armId === 'staff') {
    ctx.beginPath(); ctx.moveTo(hx, hy + 22); ctx.lineTo(hx, hy - 34); ctx.stroke();
    ctx.fillStyle = `hsl(${hue} 85% 65%)`;
    ctx.beginPath(); ctx.arc(hx, hy - 38, 6, 0, Math.PI * 2); ctx.fill();
  } else if (armId === 'spear') {
    ctx.beginPath(); ctx.moveTo(hx, hy + 24); ctx.lineTo(hx, hy - 36); ctx.stroke();
    ctx.fillStyle = '#cfd8e3';
    ctx.beginPath();
    ctx.moveTo(hx, hy - 48); ctx.lineTo(hx - 5, hy - 34); ctx.lineTo(hx + 5, hy - 34);
    ctx.closePath(); ctx.fill();
  } else if (armId === 'mace') {
    ctx.beginPath(); ctx.moveTo(hx, hy + 10); ctx.lineTo(hx + (isFoe ? -8 : 8), hy - 16); ctx.stroke();
    ctx.fillStyle = '#9aa7b8';
    ctx.beginPath(); ctx.arc(hx + (isFoe ? -10 : 10), hy - 20, 8, 0, Math.PI * 2); ctx.fill();
  } else if (armId === 'dagger') {
    ctx.strokeStyle = '#cfd8e3'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(hx, hy + 8); ctx.lineTo(hx + (isFoe ? -10 : 10), hy - 12); ctx.stroke();
  } else {
    ctx.strokeStyle = '#dfe7f2'; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(hx, hy + 12); ctx.lineTo(hx + (isFoe ? -12 : 12), hy - 24); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx - 6, hy + 6); ctx.lineTo(hx + 6, hy + 2); ctx.stroke();
  }
  // shield for shield class / bulwark
  if ((!isFoe && u.cls.id === 'shield') || (isFoe && u.role.id === 'bulwark')) {
    const sx = cx + (isFoe ? 20 : -20);
    ctx.fillStyle = dark;
    rr(ctx, sx - 11, cy - 12, 22, 34, 6); ctx.fill();
    ctx.strokeStyle = '#f4e3b2'; ctx.lineWidth = 2.4;
    rr(ctx, sx - 11, cy - 12, 22, 34, 6); ctx.stroke();
    ctx.beginPath(); ctx.arc(sx, cy + 5, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#f4e3b2'; ctx.fill();
  }
  // status icons
  const tags = [];
  if (isFoe && u.stunned) tags.push('STUN');
  if (isFoe && u.hexed) tags.push('HEX');
  if (isFoe && u.pinned) tags.push('PIN');
  if (!isFoe && u.guarding) tags.push('GUARD');
  if (!isFoe && u.acted) tags.push('DONE');
  tags.forEach((t, i) => {
    ctx.fillStyle = 'rgba(29,36,48,0.88)';
    const w = t.length * 7 + 10;
    rr(ctx, cx - w / 2, cy - 66 - i * 16, w, 14, 4); ctx.fill();
    text(ctx, t, cx, cy - 59 - i * 16, 10, '#ffd166', 'center', 800);
  });
  // name plate + hp
  const label = isFoe ? u.name : `${u.name} · ${u.cls.name}`;
  ctx.font = '800 12.5px "Segoe UI", system-ui, sans-serif';
  const lw = ctx.measureText(label).width + 14;
  const plateY = Math.min(cy + 34, BY + GRID_H * TILE - 30);
  ctx.fillStyle = isFoe ? 'rgba(90,26,20,0.88)' : 'rgba(24,44,74,0.88)';
  rr(ctx, cx - lw / 2, plateY, lw, 17, 5); ctx.fill();
  text(ctx, label, cx, plateY + 8.5, 12.5, '#ffffff', 'center', 800);
  hpBar(ctx, cx - 26, plateY + 19, 52, u.hp / u.maxHp, isFoe ? '#e76f51' : '#7bc96f');
  text(ctx, `${Math.max(0, u.hp)}`, cx + 34, plateY + 23, 12, INK, 'left', 900);
}

function drawIntents(ctx, battle) {
  const counterDrawn = new Set();
  let chipRow = 0;
  for (const foe of livingFoes(battle)) {
    chipRow++;
    const target = markTarget(battle, foe);
    if (!target) continue;
    const state = chainState(battle, foe);
    const [fx, fy] = center(foe);
    const tx = target === battle.gate ? BX + battle.gate.x * TILE + TILE / 2 : center(target)[0];
    const ty = target === battle.gate ? BY + battle.gate.y * TILE + TILE / 2 : center(target)[1];
    // aim line
    ctx.strokeStyle = state.lands ? 'rgba(192,57,43,0.85)' : 'rgba(120,130,140,0.55)';
    ctx.lineWidth = state.lands ? 3 : 2;
    ctx.setLineDash(state.lands ? [7, 5] : [3, 6]);
    ctx.beginPath();
    ctx.moveTo(fx, fy - 30);
    ctx.quadraticCurveTo((fx + tx) / 2, Math.min(fy, ty) - 70, tx, ty - 34);
    ctx.stroke();
    ctx.setLineDash([]);
    // target ring
    ctx.strokeStyle = state.lands ? RED : '#8a97a5';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(tx, ty + 30, 30, 11, 0, 0, Math.PI * 2); ctx.stroke();
    if (state.lands) {
      ctx.fillStyle = RED;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 52); ctx.lineTo(tx - 8, ty - 66); ctx.lineTo(tx + 8, ty - 66);
      ctx.closePath(); ctx.fill();
    }
    // NEXT / THEN chips above the foe
    const dmg = chainDamage(battle, foe);
    const targetName = target === battle.gate ? 'GATE' : target.name.toUpperCase();
    const chip1 = state.lands ? `NEXT ${dmg.next} → ${targetName}` : `CHAIN BROKEN`;
    const chip2 = state.lands && dmg.then > 0 ? `THEN ${dmg.then}` : state.lands ? 'THEN —' : state.reason.toUpperCase();
    ctx.font = '800 12.5px "Segoe UI", system-ui, sans-serif';
    const w1 = ctx.measureText(chip1).width + 16;
    const w2 = ctx.measureText(chip2).width + 16;
    const totalW = w1 + w2 + 4;
    let cx = Math.max(BX + 4, Math.min(fx - totalW / 2, BX + GRID_W * TILE - totalW - 4));
    const cy = Math.max(BY + 4, fy - TILE / 2 - 30 - (chipRow % 3) * 9);
    ctx.fillStyle = state.lands ? RED : '#5d6d7e';
    rr(ctx, cx, cy, w1, 20, 5); ctx.fill();
    text(ctx, chip1, cx + w1 / 2, cy + 10, 12.5, '#ffffff', 'center', 800);
    ctx.fillStyle = state.lands ? '#7b241c' : '#48566a';
    rr(ctx, cx + w1 + 4, cy, w2, 20, 5); ctx.fill();
    text(ctx, chip2, cx + w1 + 4 + w2 / 2, cy + 10, 12.5, '#ffe9c9', 'center', 800);
    // counter printed on the marked unit (once per target)
    if (target.side === 'player' && !counterDrawn.has(target.id)) {
      counterDrawn.add(target.id);
      const counter = foe.role.counter;
      ctx.font = '800 11.5px "Segoe UI", system-ui, sans-serif';
      const cw = ctx.measureText(counter).width + 14;
      const ccx = Math.max(BX + 4, Math.min(tx - cw / 2, BX + GRID_W * TILE - cw - 4));
      const ccy = Math.min(ty + 62, BY + GRID_H * TILE - 20);
      ctx.fillStyle = '#fff3cd';
      rr(ctx, ccx, ccy, cw, 18, 5); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6;
      rr(ctx, ccx, ccy, cw, 18, 5); ctx.stroke();
      text(ctx, counter, ccx + cw / 2, ccy + 9, 11.5, '#7a5410', 'center', 800);
    }
  }
}

function planStrip(ctx, battle) {
  const y = BY + GRID_H * TILE + 12;
  const fc = forecast(battle);
  ctx.fillStyle = '#22304a';
  rr(ctx, BX, y, GRID_W * TILE, 52, 10); ctx.fill();
  text(ctx, 'PLAN', BX + 16, y + 17, 15, '#ffd166', 'left', 900);
  const line = fc.parts.length ? fc.parts.join('  ·  ') : 'NO CHAINS AIMED';
  text(ctx, `END TURN → ${line}`, BX + 16, y + 38, 16.5, '#ffffff', 'left', 800);
  const right = `${fc.chainsLanding} CHAINS LAND · ${fc.chainsBroken} BROKEN · TAKE ${fc.totalTaken}`;
  text(ctx, right, BX + GRID_W * TILE - 16, y + 17, 14.5, '#a8d8ea', 'right', 800);
  return { x: BX, y, w: GRID_W * TILE, h: 52, forecast: fc };
}

function sidePanel(ctx, battle, ui) {
  const x = PANEL_X;
  const w = W - x - 20;
  ctx.fillStyle = 'rgba(253,246,227,0.96)';
  rr(ctx, x, BY, w, GRID_H * TILE + 64, 12); ctx.fill();
  ctx.strokeStyle = '#c9b896'; ctx.lineWidth = 2;
  rr(ctx, x, BY, w, GRID_H * TILE + 64, 12); ctx.stroke();
  let cy = BY + 24;
  text(ctx, `${battle.spec.faction.name.toUpperCase()}`, x + 16, cy, 19, INK, 'left', 900);
  cy += 22;
  text(ctx, battle.spec.faction.motto, x + 16, cy, 13.5, '#5d6d7e', 'left', 600);
  cy += 14;
  ctx.strokeStyle = '#e3d5b8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 14, cy); ctx.lineTo(x + w - 14, cy); ctx.stroke();
  cy += 20;
  text(ctx, 'ENEMY CHAINS THIS TURN', x + 16, cy, 13, RED, 'left', 900);
  cy += 8;
  for (const foe of livingFoes(battle)) {
    const target = markTarget(battle, foe);
    const state = chainState(battle, foe);
    const dmg = chainDamage(battle, foe);
    cy += 19;
    ctx.fillStyle = `hsl(${foe.faction.hue} 55% 42%)`;
    ctx.beginPath(); ctx.arc(x + 24, cy, 7, 0, Math.PI * 2); ctx.fill();
    const tname = target === battle.gate ? 'GATE' : target ? target.name : '—';
    const line = state.lands
      ? `${foe.name}: ${dmg.next} then ${dmg.then} → ${tname}`
      : `${foe.name}: chain broken (${state.reason})`;
    text(ctx, line, x + 38, cy, 13.5, state.lands ? INK : '#7a8794', 'left', state.lands ? 800 : 600);
  }
  cy += 26;
  ctx.strokeStyle = '#e3d5b8';
  ctx.beginPath(); ctx.moveTo(x + 14, cy); ctx.lineTo(x + w - 14, cy); ctx.stroke();
  cy += 22;
  const sel = ui.selected;
  if (sel && sel.side === 'player') {
    text(ctx, `${sel.name} — ${sel.build}`, x + 16, cy, 16, INK, 'left', 900);
    cy += 21;
    text(ctx, `HP ${sel.hp}/${sel.maxHp} · ATK ${sel.atk} · MOVE ${sel.move} · RANGE ${sel.range}`, x + 16, cy, 14, '#40506a', 'left', 700);
    cy += 19;
    cy = wrap(ctx, sel.cls.blurb, x + 16, cy, w - 32, 13.5, '#5d6d7e') + 8;
    const markedBy = livingFoes(battle).filter((f) => f.mark && f.mark.targetId === sel.id);
    if (markedBy.length) {
      cy = wrap(ctx, `MARKED BY ${markedBy.map((f) => f.name).join(', ')}`, x + 16, cy + 6, w - 32, 13.5, RED, 17, 900) + 12;
      cy = wrap(ctx, `Counter: ${markedBy[0].role.counter}. Kill, shove or stun the marker, move ${sel.name} out of reach, or GUARD to halve NEXT.`,
        x + 16, cy, w - 32, 13.5, '#7a5410') + 6;
    }
  } else if (sel && sel.side === 'enemy') {
    text(ctx, sel.name, x + 16, cy, 16, INK, 'left', 900);
    cy += 21;
    text(ctx, `HP ${sel.hp}/${sel.maxHp} · NEXT ${sel.next} · THEN ${sel.then} · RANGE ${sel.range}`, x + 16, cy, 14, '#40506a', 'left', 700);
    cy += 19;
    cy = wrap(ctx, `Counter printed on its target: ${sel.role.counter}.`, x + 16, cy, w - 32, 13.5, '#5d6d7e') + 8;
  } else {
    text(ctx, 'YOUR SQUAD', x + 16, cy, 13, '#2c4a7c', 'left', 900);
    cy += 8;
    for (const u of livingUnits(battle)) {
      cy += 20;
      ctx.fillStyle = `hsl(${u.cls.hue} 55% 48%)`;
      ctx.beginPath(); ctx.arc(x + 24, cy, 7, 0, Math.PI * 2); ctx.fill();
      const marks = livingFoes(battle).filter((f) => f.mark && f.mark.targetId === u.id).length;
      text(ctx, `${u.name} ${u.cls.name}  HP ${u.hp}/${u.maxHp}${marks ? `  ⚑${marks}` : ''}${u.acted ? '  DONE' : ''}`,
        x + 38, cy, 13.5, u.acted ? '#7a8794' : INK, 'left', 700);
    }
    cy += 24;
    cy = wrap(ctx, 'Click a unit, then a tile to move or a foe to strike. GUARD halves NEXT. Break every chain you can, then END TURN.',
      x + 16, cy, w - 32, 13.5, '#5d6d7e') + 6;
  }
  // buttons
  const by = BY + GRID_H * TILE + 64 - 58;
  const fc = forecast(battle);
  ctx.fillStyle = RED;
  rr(ctx, x + 14, by, w - 28, 44, 10); ctx.fill();
  text(ctx, `END TURN — ${fc.chainsLanding} LAND · TAKE ${fc.totalTaken}`, x + w / 2, by + 22, 16, '#ffffff', 'center', 900);
  ui.endTurnBtn = { x: x + 14, y: by, w: w - 28, h: 44 };
  ui.guardBtn = { x: x + 14, y: by - 50, w: (w - 36) / 2, h: 40 };
  ui.codexBtn = { x: x + 22 + (w - 36) / 2, y: by - 50, w: (w - 36) / 2, h: 40 };
  ctx.fillStyle = '#2c4a7c';
  rr(ctx, ui.guardBtn.x, ui.guardBtn.y, ui.guardBtn.w, 40, 9); ctx.fill();
  text(ctx, 'GUARD', ui.guardBtn.x + ui.guardBtn.w / 2, ui.guardBtn.y + 20, 15, '#ffffff', 'center', 900);
  ctx.fillStyle = '#5d6d7e';
  rr(ctx, ui.codexBtn.x, ui.codexBtn.y, ui.codexBtn.w, 40, 9); ctx.fill();
  text(ctx, 'CODEX (C)', ui.codexBtn.x + ui.codexBtn.w / 2, ui.codexBtn.y + 20, 15, '#ffffff', 'center', 900);
}

export function drawBattle(ctx, camp, battle, ui) {
  sky(ctx);
  banner(ctx, camp, battle);
  drawTerrain(ctx, battle);
  // move highlights
  if (ui.selected && ui.selected.side === 'player' && !ui.selected.moved && !ui.selected.acted) {
    ctx.fillStyle = 'rgba(255,209,102,0.45)';
    for (const [tx, ty] of reachTiles(battle, ui.selected)) {
      const [px, py] = tileXY(tx, ty);
      rr(ctx, px + 5, py + 5, TILE - 10, TILE - 10, 8); ctx.fill();
    }
    const [sx, sy] = center(ui.selected);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(sx, sy + 30, 32, 12, 0, 0, Math.PI * 2); ctx.stroke();
  }
  drawGate(ctx, battle);
  const actors = [...livingUnits(battle), ...livingFoes(battle)].sort((a, b) => a.y - b.y);
  for (const u of actors) drawFigure(ctx, u, u.side === 'enemy');
  drawIntents(ctx, battle);
  // floating events
  for (const ev of ui.events || []) {
    text(ctx, ev.text, BX + ev.x * TILE + TILE / 2, BY + ev.y * TILE + 16 - (ev.age || 0) * 22,
      17, ev.kind === 'heal' || ev.kind === 'save' ? '#1e7d46' : RED, 'center', 900);
  }
  planStrip(ctx, battle);
  sidePanel(ctx, battle, ui);
  if (battle.over) {
    ctx.fillStyle = 'rgba(20,28,44,0.55)';
    ctx.fillRect(BX, BY, GRID_W * TILE, GRID_H * TILE);
    text(ctx, battle.won ? 'BATTLE WON — CHAINS BROKEN' : 'BATTLE LOST',
      BX + GRID_W * TILE / 2, BY + GRID_H * TILE / 2 - 16, 40, '#ffd166', 'center', 900);
    text(ctx, battle.won ? `+${battle.spec.result.gold} gold · click to claim your reward` : 'The chain held. Click to see the ledger.',
      BX + GRID_W * TILE / 2, BY + GRID_H * TILE / 2 + 24, 19, '#ffffff', 'center', 700);
  }
  countStrip(ctx);
}

export function drawAtlas(ctx, camp) {
  sky(ctx);
  banner(ctx, camp, null);
  text(ctx, 'THE CAMPAIGN ATLAS', 40, 104, 34, INK, 'left', 900);
  text(ctx, `${COUNTS.maps} MAPS · ${REGIONS.length} REGIONS × ${LAYOUTS.length} LAYOUTS · ${COUNTS.battles} BATTLES A RUN`,
    40, 136, 19, '#40506a', 'left', 800);
  // giant numbers row
  const stats = [
    [String(COUNTS.builds), 'UNIT BUILDS'],
    [String(COUNTS.foes), 'FOE TYPES'],
    [String(COUNTS.maps), 'MAPS'],
    [String(COUNTS.charms), 'CHARMS'],
    [String(COUNTS.factions), 'FACTIONS'],
    [String(COUNTS.aimRules), 'AIM RULES'],
  ];
  stats.forEach(([n, label], i) => {
    const x = 40 + i * 202;
    ctx.fillStyle = 'rgba(253,246,227,0.95)';
    rr(ctx, x, 158, 186, 104, 12); ctx.fill();
    ctx.strokeStyle = '#c9b896'; ctx.lineWidth = 2;
    rr(ctx, x, 158, 186, 104, 12); ctx.stroke();
    text(ctx, n, x + 93, 198, 52, '#2c4a7c', 'center', 900);
    text(ctx, label, x + 93, 238, 15, '#5d6d7e', 'center', 800);
  });
  // region rows: 12 regions x 4 layouts, campaign path highlighted
  REGIONS.forEach((region, i) => {
    const y = 292 + i * 37;
    const spec = camp.battles[i];
    const done = spec.result && spec.result.won;
    const current = i === camp.battleIndex && !camp.over;
    text(ctx, `${i + 1}. ${region}`, 40, y, 16.5, current ? RED : INK, 'left', current ? 900 : 700);
    LAYOUTS.forEach((layout, j) => {
      const x = 330 + j * 168;
      const isPath = j === i % LAYOUTS.length;
      ctx.fillStyle = isPath ? (done ? '#7bc96f' : current ? '#ffd166' : '#a8d8ea') : 'rgba(255,255,255,0.55)';
      rr(ctx, x, y - 14, 156, 28, 7); ctx.fill();
      if (isPath) { ctx.strokeStyle = INK; ctx.lineWidth = 1.8; rr(ctx, x, y - 14, 156, 28, 7); ctx.stroke(); }
      text(ctx, `${layout}${isPath ? (done ? ' ✓' : current ? ' ◀ YOU' : '') : ''}`,
        x + 78, y, 13.5, INK, 'center', isPath ? 900 : 600);
    });
    const f = spec.faction;
    ctx.fillStyle = `hsl(${f.hue} 55% 42%)`;
    ctx.beginPath(); ctx.arc(1032, y, 8, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${f.name} · ${spec.foeCount} foes${spec.boss ? ' · CHAMPION' : ''}`, 1048, y, 14, '#40506a', 'left', 700);
  });
  const next = camp.battles[Math.min(camp.battleIndex, 11)];
  text(ctx, camp.over ? 'CAMPAIGN COMPLETE' : `NEXT: ${next.mapName.toUpperCase()} — ${next.faction.name} marks ${next.faction.aim === 'gate' ? 'the gate' : `your ${next.faction.aim}`}`,
    W / 2, 748, 18, RED, 'center', 900);
  countStrip(ctx);
}

export function drawCodex(ctx, camp) {
  sky(ctx);
  banner(ctx, camp, null);
  text(ctx, 'CODEX — EVERY BUILD, EVERY FOE', 40, 102, 32, INK, 'left', 900);
  text(ctx, `${COUNTS.builds} UNIT BUILDS = ${CLASSES.length} CLASSES × ${ARMS.length} ARMS × ${TRAITS.length} TRAITS · ${COUNTS.foes} FOE TYPES = ${FACTIONS.length} FACTIONS × ${ROLES.length} ROLES`,
    40, 132, 17.5, '#40506a', 'left', 800);
  // builds grid: classes rows x arms cols
  const gx = 40, gy = 150, cw = 128, ch = 42;
  ARMS.forEach((arm, j) => {
    text(ctx, arm.name.toUpperCase(), gx + 108 + j * cw + cw / 2, gy, 13.5, '#2c4a7c', 'center', 900);
    text(ctx, arm.note, gx + 108 + j * cw + cw / 2, gy + 16, 11, '#5d6d7e', 'center', 600);
  });
  CLASSES.forEach((cls, i) => {
    const y = gy + 34 + i * ch;
    ctx.fillStyle = `hsl(${cls.hue} 55% 48%)`;
    rr(ctx, gx, y, 100, ch - 6, 7); ctx.fill();
    text(ctx, cls.name, gx + 50, y + (ch - 6) / 2 - 8, 14.5, '#ffffff', 'center', 900);
    text(ctx, `HP ${cls.hp} ATK ${cls.atk}`, gx + 50, y + (ch - 6) / 2 + 10, 11, '#eaf2ff', 'center', 700);
    ARMS.forEach((arm, j) => {
      const x = gx + 108 + j * cw;
      ctx.fillStyle = 'rgba(253,246,227,0.95)';
      rr(ctx, x, y, cw - 8, ch - 6, 7); ctx.fill();
      ctx.strokeStyle = '#d8c9a3'; ctx.lineWidth = 1.4;
      rr(ctx, x, y, cw - 8, ch - 6, 7); ctx.stroke();
      text(ctx, `${cls.name} of the ${arm.name}`, x + (cw - 8) / 2, y + 13, 12, INK, 'center', 800);
      text(ctx, `atk ${cls.atk + arm.dmg} · rng ${Math.max(arm.range, cls.id === 'archer' ? 4 : 1)} · ×${TRAITS.length} traits`,
        x + (cw - 8) / 2, y + 28, 11, '#5d6d7e', 'center', 600);
    });
  });
  let cy = gy + 34 + CLASSES.length * ch + 16;
  text(ctx, 'TRAITS (×5 ON EVERY BUILD):', gx, cy, 14, '#2c4a7c', 'left', 900);
  text(ctx, TRAITS.map((t) => `${t.name} ${t.note}`).join('   ·   '), gx + 262, cy, 14, INK, 'left', 700);
  cy += 30;
  // foe types strip
  text(ctx, 'FOE ROLES — COUNTER PRINTED ON THE MARKED UNIT:', gx, cy, 14, RED, 'left', 900);
  cy += 10;
  ROLES.forEach((role, i) => {
    const x = gx + (i % 5) * 242;
    const y = cy + Math.floor(i / 5) * 52;
    ctx.fillStyle = 'rgba(255,243,220,0.97)';
    rr(ctx, x, y, 232, 44, 8); ctx.fill();
    ctx.strokeStyle = '#e0b4a0'; ctx.lineWidth = 1.4;
    rr(ctx, x, y, 232, 44, 8); ctx.stroke();
    text(ctx, `${role.name}  HP ${role.hp}`, x + 12, y + 14, 13.5, INK, 'left', 900);
    text(ctx, `NEXT ${role.next} THEN ${role.then} · ${role.counter}`, x + 12, y + 31, 11.5, '#7a3b2e', 'left', 700);
  });
  cy += 2 * 52 + 22;
  text(ctx, 'AIM RULES — HOW EACH FACTION CHOOSES ITS MARK:', gx, cy, 14, '#2c4a7c', 'left', 900);
  cy += 22;
  AIM_RULES.forEach((rule, i) => {
    const x = gx + (i % 4) * 302;
    const y = cy + Math.floor(i / 4) * 24;
    text(ctx, `${rule.id.toUpperCase()}: ${rule.text}`, x, y, 12.5, '#40506a', 'left', 600);
  });
  countStrip(ctx);
}

export function drawReward(ctx, camp, choices, ui) {
  sky(ctx);
  banner(ctx, camp, null);
  const spec = camp.battles[camp.battleIndex];
  text(ctx, `SPOILS OF ${spec.mapName.toUpperCase()}`, W / 2, 116, 36, INK, 'center', 900);
  text(ctx, `Gold ${camp.gold} — pick ONE. Every price is a tradeoff: the two you refuse are gone.`,
    W / 2, 150, 18, '#40506a', 'center', 700);
  ui.rewardCards = choices.map((choice, i) => {
    const x = 90 + i * 380, y = 196, w = 340, h = 400;
    const afford = camp.gold >= choice.price;
    ctx.fillStyle = afford ? 'rgba(253,246,227,0.98)' : 'rgba(230,228,220,0.9)';
    rr(ctx, x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = afford ? GOLD : '#b8b2a4'; ctx.lineWidth = 3;
    rr(ctx, x, y, w, h, 16); ctx.stroke();
    const kindLabel = choice.kind === 'recruit' ? 'RECRUIT' : choice.kind === 'charm' ? 'CHARM' : 'MEND';
    ctx.fillStyle = '#2c4a7c';
    rr(ctx, x + 24, y + 24, 110, 30, 8); ctx.fill();
    text(ctx, kindLabel, x + 79, y + 39, 15, '#ffffff', 'center', 900);
    text(ctx, `${choice.price} GOLD`, x + w - 24, y + 39, 19, afford ? '#7a5410' : RED, 'right', 900);
    wrap(ctx, choice.title, x + 24, y + 92, w - 48, 24, INK, 30, 900);
    wrap(ctx, choice.note, x + 24, y + 196, w - 48, 17, '#40506a', 24, 600);
    if (choice.kind === 'recruit') {
      const fake = {
        side: 'player', name: 'New blood', cls: choice.cls, arm: choice.arm, trait: choice.trait,
        x: 0, y: 0, hp: choice.cls.hp + choice.trait.hp, maxHp: choice.cls.hp + choice.trait.hp,
        guarding: false, acted: false,
      };
      const savedBX = BX, savedBY = BY;
      // draw figure by temporarily offsetting via transform
      ctx.save();
      ctx.translate(x + w / 2 - (BX + TILE / 2), y + 300 - (BY + TILE / 2));
      ctx.scale(1.5, 1.5);
      drawFigure(ctx, fake, false);
      ctx.restore();
      void savedBX; void savedBY;
    }
    ctx.fillStyle = afford ? RED : '#9aa5b1';
    rr(ctx, x + 24, y + h - 64, w - 48, 44, 10); ctx.fill();
    text(ctx, afford ? `TAKE IT — ${choice.price} GOLD` : 'NOT ENOUGH GOLD',
      x + w / 2, y + h - 42, 17, '#ffffff', 'center', 900);
    return { x, y, w, h, choice };
  });
  text(ctx, `Squad ${camp.squad.filter((u) => u.alive).length} standing · charms ${camp.charms.length} · chains broken ${camp.chainsBroken} · next: ${camp.battles[Math.min(camp.battleIndex + 1, 11)].mapName}`,
    W / 2, 648, 17, '#40506a', 'center', 700);
  countStrip(ctx);
}

export function drawEnd(ctx, camp) {
  sky(ctx);
  banner(ctx, camp, null);
  const grade = gradeFor(camp);
  text(ctx, camp.won ? 'THE LAST CHAIN BREAKS — CAMPAIGN WON' : 'THE CHAIN HELD — CAMPAIGN LOST',
    40, 108, 36, INK, 'left', 900);
  // grade medallion
  const mx = 1160, my = 150;
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(mx, my, 62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f7d774';
  ctx.beginPath(); ctx.arc(mx, my, 50, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'GRADE', mx, my - 26, 15, '#7a5410', 'center', 900);
  text(ctx, grade, mx, my + 12, 56, '#5d3f08', 'center', 900);
  text(ctx, `SCORE ${camp.score.toLocaleString('en-US')}`, 40, 152, 40, '#2c4a7c', 'left', 900);
  const wins = camp.battles.filter((b) => b.result && b.result.won).length;
  text(ctx, `${wins}/${COUNTS.battles} battles won · ${camp.kills} foes felled · ${camp.chainsBroken} chains broken · ${camp.chainsLanded} landed · ${camp.turns} turns`,
    40, 188, 18, '#40506a', 'left', 700);
  // ledger table
  const tx = 40, ty = 222, tw = 820;
  ctx.fillStyle = 'rgba(253,246,227,0.97)';
  rr(ctx, tx, ty, tw, 470, 12); ctx.fill();
  ctx.strokeStyle = '#c9b896'; ctx.lineWidth = 2;
  rr(ctx, tx, ty, tw, 470, 12); ctx.stroke();
  const cols = [['#', 44], ['MAP', 268], ['FACTION', 168], ['TURNS', 72], ['KILLS', 64], ['BROKEN', 92], ['GATE', 56]];
  let cx = tx + 18;
  for (const [label, w] of cols) {
    text(ctx, label, cx, ty + 24, 13.5, '#5d6d7e', 'left', 900);
    cx += w;
  }
  camp.battles.forEach((b, i) => {
    const y = ty + 56 + i * 34;
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(44,74,124,0.07)';
      ctx.fillRect(tx + 8, y - 15, tw - 16, 30);
    }
    const r = b.result;
    cx = tx + 18;
    const vals = [
      String(i + 1), b.mapName, b.faction.name,
      r ? String(r.turns) : '—', r ? String(r.kills) : '—',
      r ? `${r.broken}/${r.broken + r.landed}` : '—',
      r ? String(r.gateHp) : '—',
    ];
    vals.forEach((v, j) => {
      text(ctx, v, cx, y, 15, r && !r.won ? RED : INK, 'left', j === 1 ? 800 : 700);
      cx += cols[j][1];
    });
    if (r) text(ctx, r.won ? 'WON' : 'LOST', tx + tw - 34, y, 13.5, r.won ? '#1e7d46' : RED, 'center', 900);
  });
  // right column: fallen + squad + charms
  const rx = 892, rw = W - rx - 40;
  ctx.fillStyle = 'rgba(253,246,227,0.97)';
  rr(ctx, rx, ty, rw, 470, 12); ctx.fill();
  ctx.strokeStyle = '#c9b896';
  rr(ctx, rx, ty, rw, 470, 12); ctx.stroke();
  let cy = ty + 28;
  text(ctx, 'THE FALLEN', rx + 18, cy, 15, RED, 'left', 900);
  cy += 24;
  if (camp.fallen.length) {
    for (const name of camp.fallen) {
      text(ctx, `✝ ${name}`, rx + 18, cy, 15.5, INK, 'left', 700);
      cy += 22;
    }
  } else {
    text(ctx, 'Nobody. Every chain that mattered broke.', rx + 18, cy, 14.5, '#40506a', 'left', 600);
    cy += 22;
  }
  cy += 12;
  text(ctx, 'STILL STANDING', rx + 18, cy, 15, '#2c4a7c', 'left', 900);
  cy += 24;
  for (const u of camp.squad.filter((s) => s.alive)) {
    text(ctx, `${u.name} · ${u.cls.name}  HP ${u.hp}/${u.maxHp}  ⚔${u.kills}`, rx + 18, cy, 14.5, INK, 'left', 700);
    cy += 22;
  }
  cy += 12;
  text(ctx, `CHARMS CARRIED (${camp.charms.length})`, rx + 18, cy, 15, '#7a5410', 'left', 900);
  cy += 24;
  if (camp.charms.length) {
    for (const c of camp.charms) {
      text(ctx, `${c.name} ${'I'.repeat(c.tier)}`, rx + 18, cy, 14.5, INK, 'left', 700);
      cy += 22;
    }
  } else {
    text(ctx, 'None — gold went to recruits.', rx + 18, cy, 14.5, '#40506a', 'left', 600);
  }
  text(ctx, 'Click to play again — new seed, same chains.', W / 2, 736, 17, '#40506a', 'center', 700);
  countStrip(ctx);
}

export function drawTitle(ctx, camp) {
  sky(ctx);
  banner(ctx, camp, null);
  text(ctx, 'CHAINMARK', W / 2, 210, 92, '#1d3557', 'center', 900);
  text(ctx, 'Every enemy marks one of your units — NEXT the strike, THEN the follow-up.',
    W / 2, 282, 26, INK, 'center', 800);
  text(ctx, 'The counter is printed on the marked unit. Break the chain or bleed.',
    W / 2, 320, 22, '#40506a', 'center', 700);
  const lines = [
    `${COUNTS.battles} battles across ${COUNTS.maps} maps · ${COUNTS.builds} unit builds · ${COUNTS.foes} foe types`,
    'Click a unit to move and strike. GUARD halves NEXT. Shove, stun, pin and hex break chains.',
    'The PLAN strip forecasts the enemy phase exactly — trust it, then beat it.',
  ];
  lines.forEach((l, i) => text(ctx, l, W / 2, 392 + i * 36, 19, '#40506a', 'center', 600));
  ctx.fillStyle = RED;
  rr(ctx, W / 2 - 170, 540, 340, 64, 14); ctx.fill();
  text(ctx, 'START CAMPAIGN', W / 2, 572, 26, '#ffffff', 'center', 900);
  text(ctx, 'C = codex · M = atlas · E = end turn', W / 2, 648, 16, '#5d6d7e', 'center', 600);
  countStrip(ctx);
}

export { tileXY, TILE, BX, BY };
