// CHAINMARK — combinatorial content tables.
//
// Everything the count strip claims is generated from these tables, so the
// numbers on screen are honest: 8 classes x 6 arms x 5 traits = 240 unit
// builds, 6 factions x 9 roles = 54 foe types, 12 regions x 4 layouts = 48
// maps, 12 charm effects x 3 tiers = 36 charms, 8 aim rules.

export const CLASSES = [
  { id: 'blade',  name: 'Blade',  hp: 30, move: 4, atk: 9,  guard: 2, hue: 210, verb: 'cuts',    blurb: 'Front-line duelist. Counter: +3 vs marked foes.' },
  { id: 'shield', name: 'Shield', hp: 42, move: 3, atk: 6,  guard: 6, hue: 150, verb: 'holds',   blurb: 'Wall with legs. Adjacent allies take -3 from chains.' },
  { id: 'archer', name: 'Archer', hp: 24, move: 4, atk: 8,  guard: 0, hue: 95,  verb: 'shoots',  blurb: 'Range 4. Counter: pins a marker, chain halved.' },
  { id: 'lancer', name: 'Lancer', hp: 32, move: 5, atk: 8,  guard: 2, hue: 35,  verb: 'charges', blurb: 'Shoves on hit. Shoving a marker breaks its chain.' },
  { id: 'mender', name: 'Mender', hp: 26, move: 4, atk: 4,  guard: 1, hue: 320, verb: 'mends',   blurb: 'Heals 9. Enemies aim at her first — guard her.' },
  { id: 'hexer',  name: 'Hexer',  hp: 25, move: 4, atk: 7,  guard: 0, hue: 265, verb: 'hexes',   blurb: 'Range 3. Hexed markers deal half NEXT damage.' },
  { id: 'runner', name: 'Runner', hp: 26, move: 6, atk: 7,  guard: 1, hue: 15,  verb: 'darts',   blurb: 'Move 6. Moving a marked Runner breaks its chain.' },
  { id: 'warden', name: 'Warden', hp: 36, move: 3, atk: 7,  guard: 4, hue: 185, verb: 'wards',   blurb: 'Aura: marked allies in 2 tiles take -4 THEN.' },
];

export const ARMS = [
  { id: 'sword',  name: 'Sword',  range: 1, dmg: 2,  note: '+2 dmg' },
  { id: 'spear',  name: 'Spear',  range: 2, dmg: 0,  note: 'reach 2' },
  { id: 'bow',    name: 'Bow',    range: 4, dmg: -1, note: 'range 4' },
  { id: 'mace',   name: 'Mace',   range: 1, dmg: 1,  note: 'stuns 25%' },
  { id: 'staff',  name: 'Staff',  range: 3, dmg: -1, note: 'range 3, hex' },
  { id: 'dagger', name: 'Dagger', range: 1, dmg: 0,  note: '+4 vs marked' },
];

export const TRAITS = [
  { id: 'swift',  name: 'Swift',  note: '+1 move',        move: 1, hp: 0, atk: 0 },
  { id: 'sturdy', name: 'Sturdy', note: '+6 HP',          move: 0, hp: 6, atk: 0 },
  { id: 'keen',   name: 'Keen',   note: '+2 atk',         move: 0, hp: 0, atk: 2 },
  { id: 'bold',   name: 'Bold',   note: '+1 atk, -3 HP',  move: 0, hp: -3, atk: 1 },
  { id: 'calm',   name: 'Calm',   note: 'chain dmg -2',   move: 0, hp: 0, atk: 0 },
];

export const FACTIONS = [
  { id: 'ashen',   name: 'Ashen Horde',  hue: 18,  aim: 'weakest',   motto: 'They smell the wounded.' },
  { id: 'thorn',   name: 'Thorn Court',  hue: 130, aim: 'healer',    motto: 'Kill the mender first.' },
  { id: 'drowned', name: 'Drowned Pact', hue: 205, aim: 'nearest',   motto: 'The tide takes the closest.' },
  { id: 'iron',    name: 'Iron Choir',   hue: 45,  aim: 'gate',      motto: 'Break the gate, break the town.' },
  { id: 'gloam',   name: 'Gloam Pack',   hue: 275, aim: 'isolated',  motto: 'Alone is already dead.' },
  { id: 'sunken',  name: 'Sunken Court', hue: 175, aim: 'strongest', motto: 'Topple the tallest first.' },
];

export const ROLES = [
  { id: 'brute',      name: 'Brute',      hp: 26, move: 3, next: 7,  then: 4,  range: 1, counter: 'GUARD halves NEXT' },
  { id: 'skirmisher', name: 'Skirmisher', hp: 16, move: 5, next: 4,  then: 4,  range: 1, counter: 'MOVE breaks chain' },
  { id: 'archer',     name: 'Archer',     hp: 15, move: 2, next: 5,  then: 3,  range: 4, counter: 'COVER: -4 NEXT' },
  { id: 'hexer',      name: 'Hexer',      hp: 16, move: 2, next: 3,  then: 6,  range: 3, counter: 'KILL before THEN' },
  { id: 'bulwark',    name: 'Bulwark',    hp: 36, move: 2, next: 5,  then: 5,  range: 1, counter: 'SHOVE breaks chain' },
  { id: 'sapper',     name: 'Sapper',     hp: 18, move: 3, next: 2,  then: 8, range: 1, counter: 'STUN stops THEN' },
  { id: 'stalker',    name: 'Stalker',    hp: 17, move: 6, next: 5,  then: 2,  range: 1, counter: 'STAY ADJACENT to ally' },
  { id: 'caller',     name: 'Caller',     hp: 20, move: 2, next: 2,  then: 0,  range: 3, counter: 'KILL: +2 to all chains' },
  { id: 'champion',   name: 'Champion',   hp: 48, move: 3, next: 9,  then: 7,  range: 1, counter: 'BREAK both or bleed' },
];

export const REGIONS = [
  'Ember Ford', 'Thornmere', 'Drowned Steps', 'Ironfields', 'Gloam Hollow',
  'Sunken Causeway', 'Ashen Flats', 'Briar Gate', 'Tidewall', 'Choir Steps',
  'Packwood', 'The Last Causeway',
];

export const LAYOUTS = ['Crossing', 'Bastion', 'Ambush', 'Last Stand'];

export const CHARM_EFFECTS = [
  { id: 'ward',    name: 'Ward Charm',    note: 'marked units take -2 chain dmg' },
  { id: 'boots',   name: 'March Boots',   note: 'squad +1 move on turn 1' },
  { id: 'lens',    name: 'Aim Lens',      note: 'archers +1 range' },
  { id: 'heart',   name: 'Second Heart',  note: 'first fall each battle is survived at 1 HP' },
  { id: 'bell',    name: 'Breaker Bell',  note: 'breaking a chain heals the target 3' },
  { id: 'thorn',   name: 'Thorn Sigil',   note: 'markers take 2 when their chain lands' },
  { id: 'banner',  name: 'War Banner',    note: '+1 atk while no ally is marked' },
  { id: 'vial',    name: 'Mender Vial',   note: 'heals +4' },
  { id: 'chain',   name: 'Iron Chain',    note: 'shoves push 2 tiles' },
  { id: 'eye',     name: 'Warden Eye',    note: 'see THEN damage exact (already shown)' },
  { id: 'drum',    name: 'War Drum',      note: 'turn 1: squad +2 atk' },
  { id: 'coin',    name: 'Mercenary Coin', note: '+30% gold from battles' },
];

export const AIM_RULES = [
  { id: 'weakest',   text: 'marks the lowest-HP unit it can reach' },
  { id: 'healer',    text: 'marks your Mender before anyone else' },
  { id: 'nearest',   text: 'marks the closest unit, always' },
  { id: 'gate',      text: 'marks the gate; units only if blocking' },
  { id: 'isolated',  text: 'marks units with no adjacent ally' },
  { id: 'strongest', text: 'marks your highest-atk unit' },
  { id: 'marked',    text: 'piles onto an already-marked unit' },
  { id: 'fresh',     text: 'never marks the same unit twice running' },
];

export const NAMES = [
  'Bryn', 'Sella', 'Odo', 'Maren', 'Tomas', 'Ilsa', 'Rurik', 'Petra',
  'Haldor', 'Wren', 'Cato', 'Liva', 'Emric', 'Sanna', 'Viggo', 'Alma',
  'Sten', 'Runa', 'Otto', 'Freya', 'Baldur', 'Inga', 'Caspar', 'Mira',
];

export const COUNTS = {
  builds: CLASSES.length * ARMS.length * TRAITS.length,       // 240
  foes: FACTIONS.length * ROLES.length,                        // 54
  maps: REGIONS.length * LAYOUTS.length,                       // 48
  charms: CHARM_EFFECTS.length * 3,                            // 36
  factions: FACTIONS.length,                                   // 6
  battles: 12,
  aimRules: AIM_RULES.length,                                  // 8
};

export function buildName(cls, arm, trait) {
  return `${trait.name} ${cls.name} of the ${arm.name}`;
}

export function foeName(faction, role) {
  return `${faction.name.split(' ')[0]} ${role.name}`;
}
