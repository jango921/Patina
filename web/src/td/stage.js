// Republic Defender: stages, turrets, droids and waves.
//
// From the original files: the stages and their order (stage map in MiniGameFlowStageSelect.swf), ground, scenery, slots (assets/td/), which turrets, droids, specials and
// power-ups there were, their models, pictures and sounds, five ranks per turret with their base colours, and - from the names of the recorded lines
// (DX_Cody_TD_Mustafar2_AA_Intro, DX_Cody_TD_Felucia2_Spider_Intro ...) - on which stage most of them first show up.
// From a recording of the original's first stage (youtube.com/watch?v=hn0niPT0SNg), read off frame by frame: everything about that stage (energy, lives, waves to the
// second, formations, camera, who says what when), the prices of Blaster Turret and Particle Beam and of the Blaster's first upgrade, what probe, battle, assault, super
// droids and commanders pay and how fast they walk, the Blaster's range and rhythm, the score (five points per energy received), and that waves do not wait for each other.
// From recordings of the other stages (youtube.com/watch?v=xogYSzBdAKk for the second, PMSKaNXGQVQ for all): their names, descriptions, energy, number of waves, cameras and
// landers, which ground belongs to which stage, and the second stage's waves and script. From cwa.fandom.com/wiki/Republic_Defender: the turrets' prices rank by rank.
// Every other number (price, damage, range, health, energy, waves of the later stages) was kept by the server and is OURS, marked with "ours";
// tools/sim-td.mjs checks that they make a playable game.
// One unit is a metre.

// ---- turrets ---- icon: picture number; ground/air: what it can hit; levels are worked out from the first by RANKS.
// kind: gun, blast (thrown or fired, hits a circle), beam (burns what it holds on to, more and more, and a while longer), and those that only help: income, salvage, boost, slow, stun
const T = (id, key, title, icon, from, o) => ({ id, key, title, icon, from, ground: true, air: false, flight: 90, ...o });
const LIST = [
  T(1, 'BlasterTurret', 'Blaster Turret', 2031, 0, { air: true, cost: [100, 150, 225, 400, 600], damage: 10, burst: 2, rate: 0.79, range: 13.5, bolt: 'Red', sounds: [1075, 1194, 1077], bars: [0.28, 0.6, 0.18], text: 'A basic turret that fires blaster bolts at Droids.' }),
  T(2, 'ThermalGrenadeTurret', 'Thermal Grenade', 2041, 1, { kind: 'blast', cost: 175, damage: 19, rate: 0.55, range: 13, splash: 4, flight: 24, arc: 5, shot: 'ThermalDetonator_Med', hit: 1635, sounds: [1079, 1199, 1200], text: 'Powerful area attack against groups on the ground.' }),
  T(3, 'ParticleBeam', 'Particle Beam', 2038, 0, { kind: 'beam', cost: [175, 250, 375, 650, 1100], damage: 10, rate: 1, range: 13.5, sounds: [1254, 1255, 1256], bars: [0.39, 0.6, 0.18], text: 'Focuses a beam of heat that does more damage the longer it hits a Droid. Droids continue to take damage after being hit for a short time.' }),
  T(4, 'EnergyConverter', 'Energy Converter', 2032, 2, { kind: 'salvage', cost: 125, share: 0.3, range: 12, text: 'The Energy Converter will drain more energy from Droids that are defeated near it. Does not attack!' }),
  T(5, 'RepeatingBlaster', 'Repeating Blaster', 2040, 5, { air: true, cost: [150, 225, 350, 600, 1050], damage: 5, rate: 5, range: 12, bolt: 'Green', sounds: [1544, 1547, 1548], text: 'Very fast fire over a short distance.' }),
  T(6, 'MissileTurret', 'Missile Turret', 2036, 4, { kind: 'blast', ground: false, air: true, cost: [150, 225, 350, 625, 1100], damage: 60, rate: 0.5, range: 20, splash: 3, flight: 30, shot: 'Missile_TD_01', hit: 1635, sounds: [1185, 1201, 1202], text: 'Long range missiles that can only hit flying droids.' }),
  T(7, 'EnergyGenerator', 'Energy Generator', 2033, 6, { kind: 'income', cost: [100, 125, 150, 175, 200], energy: 9, every: 6, range: 4, text: 'Energy Generator will give you free energy every few seconds. Does not attack!' }),
  T(8, 'AntiAir', 'Anti Air Turret', 2029, 7, { kind: 'blast', ground: false, air: true, cost: [200, 300, 450, 825, 1450], damage: 29, rate: 1.4, range: 21, splash: 3, flight: 60, bolt: 'Red', sounds: [1549, 1550, 1551], text: 'Strong against flying droids; cannot fire at the ground.' }),
  T(9, 'MortarCannon', 'Mortar Cannon', 2037, 9, { kind: 'blast', cost: [200, 300, 450, 800, 1250], damage: 68, rate: 0.36, range: 24, splash: 5, flight: 22, arc: 10, shot: 'Missile_TD_01', hit: 1637, sounds: [1556, 1557, 1558], text: 'Shells groups far away.' }),
  T(10, 'PowerSurger', 'Power Surger', 2039, 9, { kind: 'boost', cost: 175, boost: 0.2, range: 9, text: 'Turrets close to it do more damage.' }),
  T(11, 'IonCannon', 'Ion Cannon', 2035, 10, { air: true, cost: 150, damage: 40, rate: 0.6, range: 16, shields: 4, bolt: 'Blue', sounds: [1084, 1195, 1089], text: 'Tears down shields.' }),
  T(12, 'TurbolaserBattery', 'Turbolaser Battery', 2042, 12, { cost: 380, damage: 187, rate: 0.36, range: 22, bolt: 'Thick_Green', sounds: [1085, 1088, 1087], text: 'Massive damage to a single target.' }),
  T(13, 'GravityWellProjector', 'Gravity Generator', 2034, 13, { kind: 'slow', cost: [200, 300, 450, 800, 1250], slow: 0.3, range: 11, text: 'Slows everything that comes near.' }),
  T(14, 'Deactivator', 'Deactivator', 2083, 14, { kind: 'stun', cost: [250, 375, 550, 900, 1650], stun: 1.4, every: 6, range: 11, sounds: [4234, 4235, 4236], text: 'Shuts down the droids around it for a moment.' }),
  T(15, 'Jedi', 'Jedi Knight', 983, 15, { kind: 'saber', cost: 450, damage: 94, rate: 0.6, range: 13, splash: 2.5, flight: 22, shields: 1.5, sounds: [1325, 1325, 1325], text: 'Throws a lightsaber through the ranks of the droids.' }),
  T(16, 'ArcTrooper', 'ARC Troopers', 2030, 16, { air: true, cost: [300, 450, 675, 1200, 2100], damage: 27, rate: 2.2, range: 17, bolt: 'Blue', sounds: [1565, 1565, 1565], text: 'Accurate and quick against any target.' }),
  T(17, 'CryoGrenadeTurret', 'Cryo Grenade Launcher', 2041, 17, { kind: 'blast', cost: 170, damage: 10, rate: 0.6, range: 14, splash: 4, slow: 0.45, slowFor: 2.5, flight: 26, arc: 5, shot: 'ThermalDetonator_Med', hit: 1636, sounds: [1079, 1199, 1200], text: 'Freezes groups of droids for a while.' }),
  T(18, 'IonRepeater', 'Ion Repeater', 2429, 19, { air: true, cost: [175, 250, 375, 600, 1425], damage: 9.4, rate: 5, range: 14, shields: 3, bolt: 'Purple', sounds: [1544, 1547, 1548], text: 'Rapid ion fire, good against shields.' }),
];
export const TOWERS = Object.fromEntries(LIST.map((t) => [t.key, { kind: 'gun', shields: 1, ...t }]));
export const byId = (id) => LIST.find((t) => t.id === Math.floor(id / 10))?.key;      // the HUD knows a turret of a rank by one number: turret * 10 + rank
// ours: what every rank does to the first one's numbers. A turret with one price in the list instead of five has the original's first price, and ranks at the usual shares of it (ours);
// Turbolaser, Jedi and Cryo have no known price at all.
// A new turret does more for its price than a rank, but the places run out.
const RANKS = { cost: [1, 1.45, 2.2, 3.75, 6.4], damage: [1, 1.7, 2.9, 4.8, 8], rate: [1, 1, 1, 1, 1], range: [1, 1.05, 1.1, 1.16, 1.22], effect: [1, 1.3, 1.6, 1.95, 2.4] };
export const BEAM = { grow: 0.4, most: 2.5, after: 3, burn: 0.6 };     // ours: per second on the same droid the beam gains this share, up to that many times; afterwards the droid burns on for so long at this share
export function rankOf(key, rank) {
  const t = TOWERS[key], i = rank - 1, k = (n, by) => (t[n] === undefined ? undefined : t[n] * RANKS[by][i]);
  return { cost: t.cost[i] ?? Math.round(t.cost * RANKS.cost[i] / 25) * 25, damage: k('damage', 'damage') ?? 0, rate: k('rate', 'rate') ?? 0, range: k('range', 'range'), splash: k('splash', 'range') ?? 0, shields: t.shields,
    slow: Math.min(0.75, k('slow', 'effect') ?? 0), slowFor: t.slowFor ?? 0, stun: k('stun', 'effect') ?? 0, share: k('share', 'effect') ?? 0, energy: k('energy', 'damage') ?? 0, boost: k('boost', 'effect') ?? 0, every: t.every ?? 0 };
}
export const topRank = (n) => (n < 6 ? 3 : n < 9 ? 4 : 5);  // the fourth rank came with Mustafar, the fifth with Christophsis
export const RANK_COUNT = 5, SELL = 0.7;                   // ours: what a sold turret gives back
export const modelRank = (rank) => [1, 1, 3, 3, 5][rank - 1];                   // models exist for ranks 1, 3 and 5; the base shows each rank in its own colour

// ---- droids ---- icon: picture number in the wave list; hurts: lives it costs when it gets through; stride: speed at which its steps look right
const D = (title, model, icon, hp, speed, pay, hurts, o = {}) => ({ title, model, icon, hp, speed, pay, hurts, scale: 1, stride: 2.2, height: 2, shield: 0, row: 1, ...o });   // row: how many walk abreast; icons: its pictures for one, two, three ... of them; look: the texture set in its .adr
const most = (kind) => DROIDS[kind].most ?? DROIDS[kind].icons?.length ?? 1;   // droids without counted pictures come one by one
export const DROIDS = {
  battle: D('Battle Droid', 'Char_BattleDroid', 85, 50, 1.95, 10, 1, { stride: 1.95, row: 3, icons: [83, 1414, 1415, 1416, 1417, 1418, 1419] }),
  probe: D('Probe Droid', 'Char_ProbeDroid_TD', 94, 40, 3.1, 10, 1, { stride: 3.1, height: 1.6, row: 1, most: 2, icons: [94, 1448] }),
  assault: D('Assault Battle Droid', 'Char_BattleDroid', 85, 80, 1.95, 13, 1, { stride: 1.95, row: 3, look: 'Assault', icons: [85, 1426, 1427, 1428, 1429, 1430, 1431] }),
  commander: D('Droid Commander', 'Char_BattleDroid', 84, 110, 1.95, 16, 1, { stride: 1.95, row: 3, look: 'Commander', icons: [84, 1420, 1421, 1422, 1423, 1424, 1425] }),
  super: D('Super Battle Droid', 'Char_SuperBattleDroid', 99, 700, 1.5, 22, 1, { stride: 1.5, height: 2.2, row: 2, icons: [1468, 1469, 1701, 1470, 1471, 1472] }),
  commando: D('Commando Droid', 'Char_CommandoDroid', 1432, 130, 3.4, 19, 1, { stride: 3.4, row: 2, icons: [1432, 1432, 1433, 1434, 1435, 1436], tip: 2537 }),
  droideka: D('Droideka', 'Char_Droideka', 87, 180, 3.2, 29, 2, { shield: 180, stride: 4, tip: 3728 }),
  stap: D('STAP', 'Ship_STAPBattleDroid', 96, 100, 4, 17, 1, { row: 2, icons: [96, 1459, 1460, 1461, 1699, 1462], air: true, fly: 3.4, height: 2.4, tip: 3731 }),
  spider: D('Dwarf Spider Droid', 'Char_SpiderDroid', 89, 450, 2.4, 43, 2, { stride: 1.8, height: 2.2, tip: 3730 }),
  hailfire: D('Hailfire Droid Tank', 'Ship_HailfireDroidTank_Combat', 91, 1000, 2.6, 80, 3, { scale: 0.7, height: 4, stride: 3.6, big: true, tip: 3733 }),
  shieldgen: D('Mobile Shield Generator', 'Ship_MobileShieldGenerator', 1446, 850, 1.6, 65, 3, { height: 3.4, big: true, aura: 9, tip: 3729 }),
  vulture: D('Vulture Droid', 'Ship_VultureDroid', 101, 360, 4.6, 50, 2, { air: true, fly: 6, height: 2, tip: 3732 }),
  trifighter: D('Tri-Fighter', 'Ship_TriFighter', 1473, 560, 4.2, 64, 2, { air: true, fly: 6.5, height: 2, tip: 2631 }),
  homing: D('Homing Spider Droid', 'Char_HomingSpiderDroid', 1440, 1600, 1.5, 123, 4, { scale: 0.5, stride: 1.6, height: 4, big: true, tip: 2648 }),
  octuptarra: D('Octuptarra', 'Char_Octuptarra', 1445, 2400, 1.4, 174, 5, { scale: 0.5, stride: 1.6, height: 6, big: true, tip: 3737 }),
  defoliator: D('Defoliator Tank', 'Ship_AATDefoliator', 1438, 1200, 1.8, 138, 4, { height: 2.8, big: true, shield: 800, tip: 3734 }),
  magna: D('MagnaGuard', 'Char_MagnaguardCombined', 84, 900, 2.6, 87, 3, { stride: 2.4, height: 2.4, tip: 2681 }),
  aqua: D('Aqua Droid', 'Char_AquaDroid', 1802, 240, 1.9, 32, 2, { stride: 1.9, height: 2.6, row: 2, icons: [1802, 1803, 1804, 1805, 1806, 1807] }),
  aat: D('Armored Assault Tank', 'Ship_AAT_Combat', 82, 1500, 1.4, 50, 10, { height: 2.8, big: true, boss: true, tip: 1472 }),
};
export const modelOf = (kind) => DROIDS[kind].model + (DROIDS[kind].look ? '_' + DROIDS[kind].look : '');
export const DEATH = 1204, TANK_DEATH = 1637;               // MG_TD_EXPLO_Droid, MG_TD_EXPLO_Tank

// ---- specials ---- one can go into the deck; hurt and wait are ours
export const SPECIALS = [
  { id: 1, title: 'Tank Mine', icon: 985, from: 3, damage: 600, splash: 5, wait: 45, model: 'Char_TankMine', say: 1485, boom: 1640, text: 'A walking mine that blows up beside a droid.' },
  { id: 2, title: 'BARC Speeders', icon: 982, from: 5, damage: 420, splash: 7, wait: 50, model: 'Furniture_Speeder_Barc_01', say: 2475, boom: 1592, text: 'Clone riders strafe the droids.' },
  { id: 3, title: 'Y-wing Bomber', icon: 986, from: 8, damage: 1100, splash: 8, wait: 70, model: 'Ship_YWing_NPC', say: 2481, boom: 1582, text: 'Calls in a bombing run.' },
  { id: 4, title: 'Orbital Strike', icon: 984, from: 11, damage: 2600, splash: 9, wait: 95, model: null, say: 2535, boom: 1113, text: 'Order an orbiting Republic Cruiser to bombard the enemy with Turbolaser fire. Designate target coordinates and hit [SEVERAL] [GROUND] Droids.' },
];

// ---- power-ups ---- droids drop them now and then; the first two work at once, the others go into the bar at the bottom, to be thrown from there
export const POWERUPS = {
  energy: { id: 71, icon: 'icon_td_power_up_energy_64', energy: 75 }, lives: { id: 75, icon: 'icon_td_power_up_lives_64', lives: 2 },
  thermal: { id: 78, title: 'Thermal Detonator', icon: 'icon_td_power_up_thermal_detonator_64', damage: 300, splash: 5, boom: 1635 }, emp: { id: 67, title: 'EMP Grenade', icon: 'icon_td_power_up_emp_grenade_64', damage: 40, splash: 7, stun: 5, boom: 1636 },
  seismic: { id: 1706, title: 'Seismic Charge', icon: 'icon_td_power_up_seismic_charge_64', damage: 650, splash: 8, boom: 4224 },
};

// ---- stages ---- load, tough: how full its waves are and how much its droids can take (ours, set with tools/sim-td.mjs --tough); short: name of its spot on the original map; icon, tile: its original pictures on the start screen and on the map; energy: to start with; music: [intro, loop, boss, end]
const MUSIC = { Maridun: [3185, 1183, 3201, 3193], Felucia: [3186, 3179, 3202, 3194], Mustafar: [3187, 3180, 3203, 3195], Christophsis: [3188, 1146, 3204, 3196], Excis1: [3189, 3181, 3181, 3197], Venator1: [3190, 3182, 3182, 3198],
  Excis2: [3191, 3183, 3183, 3199], Venator2: [3192, 3184, 3205, 3200], Kamino: [4341, 4342, 4343, 4346] };
const S = (short, zone, title, icon, tile, energy, music, say, load, tough, droids, waves, boss = null, taunt = []) => ({ load, tough, short, zone, title, icon, tile, energy, music: MUSIC[music], say, droids, waves, boss, taunt });
export const STAGES = [
  S('td1s1', 'TD_Maridun_1-1', 'Defense of Maridun', 825, 621, 180, 'Maridun', [1504, 0], 7, 1, ['probe', 'battle', 'assault', 'commander', 'super'], 7),
  S('td1s2', 'TD_Maridun_1-2', 'Lok Durd Strikes Back', 826, 622, 375, 'Maridun', [1505, 1477], 1.8, 1, ['battle', 'assault', 'commander', 'super'], 5, 'aat', [1490, 1491]),
  S('td1s3', 'TD_Maridun_1-3', 'Defenders of the Peace', 827, 623, 550, 'Maridun', [1506, 1479], 1.8, 1.88, ['battle', 'assault', 'commander', 'super'], 6, 'defoliator', [1492, 1494]),
  S('td2s1', 'TD_Felucia_3-1', 'Foothold on Felucia', 828, 624, 700, 'Felucia', [2228, 2549], 1.8, 3.44, ['battle', 'super', 'stap', 'commando'], 5, null, [2711, 2712, 2713]),
  S('td2s2', 'TD_Felucia_2-2', 'Canyon Ambush', 829, 625, 700, 'Felucia', [2229, 2559], 1.8, 1.81, ['battle', 'super', 'stap', 'spider'], 6, null, [2716, 2717, 2718]),
  S('td2s3', 'TD_Felucia_2-3', 'Republic Withdrawal', 830, 626, 700, 'Felucia', [2230, 2568], 1.8, 1.07, ['battle', 'super', 'commando', 'stap', 'spider', 'shieldgen'], 6, 'aat', [2721, 2722, 2723]),
  S('td3s1', 'TD_Mustafar_3-1', 'Mustafar Crash Site', 831, 627, 500, 'Mustafar', [2231, 2586], 1.8, 0.99, ['battle', 'super', 'spider', 'hailfire'], 6, null, [2434, 2435, 2436]),
  S('td3s2', 'TD_Mustafar_3-2', 'Prisoners of Mustafar', 832, 628, 800, 'Mustafar', [2232, 2595], 1.8, 0.91, ['battle', 'super', 'stap', 'vulture', 'hailfire'], 6, null, [2437, 2438, 2439]),
  S('td3s3', 'TD_Mustafar_3-3', 'Deception on Mustafar', 833, 629, 700, 'Mustafar', [2233, 2603], 1.8, 0.84, ['super', 'commando', 'vulture', 'spider', 'hailfire', 'shieldgen'], 7, 'aat', [2440, 2441, 2442]),
  S('td4s1', 'TD_Christophsis_4-1', 'Touchdown on Christophsis', 834, 630, 800, 'Christophsis', [2234, 2620], 1.8, 1.22, ['battle', 'super', 'droideka', 'trifighter', 'spider'], 7, null, [2359, 2360, 2361]),
  S('td4s2', 'TD_Christophsis_4-2', 'Refugee Rescue', 835, 631, 700, 'Christophsis', [2235, 2638], 1.8, 1.26, ['super', 'droideka', 'shieldgen', 'trifighter', 'homing'], 7, null, [2362, 2364, 2365]),
  S('td4s3', 'TD_Christophsis_4-3', 'Fork in the Road', 836, 632, 1000, 'Christophsis', [2236, 2652], 1.8, 0.66, ['super', 'droideka', 'vulture', 'homing', 'octuptarra'], 8, 'aat', [2367, 2368, 2369]),
  S('td5s1', 'TD_Excis_5-1', 'Trouble in Deep Space', 837, 633, 600, 'Excis1', [2237, 2667], 1.8, 1.68, ['super', 'droideka', 'spider', 'defoliator', 'vulture'], 8, null, [1785, 1788, 1789]),
  S('td5s2', 'TD_Venerator_5-2', 'Adrift', 838, 634, 700, 'Venator1', [2239, 2742], 1.8, 0.88, ['super', 'commando', 'droideka', 'homing', 'trifighter'], 8, null, [1795, 1796, 1797]),
  S('td5s3', 'TD_Excis_5-3', 'More Trouble in Deep Space', 839, 635, 800, 'Excis2', [2238, 2675], 1.8, 0.80, ['super', 'magna', 'droideka', 'octuptarra', 'vulture'], 12, null, [1791, 1792, 1793]),
  S('td5s4', 'TD_Venerator_5-4', 'Ruins', 840, 636, 700, 'Venator2', [2240, 2691], 1.5, 0.42, ['magna', 'commando', 'droideka', 'homing', 'defoliator', 'trifighter'], 12, 'aat', [1800, 1801, 1802]),
  S('td6s1', 'TD_Kamino_6-1', 'Kamino Invasion', 2110, 2116, 700, 'Kamino', [3334, 3748], 1.8, 0.85, ['aqua', 'super', 'droideka', 'vulture'], 6, null, [3566, 3567, 3778]),
  S('td6s2', 'TD_Kamino_6-2', 'Ocean Assault', 2111, 2117, 700, 'Kamino', [3335, 3751], 1.8, 0.78, ['aqua', 'droideka', 'magna', 'trifighter', 'octuptarra'], 7, null, [3779, 3780, 3781]),
  S('td6s3', 'TD_Kamino_6-3', 'Perfect Storm', 2112, 2118, 800, 'Kamino', [3336, 3754], 1.8, 0.80, ['aqua', 'magna', 'homing', 'defoliator', 'octuptarra', 'trifighter'], 8, 'aat', [3782, 3783, 3784]),
];
// what the start screen says about them, letter by letter
// (the game's own words, not part of this repository: assets/story/td-stages.js, if it is there)
(await import('../../assets/story/td-stages.js').catch(() => ({ default: [] }))).default.forEach((text, i) => { STAGES[i].text = text; });


// ---- the first stage ---- as recorded: every group with the second it sets off after the first turret stands, its droids front row first
const g = (at, kind, n, last = null, lasts = 0, icon) => ({ at, kinds: [...Array(n).fill(kind), ...Array(lasts).fill(last)], icon });
export const FIRST_ICONS = [1430, 1421];
const FIRST = [
  [g(0, 'probe', 2), g(8, 'probe', 2), g(16, 'probe', 2)],
  [g(23, 'battle', 3), g(31, 'battle', 3)],
  [g(43, 'battle', 4), g(51, 'battle', 4), g(59, 'battle', 4), g(67, 'battle', 4)],
  [g(79, 'battle', 6), g(86, 'battle', 4), g(93, 'battle', 4), g(100, 'battle', 4)],
  [g(112, 'battle', 6), g(120, 'battle', 6), g(128, 'battle', 6)],
  [g(140, 'battle', 6), g(148, 'battle', 6), g(158, 'battle', 4, 'assault', 2, 1430), g(168, 'battle', 4, 'assault', 2, 1430), g(180, 'battle', 6), g(188, 'battle', 6)],
  [g(203, 'battle', 4, 'commander', 2, 1421), g(215.5, 'super', 1), g(221.5, 'super', 1)],
];
// ---- the second stage ---- the same from its own recording: every picture of the wave bar as it crossed the line. Yellow battle droids are assault droids, red ones commanders.
const SECOND = [
  [g(7, 'battle', 2)],
  [g(17, 'battle', 3), g(23, 'battle', 3), g(29, 'battle', 3), g(37, 'battle', 4), g(43, 'battle', 4), g(49, 'battle', 4)],
  [g(69, 'assault', 2), g(75, 'battle', 5), g(81, 'battle', 5), g(93, 'assault', 2), g(99, 'battle', 5), g(105, 'battle', 5), g(117, 'super', 1), g(129, 'battle', 6), g(135, 'battle', 6), g(141, 'battle', 6),
    g(153, 'assault', 3), g(159, 'battle', 6), g(165, 'battle', 6), g(171, 'assault', 3), g(177, 'battle', 6), g(183, 'battle', 6)],
  [g(203, 'super', 2), g(215, 'battle', 6), g(221, 'battle', 6), g(227, 'battle', 6), g(239, 'commander', 2), g(245, 'battle', 7), g(251, 'battle', 7), g(257, 'battle', 7), g(269, 'commander', 2),
    g(275, 'battle', 7), g(281, 'battle', 7), g(287, 'battle', 7), g(299, 'super', 2), g(311, 'battle', 6), g(317, 'battle', 6), g(323, 'battle', 6)],
  [g(343, 'battle', 7), g(349, 'aat', 1), g(355, 'battle', 6), g(365, 'aat', 1), g(367, 'super', 2)],
];
const RECORDED = [FIRST, SECOND];
// The droid lander they come out of: on these six stages in the recordings, at the start of the way, which begins 20 m before the end of its ramp; set down where the recordings show
// the end of the ramp (the packs place no ship on any stage). Of the landers in the packs it is the one with the arrows of this game on its ramp, and the panels seen in the recordings. at: x and z; its height is the ground's.
const lander = (n, x, z, yaw, y) => { STAGES[n].ship = { model: 'Christophsis_ShipDroid_01', at: [x, z], yaw, ramp: 20, y }; };
lander(0, 256, 235, Math.PI / 2); lander(1, 324.3, 352.3, Math.PI); lander(2, 322.9, 319.8, Math.PI); lander(3, 326.9, 264.9, -Math.PI / 2); lander(5, 188.57, 241.61, Math.PI / 2, 15.9); lander(15, 410, 365, -Math.PI / 2);
// Its script: [when, line, energy that comes with it]. when: a second of the same clock, or what has to happen first ('kills 2', 'beam', 'upgrade'), or 'before' the first turret.
export const SCRIPT = { 0: {
  before: [1454, 1455, 1456, 1457, 1348, 1349], start: 1487,          // welcome and how to build: recorded for this stage, but the video starts after it, so their moment is ours
  lines: [[4, 1345], [12, 1346], ['kills 2', 1347], [86, 1458], [94, 1459], [102, 1460, 300], ['beam', 1461], [130, 2795], [143, 1488], [151, 1466], [167, 1467], ['upgrade', 1468], [208, 1489], [220, 1465]], won: 1464, leak: 1353,
}, 1: {                                                      // here a power-up is explained: 'drop' the first one falls, 'take' it is picked up, 'throw' it is used
  before: [], start: 1490,
  lines: [['drop', 1362], ['drop', 1363], ['take', 1366], ['take', 1364], ['throw', 1365], ['throw', 1367], ['throw', 1368], [100, 1360], [112, 1361], [128, 1491], [202, 1356], [209, 1358], [218, 1359], [344, 1493], [350, 1472], [358, 1473]], won: 1474, leak: 1353,
} };
// How every stage is first seen, worked out from where its building places are in the recordings: [point looked at, side it is seen from (degrees), angle downwards, distance].
// The first is good to half a pixel of a 720p picture, the others to about six.
// Where the arrows on the ground lie, measured the same way: [metres along each way where the green ones begin, metres before its end that the red ones point to]; without an entry at the ends of the way.
export const SIGNS = { 1: [[], 13.8], 2: [[], 1.7], 3: [[], 3.9], 4: [[26.3], 0], 5: [[25.6], 0], 6: [[48.8], -1.7], 7: [[0, 0, 0, 34.6], 0], 8: [[0, 40], 30], 9: [[1.7], 0], 10: [[69], 0], 11: [[45], 36.6], 12: [[], 21.6], 13: [[], 4], 14: [[6.4], 13.3], 15: [[], 11.5], 16: [[26.7], 18.5] };
export const FOV = 47.2, CAMERAS = [
  [[305.5, 0.5, 230.5], 45, 58.03, 68.2],
  [[330.5, -0.31, 306.5], 45, 75, 85.2],
  [[304.6, -1.19, 273], 144.5, 75, 84.5],
  [[274.6, 2.83, 260.4], 135, 75, 84.5],
  [[247, 12.49, 251.5], 225, 75, 82.6],
  [[242.9, 12.49, 253.1], 315, 75, 89.7],
  [[258, 9.49, 250], 144.8, 75, 101.3],
  [[256.7, 12.49, 242.7], 144.1, 75, 86.8],
  [[265.8, 13.49, 241.8], 132.3, 75, 91.6],
  [[-1, 0.49, 56.1], 135, 75, 97.9],
  [[-4.8, 0.49, 47.2], 135, 75, 91.9],
  [[13.3, 0.49, 47.7], 225, 75, 88.1],
  [[271.2, 11.49, 256.5], 45, 75, 84.8],
  [[293.7, 108.49, 128.2], 225, 75, 97],
  [[271.5, 12.49, 248.6], 135, 75, 91.8],
  [[349.8, 54.49, 363.4], 225, 75, 103.4],
  [[255.9, 1.74, 252.6], 225, 75, 80.5],
  [[258.9, 1.75, 272.2], 135, 75, 98.6],
  [[262.1, 0.7, 248.8], 135, 75, 106.2],
];

export const startOf = (n) => ({ energy: STAGES[n].energy, lives: 20 });
export const toughness = (n, wave, tough = STAGES[n].tough) => tough * (RECORDED[n] ? 1 : 1 + wave * 0.03);
export const POINTS = 5;                                     // for every bit of energy received, the start's included
const worth = (kind) => { const d = DROIDS[kind]; return (d.hp + d.shield * 0.8) * (0.6 + d.speed / 5) * (d.air ? 1.25 : 1) * (d.aura ? 1.5 : 1); };
export const iconOf = ({ kinds, icon }) => { const d = DROIDS[kinds.at(-1)]; return icon ?? d.icons?.[kinds.length - 1] ?? d.icon; };
// Every wave is a list of groups { at, kinds, icon }, all on one clock. After the second stage they are ours, except how many there are: its rhythm and formations, half of every wave its foot
// soldiers (battle droids, on Kamino aqua droids), the stage's other droids joining one after the other, weakest first.
export function wavesOf(n) {
  if (RECORDED[n]) return RECORDED[n];
  const s = STAGES[n], base = s.droids.includes('aqua') ? 'aqua' : 'battle', order = s.droids.filter((k) => k !== base).sort((a, b) => worth(a) - worth(b)), list = []; let at = 0;
  for (let w = 0; w < s.waves; w++) {
    const last = w === s.waves - 1, known = order.slice(0, Math.floor((w + 1) * (order.length + 1) / s.waves)), lead = known[(known.length - 1 + (w % 3 === 1 ? known.length - 1 : 0)) % known.length], second = known[w % known.length];
    const budget = 330 * s.load * (1 + w * 0.12), wave = [], pace = Math.max(6, 8 - w * 0.12);
    const groups = (kind, share) => { if (!kind) return []; let c = Math.max(1, Math.round(budget * share / worth(kind))); const size = Math.min(most(kind), 2 + Math.ceil(w / 2)), out = []; while (c > 0 && out.length < 8) { out.push(g(0, kind, Math.min(size, c))); c -= size; } return out; };
    const mix = [groups(base, lead ? 0.5 : 1), groups(lead, 0.35), second === lead ? [] : groups(second, 0.2)];
    while (mix.some((x) => x.length)) for (const x of mix) if (x.length) { wave.push({ ...x.shift(), at }); at += pace; }
    if (last && s.boss) for (let i = 0; i < 1 + (n > 8); i++) { wave.push(g(at, s.boss, 1)); at += 9; }
    at += 4; list.push(wave);
  }
  return list;
}

export const kindsOf = (n) => [...new Set(wavesOf(n).flat().flatMap((x) => x.kinds))];

// ---- voices and effects by number, for the sound table ----
// the start of a recording's name tells who speaks: [name in the speech box, portrait's picture number]
export const SPEAKERS = { CODY: ['Commander Cody', 1172], OBIWAN: ['Obi-Wan Kenobi', 1182], DURD: ['Lok Durd', 1179], VENTRESS: ['Asajj Ventress', 1184], TAMBOR: ['Wat Tambor', 1185], GRIEVOUS: ['General Grievous', 1176], LOATHSOM: ['General Loathsom', 1186], TROOPER: ['Clone Trooper', 1171], GEN_MALE: ['Jedi Knight', 1175] };
export const VOICE = { incoming: [2514, 2515, 2518, 2519, 2520, 2521, 2522, 2523], last: [2524], won: [2512, 2757, 2758, 2759], lost: [2513, 2760, 2761, 2762], cleared: [1464, 1474, 2517], air: 2545, tank: 2546, shield: 2547, fast: 2548, full: 1450 };
export const FX = { deploy: 1095, upgrade: 1097, leak: 1098, spawnPower: 1606, takePower: 1639, choose: 1638, strike: 1111, shieldHit: 1196, coins: 1103, bad: 1106 };
export const soundIds = () => [...new Set([...LIST.flatMap((t) => [...(t.sounds ?? []), t.hit]), ...Object.values(DROIDS).map((d) => d.tip), DEATH, TANK_DEATH, ...SPECIALS.flatMap((s) => [s.say, s.boom]), ...Object.values(POWERUPS).map((p) => p.boom),
  ...STAGES.flatMap((s) => [...s.music, ...s.say, ...s.taunt]), ...Object.values(SCRIPT).flatMap((s) => [...s.before, s.start, ...s.lines.map((l) => l[1]), s.won, s.leak]), ...Object.values(VOICE).flat(), ...Object.values(FX)].filter(Boolean))];
