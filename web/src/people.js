// The people and droids standing around each room. Models, looks and animations are the game's own;
// where the game placed them came from its server.
// Who stands where, which way and doing what is as the open server project Oxide has it (github.com/soir20/oxide), unless it says otherwise below.
import * as THREE from 'three';
import { myTurn } from './slowly.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { applyTextures, loadDDS } from './textures.js';
import { asLabel } from './post.js';
import { actorSounds, audioReady, play } from './audio.js';
import { speaks } from './voices.js';
import { arm3rd } from './looks.js';
import { BLOCK, emptyHall, enact, force, greet, idleAt, join, saysIn, updateCrowd } from './crowd.js';
import { dice, now } from './shared.js';
import { VISITORS } from './visitors.js';
import { TALKS } from './talks.js';
import { fadeFlash, flash } from './roomlight.js';
import { addEffect, bolt, clearBolts, cutTrail } from './effects.js';

const SIT = { fixed: true }, DANCE = { dance: true };
// A place in the game's own measures: [model, x, y, z, facing x, z, more], less the room's origin (tools/rooms.mjs).
const placed = ([ox, oy, oz]) => (name, x, y, z, dx, dz, more) => [name, x - ox, z - oz, x - ox + dx, z - oz + (dx || dz ? dz : 1), y - oy + (more?.fixed ? 0 : 0.6), more];
const zone = placed([136, 10, 380]), hall = placed([1281, 10, 257]), archive = placed([1724, 10, 1694]), shop = placed([-348, 10, 1784]), lounge = placed([-115, 10, 1266]), hangar = placed([193, 10, -191]),
  war = placed([641, 10, 1]), chamber = placed([1480, 70, 906]), club = placed([783, 10, 680]), GUARD = 'CloneGuard', guest = (name, ...at) => club('Guest_' + name, ...at);
const veranda = (name, x, y, z, dx, dz) => [name, z - 1563, 916 - x, z - 1563 + dz, 916 - x - dx, y - 150 + 0.6];   // the Veranda is turned a quarter
// The Republic Outposts are one and the same building, turned differently on each planet. [origin x, floor y, z, the way in x, z]; people stand in it by metres inward and to the right, looking likewise.
// Umbara is as filmed (youtube.com/watch?v=QvhIoO2rzMk): Rex in the gateway, Kix at the medical table, clones at the consoles, a guard at either side of the gate, a clone with a datapad by the AT-RTs.
// Of Carlac only Wolffe is known; his place and his two guards are ours. Felucia and Ryloth had clones, too (Captain Carg, Trooper Parsec, Boss), but nothing shows how they looked: they are left out.
const post = (ox, oy, oz, fx, fz) => (name, i, r, di, dr, more) => { const x = ox + i * fx - r * fz, z = oz + i * fz + r * fx; return [name, x, z, x + di * fx - dr * fz, z + di * fz + dr * fx, oy + 2.6, more]; };
const umbara = post(85, 1, 55, -0.499, -0.866), carlac = post(56, 0, 42, -0.642, -0.767);
// [model, x, z, looks toward x, z, start height for finding the floor, more]
const CAST = {
  // the six shopkeepers first (KEEPERS and voices.js go by place in the list)
  Umbara: [umbara('CaptainRex', 11.4, -4, 1, 0), umbara('Kix', 29.4, -10.9, -1, 0.5), umbara('ConsoleCloneB', 20.4, -10, 0.5, -1), umbara('CloneBare', 21.6, -11.4, 0.5, -1), umbara('ConsoleCloneA', 23.2, -10.4, 0, -1), umbara('ConsoleClone', 19, 11.3, 0, 1), umbara('ConsoleCloneA', 21.5, 11.3, 0, 1),
    umbara('OutpostGuard', -2.5, 9.6, 0, -1), umbara('OutpostGuard', -2.5, -9.6, 0, 1), umbara('HallDataPad', -26, 20.5, 1, -0.5), ...[-9, -14, -19].map((i) => umbara('ATRT', i, 24.5, -0.6, -0.8)), ['Fives', 320.7, 340.2, 319, 338.5, 3]],
  Carlac: [carlac('CommanderWolffe', 11.4, -4, 1, 0), carlac('WolfpackGuard', -2.5, 9.6, 0, -1), carlac('WolfpackGuard', -2.5, -9.6, 0, 1)],
  Veranda: [['ShopDroid', -21.2, -4.9, -21.2, 5, 30.5], ['ShopDroidGold', -7, 1.9, -7, 12], ['ShopDroidRed', -44.2, 23.8, -44.2, 34], ['ShopDroidSilver', -4.4, -4.9, -4.4, 5, 30.5], ['ShopDroidEP216', 18.6, 26, 18.6, 36], ['ShopDroidBlack', -19.2, 1.9, -19.2, 12],
    veranda(GUARD, 917.18, 178.45, 1566.13, 0, -1), veranda(GUARD, 898, 172.45, 1561.6, -1, 0), veranda(GUARD, 917.18, 178.45, 1527.44, 0, 1), veranda(GUARD, 898, 172.45, 1532.5, -1, 0)],
  Hallway: [...[[1316.58, 248.66, -1], [1316.58, 258.17, -1], [1316.58, 270.47, -1], [1316.58, 279.81, -1], [1245.42, 270.47, 1], [1245.42, 279.81, 1], [1245.42, 248.66, 1], [1245.42, 258.17, 1]].map(([x, z, dx]) => hall(GUARD, x, 10.04, z, dx, 0)),
    ...[1310.22, 1300.89, 1261.12, 1251.72].map((x) => hall(GUARD, x, 10.04, 291.12, 0, -1))],
  // Jocasta Nu is not in Oxide's list, but the game has lines of hers made for this room; her spot is our choice
  Archives: [['JocastaNu', 28.4, -3.8, 33, 0], archive(GUARD, 1687, 19, 1700.4, 1, 0), archive(GUARD, 1687, 19, 1687.75, 1, 0), archive(GUARD, 1689.5, 10.04, 1697.82, 1, 0), archive(GUARD, 1689.5, 10.04, 1690.27, 1, 0), archive(GUARD, 1760.18, 18.95, 1701.4, -1, 0), archive(GUARD, 1760.18, 18.95, 1686.67, -1, 0),
    archive('PowerDroid', 1756.5, 18.95, 1682.52, -0.5, 1), archive('LepDroid', 1692.7, 10.04, 1695.35, 1, 0), archive('ArchiveReader', 1723.99, 10, 1694, -1, 0, SIT), archive('ArchiveSleeper', 1743.92, 10.07, 1694.05, -1, 0, SIT)],
  Workshop: [shop('DroidPile', -337.13, 10.18, 1771.09, 0.68, -0.73), shop('DroidTorso', -331.35, 10.19, 1771.87, -0.29, 0.96), shop('R2KT', -337.69, 10.24, 1778, 0.44, 0.9), shop('RunningGonk', -347.34, 11.89, 1793, 0.01, 1, SIT), shop('R3S6', -330.63, 10.19, 1791.75, -0.74, -0.67),
    shop('BenchDroid', -336.95, 11.46, 1781.62, -1, 0.05, SIT), shop('LizardGreen', -349.7, 16.74, 1775.4, 0.66, 0.76, SIT)],
  // Ahsoka, too, has lines made for this room; her spot is our choice
  Lounge: [['Ahsoka', -13.6, -11.4, -10.7, -10.2], lounge(GUARD, -109.8, 10.04, 1247.5, 0, 1), lounge(GUARD, -103.56, 10.04, 1247.5, 0, 1), lounge('ArmWrestleA', -123.1, 10.04, 1275.73, 0, 1, SIT), lounge('ArmWrestleB', -123.1, 10.04, 1275.73, 0, 1, SIT), lounge('Cannisters', -132, 10.04, 1280, -1, 0)],
  Hangar: [hangar('Joker', 128.93, 10.15, -188.32, 0.64, 0.76), hangar('Spanner', 129.8, 10.15, -186.47, -0.56, -0.83), hangar('CaptainBreaker', 72.98, 10.05, -181.06, 1, -0.14), hangar(GUARD, 72.98, 10.02, -178.88, 1, 0), hangar(GUARD, 72.98, 10.02, -183.59, 1, 0),
    hangar('Barrel', 97, 9.98, -204.5, 1, 0.75), hangar('MissileRackClone', 106.64, 9.97, -197.52, 0.52, -0.86), hangar('MissileRack', 106.64, 9.97, -197.52, 0.52, -0.86),
    // Not in Oxide's list. The game has clips of him on a speeder, feet on the handlebars; they fit this model, and one stands apart from the parked row, under the race's screen.
    ['KitFisto', -114.672, 25.011, -114.672 + Math.sin(-4.66), 25.011 + Math.cos(-4.66), 0.003, SIT]],
  // Oxide has only the holotable's four pictures here; the people are our choice (two of the game's lines are for them)
  WarRoom: [['MaceWindu', 70, -4.6, 66.4, -6], ['Yularen', 65.4, -2.3, 66.4, -6], ['CloneGuard', 57.6, -1.6, 66, -4], ['CloneGuard', 80.4, 11.4, 74, 2], ['R2Red', 74, 11.4, 73.4, 15], ...['A', 'B', 'C', 'D'].map((n) => war('Holo' + n, 707.53, 10.98, -5.1, 0, 0, SIT))],
  // The exercises downstairs ('stage') play from the room's origin: the clips themselves put everyone in his place.
  // voices.js goes by place in this list: Commander Stone is number 2.
  TrainingRoom: [zone('AdiGallia', 155.17, 6.82, 403.678, 1, 0.3, { size: 0.947 }), zone('ObiWanV2', 153.45, 6.82, 377.135, 0.822, 0.57, { size: 0.985 }), zone('CommanderStone', 142, 6.82, 426.5, -0.075, 1), zone('Luminara', 138.175, 6.82, 341.99, 0.631, 0.45),
    ...['CourseCloneA', 'CourseCloneB', 'CourseJediA', 'CourseJediB', 'WallCloneA', 'WallCloneB', 'WallCloneC', 'WallCloneD', 'WallCloneE', 'WallJedi', 'PillarJedi', 'PillarCloneA', 'PillarCloneB'].map((n) => [n, 'stage']),
    zone('RangeClone', 145.286, 6.82, 427, 0, 1), zone('RangeClone', 138.525, 6.82, 426.406, 0, 1), zone('RangeClone', 135.353, 6.82, 427, 0, 1),
    zone('RoomWoman', 136.75, 6.82, 421.126, 0.85, -0.5), zone('RoomCloneA', 139.75, 6.82, 420.6, -1, 0.1), zone('RoomCloneB', 138.086, 6.82, 417.85, -0.25, 1),
    zone('RoomCloneC', 153.77, 6.82, 404.75, -0.65, -0.75), zone('RoomTwilekMan', 155.28, 6.82, 402.168, -0.95, -0.32), zone('RoomTwilekA', 155.82, 6.82, 401.05, -0.8, -0.55),
    zone('RoomTogruta', 158.135, 6.82, 366.276, -0.93, 0.368), zone('RoomTwilekB', 157.954, 6.82, 365.148, -0.862, 0.507),
    zone('RoomCloneD', 151.95, 6.82, 343.1, 0.88, -0.5), zone('RoomCloneE', 153.347, 6.82, 343.843, 0.25, -0.95), zone('RoomCloneB', 153.962, 6.82, 342.841, -0.35, 0.95),
    zone('DrillSergeant', 106.5, -3.62, 390.5, -1, 0), ...[[101, 394.5], [101.02, 392.25], [101.04, 390], [101.06, 387.75], [97.38, 394.25], [97.36, 392], [97.34, 389.75]].map(([x, z]) => zone('PushUpClone', x, -3.62, z, 1, 0)),
    ...[['Human', 103.15, 414.5, -0.4, 0.918], ['Twilek', 97, 411.9, -0.417, 0.909], ['Togruta', 91.5, 409.25, -0.6, 0.8]].flatMap(([n, x, z, dx, dz]) => [zone('Cutter' + n, x, -3.62, z, dx, dz), zone('CutWall' + n, x, -3.62, z, dx, dz)]),
    zone('HandstandJedi', 161.65, 6.82, 346.9, 0.75, -0.75), zone('HandstandCrates', 161.65, 6.82, 346.9, 0.75, -0.75),
    zone('TwirlRodian', 139.953, 6.82, 339.015, 0.431, 0.902), zone('TwirlHuman', 143.9, 6.82, 334.982, -1, 0), zone('TwirlTogruta', 141.33, 7, 326.64, 0, 1), zone('LizardYellow', 146.38, 10.335, 327.56, 0, 1),
    // the control room behind the glass; these are put at the height given, for most of them sit
    zone('ConsoleClone', 192, 9.582, 395.1, -0.879, -0.476, SIT), zone('ConsoleClone', 199.28, 9.583, 378.568, 0.984, -0.18, SIT), zone('ConsoleClone', 197.395, 9.583, 367.044, 0.984, -0.18, SIT),
    ...[['B', 193.4, 401.4, 0.325, -0.946], ['A', 194.8, 398.86, 0.85, -0.5], ['B', 194.28, 387.071, -0.15, 0.99], ['A', 194.5, 383.63, -0.097, 1], ['A', 194.2, 376.33, 0.17, 0.99], ['B', 193.92, 373, 0.17, 0.985], ['A', 193.1, 369.65, 0.2, 0.98], ['B', 195.2, 362.065, -0.65, -0.75], ['A', 193.32, 358.5, -0.1, -0.99]]
      .map(([n, x, z, dx, dz]) => zone('ConsoleOfficer' + n, x, 9.7, z, dx, dz, SIT))],
  LightsaberConstruction: [chamber('ImbueTwilek', 1488.8, 71.88, 919.1, 0.9, -0.5), chamber('ImbueTogruta', 1495.6, 71.88, 908.2, 0.17, -1), chamber('ImbueRodian', 1492, 71.88, 895.9, -0.6, -0.8), chamber('KiAdiMundiV', 1477.13, 69.85, 905.99, -1, 0.03),
    chamber('MeditatingA', 1467.92, 70.15, 892.47, 0.7, 0.7), chamber('MeditatingB', 1479.38, 70.14, 923.82, 0, -1)],
  // Around the dancer at the stage Oxide has people standing; that they dance is our choice.
  // voices.js: the story is told by number 1 to number 2.
  Club: [guest('Clone_Generic01_Aqua', 770.88, 10.88, 666.6, -0.75, -0.67), guest('Clone_Ambient07', 769.4, 10.88, 664.6, 0.5, 0.9), guest('HumanMale_cloneBasic', 767.15, 10.88, 664.7, -0.5, 0.85), guest('Clone_Generic01_Green', 776.47, 10.88, 664.23, -0.35, -1),
    guest('Clone_Generic02_Aqua', 776.48, 10.88, 668.2, 0.75, 0.7), guest('PantoranFemale_AmbientJedi05', 768.33, 10.88, 668.9, -0.67, -0.75), guest('Clone_Generic01_Orange', 765.3, 10.88, 666.15, 0.95, -0.5), guest('HumanMale_cloneBasic', 766.6, 10.88, 669.77, 0, -1),
    guest('Clone_Generic01_Orange', 783.77, 9.98, 673.33, 0.3, 0.95), guest('ZabrakMale_Ambient01', 789.2, 9.99, 666.62, 0.36, 0.93), guest('ZabrakMale_Ambient02', 790.24, 10, 665.88, -0.15, 0.99), guest('PantoranFemale_AmbientJedi05', 785.32, 9.99, 674.97, -0.64, -0.77),
    guest('HumanFemale_Ambient09', 783.58, 9.99, 675.19, 0.15, -0.99), guest('Clone_Ambient01', 795.24, 10, 680.62, 0.53, -0.85), guest('TrandoshanFemale_Ambient03', 796.27, 10, 679.43, -0.54, 0.84), guest('HumanMale_cloneBasic', 791.87, 10, 669.03, 0.71, 0.7, DANCE),
    guest('Clone_Generic01_Red', 793.69, 10, 669.84, 0.7, 0.72, DANCE), guest('Clone_Generic01_Aqua', 791.84, 10, 671.43, 0.9, 0.44, DANCE), guest('TogrutaFemale_jediSimple04', 794.68, 10, 668.3, 0.02, 1, DANCE), guest('Clone_Generic02_Purple', 798.1, 10, 673.59, -0.86, -0.51, DANCE),
    guest('Clone_Generic01_Aqua', 795.89, 10, 676.38, -0.17, -0.99, DANCE), guest('Clone_Ambient15', 804.56, 10, 682.77, 0.99, -0.11), guest('HumanFemale_officer01', 797.66, 10, 675.13, -0.73, -0.68, DANCE), guest('PantoranMale_Ambient2', 792.68, 10, 674.48, 0.82, -0.57, DANCE),
    guest('TogrutaMale_obiwanTunic', 790.39, 10, 673.41, 0.98, -0.2, DANCE), guest('TogrutaMale_jediRobe01', 817.33, 10, 696.73, 0.97, -0.24), guest('TwilekMale_AmbientJedi02', 818.2, 10, 695.43, 0.99, -0.11), guest('TogrutaFemale_Ambient02', 793.46, 10, 676.15, 0.46, -0.89, DANCE),
    guest('TwilekMale_AmbientJedi05', 806.34, 10, 682.63, -0.99, 0.11), guest('TogrutaFemale_Ambient04', 770.86, 10, 691.63, -1, -0.03), guest('TrandoshanMale_Ambient05', 769.26, 10, 690.65, 0.72, 0.69), guest('Clone_Ambient06', 777.62, 10.84, 669.62, -0.67, -0.74),
    club('MaxRebo', 800.34, 11.55, 668.09, -0.67, 0.74, { ...SIT, size: 1.2 }), club('Bith', 800.09, 11.55, 664.36, -1.1, 0.74, SIT), club('Bith', 802.7, 11.55, 670.48, -0.8, 0.6, SIT), club('JarJar', 801.16, 10, 678.13, -0.93, -0.37), club('YodaCane', 778.45, 10.03, 681.28, -0.75, 0.8, { size: 1.2 }), club('ThrillerDancer', 795.79, 10, 672.53, -0.69, 0.73),
    club(GUARD, 761.97, 10, 680.61, 1, 0), club(GUARD, 762.14, 10, 687.52, 1, 0), club(GUARD, 800, 10.04, 674.48, -0.5, 0.75), club('OneCrate', 816.7, 10.04, 694.3, 0, 0), club('ThreeCrates', 788.96, 9.99, 664.71, 0.03, -1),
    ...['ClubTable', 'ClubTableJediA', 'ClubTableJediB'].map((n) => club(n, 767.92, 10.03, 679.13, 0, -1, SIT)), club('CardPlayTable', 783.41, 10.04, 688, 0, -1, SIT), club('CardPlayA', 783.25, 10.04, 688, 0, -1, SIT), club('CardPlayB', 783.6, 10.04, 688, 0, -1, SIT),
    club('R2KT', 793.74, 10, 663.18, -0.14, 0.99), club('TC3', 802.27, 10, 693.4, -0.53, -0.85), club('R4J1', 762.41, 10.84, 670.4, 0.75, -0.66), club('LizardBlue', 790.37, 19.02, 662.47, -0.48, 0.88, SIT)],
};

// Who keeps which Veranda shop (place in CAST.Veranda -> shop piece). Each stands on the step in front of its
// shop, which is in the zone data; the exact spot on the step and who has which colour are our choice.
const KEEPERS = { 0: 'HousingShop', 1: 'LightsaberShop', 2: 'DroidShop', 3: 'SpeederbikeShop', 4: 'WearablesShop', 5: 'CustomizeShop' };
const ICON = 0.45;                                       // size of the credit symbol over a shopkeeper, metres (ours)

// Names over the heads. Shopkeepers: the game's own names, as Wookieepedia's vendor droid page gives them. Nobody seems to have
// written down who kept the Wearables and Customize shops, so those two have none.
const KEEPER_NAMES = { HousingShop: 'H0-U53', LightsaberShop: '5A8-3R', DroidShop: '80-T5', SpeederbikeShop: '5WO-OP' };
const NAMES = { Yoda: 'Yoda', MaceWindu: 'Mace Windu', ObiWan: 'Obi-Wan Kenobi', Anakin: 'Anakin Skywalker', Ahsoka: 'Ahsoka Tano', PloKoon: 'Plo Koon', KitFisto: 'Kit Fisto',
  Luminara: 'Luminara Unduli', AaylaSecura: 'Aayla Secura', ShaakTi: 'Shaak Ti', KiAdiMundi: 'Ki-Adi-Mundi', JocastaNu: 'Jocasta Nu', Yularen: 'Admiral Yularen', AdiGallia: 'Adi Gallia', ObiWanV2: 'Obi-Wan Kenobi', CommanderStone: 'Commander Stone', KiAdiMundiV: 'Ki-Adi-Mundi', YodaCane: 'Yoda', JarJar: 'Jar Jar Binks', CaptainBreaker: 'Captain Breaker', C3PO: 'C-3PO', R2D2: 'R2-D2', MaxRebo: 'Max Rebo' };
// what they hold: shop items, by number (a lightsaber also needs a crystal). Kind of hilt and rifle: the game's recipes; the crystals are our choice.
const RIFLE = { item: 213 }, SHOOTERS = { CommanderStone: 'idle', RangeClone: 'shoot' };   // and in which clip they fire
const HOLDS = { RangeClone: RIFLE, CommanderStone: RIFLE, TwirlRodian: { item: 223, gem: 950234 }, TwirlHuman: { item: 223, gem: 950232 }, TwirlTogruta: { item: 223, gem: 950234 },
  CutterHuman: { item: 236, gem: 950232 }, CutterTwilek: { item: 236, gem: 950232 }, CutterTogruta: { item: 236, gem: 950234 } };
// Exercises done together keep the same time. Those on the blocks last 15.97, 7.97 and 8 s: all are held to one round of 16.
const ROUND = { Course: 16, PushUp: 0.8, CutterHuman: 17.63, CutWallHuman: 17.63, CutterTwilek: 16.63, CutWallTwilek: 16.63, CutterTogruta: 13.3, CutWallTogruta: 13.3, Handstand: 18.3, ArmWrestle: 0, MissileRack: 0, ClubTable: 0, CardPlay: 0, Holo: 0, HallJuggle: 0, HallHelmet: 0, HallBall: 0 };   // 0: at their own speed
const PAIRS = [/^Handstand/, /^ArmWrestle/, /^MissileRack/, /^ClubTable/, /^HallJuggle/, /^HallHelmet/];   // when one does his trick, the others do theirs
const BY_ITSELF = { ArmWrestleA: 15, ArchiveSleeper: 12, HallJuggleJedi: 14, HallHelmetA: 26 };      // these also do it unasked, about every so many seconds
const SCREENS = {                                       // [piece, bone, offset, turn, pitch, size], from ActorMeshEmitterDefinitions.xml
  LepDroid: [['Hologram_Screen_DailyHolocron', 'ears', [0, 1, 0], 1.571, 0, 1.3], ['HologramBeam_RabbitDroid_lg', 'ears', [-0.005, 0.18, 0], 0, 0, 0.5]],
  R3S6: [['Hologram_Screen_Infiltration', 'dome', [0.58, 0, 1.15], 0.349, 0.175, 1.45], ['HologramBeam_R2', 'dome', [0.105, -0.225, 0.16], 0.436, -0.175, 1]],
};
const SPARKS = {                                        // from each one's .adr: [file, bone]
  DroidPile: ['protocolHead', 'battleDroidHip', 'astroMechHead', 'technoServiceShoulder', 'superBattleDroidShoulder', 'astroMechLeftLeg', 'protocolKnee'].map((b) => ['Sparks_DroidPile.xml', b]),
  DroidTorso: [['DroidTorso_Diagram.xml', 'root'], ['DroidTorso_Sparks_loop.xml', 'R_shoulder']],
  BenchDroid: [['Sparks.xml', 'spineLower'], ['Sparks_2.xml', 'spineUpper'], ['Sparks.xml', 'R_shoulder'], ['Sparks_2.xml', 'L_hip']],
};
const PROJECTORS = [[1489.58, 73.23, 920.43, 0.5, 0.8], [1497.21, 73.3, 908.5, 1, 0.16], [1493.39, 73.24, 894.9, 0.8, -0.6]];   // in the saber chamber
const ON_CLICK = ['HandstandJedi', 'HandstandCrates', 'AdiGallia', 'ObiWanV2'];   // these do something only when clicked
// The glow a lightsaber leaves in the wall (from Char_WallCarved.adr): [effect, bone, moved by, from, until (seconds of the clip)]
const CUTS = { CutWallTwilek: [['trail', 'FX', [0, 0, -0.05], 0.4, 8.87], ['ring', 'wall', [0, 0, -0.257], 6.533, 15]], CutWallTogruta: [['trail', 'FX', [0, 0, -0.05], 0.77, 7.5]], CutWallHuman: [['trail', null, [0.75, 1.1, 1], 1.27, 11]] };
const LINE = 0.196;                                      // height of a name, metres
// Letter shapes and colours are the game's own (tools/build-namefont.mjs). Size, the slightly thinner strokes and the black shadow to the lower
// right are measured from a recording of the original (youtube 2rxUBL9GCAg at 0:08 and 0:28), which has no border round the letters.
const THIN = 0.02, SHADOW = 0.035;                       // in letter heights: taken off the strokes, and how far the shadow falls
const lettering = await (await fetch('./assets/ui/namefont.json')).json();
// An administrator is what the original called an Enforcer: his red (Display.NameColorEnforcer), his logo (GmIconImageId).
// That the logo stands left of the name, as tall as its letters, the title above it and the dark edge round the letters are ours.
const logo = new Image(); logo.src = './assets/ui/enforcer.png'; await logo.decode().catch(() => console.warn('no enforcer logo'));
// A lifetime member has the gold emblem beside his gold name (Display.LifetimeMemberIconImageId 5626, NameColorLifetimeMemberPc). It is drawn twice the size of the logo
// (LifetimeMemberIconScale 0.50, GmIconScale 0.25), most of it rays. That it stands left of the name is ours.
const emblem = new Image(); emblem.src = './assets/ui/lifetime.png'; await emblem.decode().catch(() => console.warn('no emblem for members'));
const EM = 80, PAD = 10, BASE = 72, TALL = 96;            // a written line, in pixels: letter size, border, where the letters stand, height
const CAP = -Math.min(...lettering.glyphs.M[1].match(/-?[\d.]+/g).filter((_, i) => i % 2).map(Number)) * EM;      // height of a capital
const ABOVE = 0.85, SMALL = 1, EDGE = 0.065;            // the title over the name: room and size, in lines; the dark edge in letter heights
export const HIGHER = (role) => (role === 'admin' ? LINE * ABOVE : 0);          // how much taller his name is than others'
export const NAME_AT = 2.05, NAME_LINE = LINE;            // the middle of a name over the feet, metres
export function playerTag(name, title, role, membership) {
  const text = `${title ?? ''} ${name}`.trim(), member = membership === 'lifetime' && emblem.naturalWidth > 0; if (role !== 'admin') return asTag(member ? withEmblem(written(text, 'member')) : written(text, 'member'));
  const own = member ? withEmblem(written(text, 'enforcer', EDGE)) : written(text, 'enforcer', EDGE), over = written('<Enforcer>', 'enforcer', EDGE), c = document.createElement('canvas'), g = c.getContext('2d');
  const side = logo.naturalWidth ? Math.round(CAP * 1.3) : 0, gap = side && Math.round(EM * 0.12), up = Math.round(TALL * ABOVE), w = over.width * SMALL;
  c.width = Math.max(own.width + side + gap, w); c.height = TALL + up; g.imageSmoothingQuality = 'high';
  const left = (c.width - own.width - side - gap) / 2;      // logo and name together stand in the middle
  g.drawImage(over, (c.width - w) / 2, up + BASE - CAP - TALL * SMALL, w, TALL * SMALL); g.drawImage(own, left + side + gap, up);
  if (side) { g.shadowColor = '#000'; g.shadowOffsetX = g.shadowOffsetY = SHADOW * EM; g.drawImage(logo, left, up + BASE - CAP / 2 - side / 2, side, side); }
  const tag = asTag(c); tag.scale.multiplyScalar(c.height / TALL); tag.center.set(0.5, TALL / 2 / c.height); return tag;      // its place is the middle of the name, as for everybody
}
// The rays fade out before the picture ends, so the name may begin a little inside it.
function withEmblem(line) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), over = Math.round(EM * 0.22); c.width = line.width + TALL - over; c.height = TALL;
  g.imageSmoothingQuality = 'high'; g.drawImage(emblem, 0, Math.round(BASE - CAP / 2 - TALL / 2), TALL, TALL); g.drawImage(line, TALL - over, 0); return c;
}
export const nameTag = (text, who = 'npc') => asTag(written(text, who));
// A name with a second line under it, as large as the name (filmed with Fives); its place is the middle of both.
function twoLines(a, b) { const l = [written(a, 'npc'), written(b, 'npc')], c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.max(l[0].width, l[1].width); c.height = TALL * 2; l.forEach((x, i) => g.drawImage(x, (c.width - x.width) / 2, i * TALL)); const tag = asTag(c); tag.scale.multiplyScalar(2); tag.center.set(0.5, 0.25); return tag; }
function written(text, who, edge = 0) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), size = EM, pad = PAD;
  const letters = [...text].map((ch) => lettering.glyphs[ch] ?? lettering.glyphs[' '] ?? [0.3, '']);
  c.width = Math.ceil(letters.reduce((w, [a]) => w + a, 0) * size) + pad * 2; c.height = TALL;
  const one = document.createElement('canvas'), h = one.getContext('2d'); one.width = c.width; one.height = c.height;      // the letters alone, in one colour
  const each = (draw) => { h.setTransform(size, 0, 0, size, pad, BASE); for (const [a, d] of letters) { draw(new Path2D(d)); h.translate(a, 0); } h.setTransform(1, 0, 0, 1, 0, 0); };
  const paint = (color) => { h.globalCompositeOperation = 'source-in'; h.fillStyle = color; h.fillRect(0, 0, one.width, one.height); };
  if (edge) { h.lineJoin = 'round'; h.lineWidth = edge; each((p) => h.stroke(p)); paint('#200000'); g.drawImage(one, 0, 0); h.globalCompositeOperation = 'source-over'; h.clearRect(0, 0, one.width, one.height); }
  each((p) => h.fill(p, 'evenodd'));
  h.globalCompositeOperation = 'destination-out'; h.lineWidth = THIN; each((p) => h.stroke(p));
  paint('#000'); g.drawImage(one, SHADOW * size, SHADOW * size); paint(lettering.colors[who] ?? who); g.drawImage(one, 0, 0); return c;
}
export const lettered = written;                           // who: also a colour
function asTag(c) {
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const tag = asLabel(new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })));
  tag.scale.set(LINE * c.width / c.height, LINE, 1); return tag;
}
// The name sits just over the head, the credit symbol above it, speech bubbles above both.
function placeTags(p) {
  if (!p.tag && !p.icon) return;
  overHead(p, at); const y = at.y + (p.tag ? LINE : 0);
  if (p.tag) { p.tag.position.copy(at); p.tag.position.y += LINE / 2; }
  if (p.icon) p.icon.position.set(at.x, y + p.icon.scale.y * 0.55, at.z);
}
export function overName(p, v) { overHead(p, v); v.y += (p.tag ? LINE : 0) + (p.icon ? p.icon.scale.y * 1.05 : 0); }
// A picture that hangs over someone or something with something to offer (txt/NotificationImages.txt has their sizes, in metres).
export function marker(picture, size, color = 0xffffff) {
  const map = loadDDS(picture); map.repeat.y = -1; map.offset.y = 1;   // .dds pictures are stored top first
  const s = asLabel(new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false }))); s.scale.setScalar(size); return s;
}

const loader = new GLTFLoader(), models = new Map();
const model = (name) => models.get(name) ?? (models.set(name, loader.loadAsync(`./assets/glb/actors/${name}.glb`)), models.get(name));
let here = [], turn = 0, clock = now(), roomId = null;   // clock: the server's, in seconds

export function clearPeople() {
  turn++; emptyHall(); clearBolts(); for (const g of props.splice(0)) g.removeFromParent();
  for (const p of here) { p.cuts?.forEach((c) => c.x.dispose()); p.mixer.stopAllAction(); p.root.removeFromParent(); for (const s of [p.icon, p.tag]) if (s) { s.removeFromParent(); s.material.dispose(); } p.tag?.material.map.dispose(); p.root.traverse((o) => { if (o.isMesh) o.material.dispose(); if (o.isSkinnedMesh) o.skeleton.dispose(); }); }
  here = [];
}

function animate(root, clips) {
  const mixer = new THREE.AnimationMixer(root), act = Object.fromEntries(clips.map((c) => [c.name, mixer.clipAction(c)]));
  return { mixer, act };
}

const findBone = (root, name) => { let b = null; root.traverse((o) => { if (!b && o.isBone && o.name.toLowerCase() === name.toLowerCase()) b = o; }); if (!b) console.warn('no bone', name, 'in', root.name); return b ?? root; };
const props = [];
async function screen(name, on, at, turned, pitch, size) {
  const g = (await loader.loadAsync(`./assets/glb/rooms/${name}.glb`)).scene; g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); g.name = name;
  applyTextures(g, { indoor: true }); g.traverse((o) => { o.castShadow = false; });
  g.position.set(...at); g.rotation.set(pitch, turned, 0, 'YXZ'); g.scale.setScalar(size); on.add(g); props.push(g); return g;
}
// The holotable's figures: the model itself, blue and see-through. Their clips leave the root bone at a hundredth and nothing says how big they were: the size is ours.
function asHologram(root) {
  root.traverse((o) => { if (o.isBone && o.scale.x < 0.1) o.scale.setScalar(root.name === 'Actor_HoloA' ? 0.3 : 0.5); });
  root.traverse((o) => { if (o.isMesh) { const old = o.material; o.material = new THREE.MeshBasicMaterial({ map: old.map, color: new THREE.Color(0.5, 1.3, 2.2).multiplyScalar({ Actor_HoloB: 2, Actor_HoloC: 7, Actor_HoloD: 7 }[root.name] ?? 1), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }); old.dispose(); o.castShadow = false;
    o.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a = opacity;'); };   // these pictures' alpha says what glows, not what is seen through
    } });
}
export async function fillRoom(id, octree, scene) {
  roomId = id; emptyHall(id);
  await audioReady;
  if (id === 'LightsaberConstruction') for (const [x, y, z, dx, dz] of PROJECTORS) {
    const stand = new THREE.Group(); stand.position.set(x - 1480, y - 70, z - 906); stand.rotation.y = Math.atan2(dx, dz); scene.add(stand); props.push(stand);
    for (const [n, h, s] of [['Hologram_Projector', 0, 1], ['HologramBeam_Projector', 0, 1], ['Hologram_Screen_CrystalAttunement', 2, 2]]) screen(n, stand, [0, h, 0], 0, 0, s);
  }
  const mine = turn, ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const from = { Veranda: 25.5, TrainingRoom: 0 }[id] ?? 3;
  await Promise.all([...(CAST[id] ?? []), ...(VISITORS[id] ?? [])].map(async ([name, x, z, lx, lz, top = from, more = {}], slot) => {
    let g; try { g = await model(name); } catch (e) { console.warn('no actor', name, e); return; }
    await myTurn();                                       // one person at a time
    if (mine !== turn) return;
    const stage = x === 'stage';
    if (!stage) ray.origin.set(x, top, z);
    const floor = stage || (more.fixed ? { distance: 0 } : octree.rayIntersect(ray));
    if (!floor) { console.warn('no floor under', name, x, z); return; }
    const root = clone(g.scene); root.name = 'Actor_' + name;
    root.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });
    applyTextures(root, { indoor: id !== 'Veranda' });
    root.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } });
    oneSkeleton(root);
    if (stage) root.rotation.y = -Math.PI / 2;            // as every piece of this room is turned
    else { root.position.set(x, top - floor.distance, z); root.rotation.y = Math.atan2(lx - x, lz - z); root.scale.setScalar(more.size ?? 1); }
    if (HOLDS[name]) await arm3rd(root, HOLDS[name]).catch((e) => console.warn('nothing in hand', name, e));
    if (mine !== turn) return;
    const { mixer, act } = animate(root, g.animations), p = { name, slot, stage, root, mixer, act, more: Object.keys(act).filter((k) => k !== 'idle' && k !== 'trick' && k !== 'dance' && !ON_CLICK.includes(name)), now: 'idle', voiced: speaks(id, slot) || !!TALKS[name], speak: 0 };
    if (more.dance && act.dance) { act.idle = act.dance; p.more = []; }
    if (more.chat || more.way || more.beside || more.behind) { p.more = []; p.crowd = true; }
    p.apart = more.apart;                                 // his clip puts him somewhere beside the spot he is placed on
    p.fall = p.crowd && act.wave ? 'wave' : act.fall ? 'fall' : act.trick ? 'trick' : ON_CLICK.includes(name) && act.talk ? 'talk' : null; p.next = BY_ITSELF[name];
    const together = Object.keys(ROUND).find((k) => name.startsWith(k)), long = act.idle?.getClip().duration;
    if (together && ROUND[together]) mixer.timeScale = long * Math.round(ROUND[together] / long) / ROUND[together];
    if (long && !(together && ROUND[together])) mixer.timeScale = long / (Math.round(long * 1000) / 1000);      // whole milliseconds, so that those who belong together never drift apart
    p.off = together || stage ? 0 : dice(id, slot)() * 5; if (act.idle) { act.idle.play(); act.idle.time = idleAt(p, now()); mixer.update(0); }
    p.together = !!together || stage;
    scene.add(root); here.push(p); root.updateMatrixWorld(true); bound(p);
    if (p.crowd) join(p, more, (x, y, z) => { ray.origin.set(x, y, z); const hit = octree.rayIntersect(ray); return hit && hit.distance < 2.2 ? y - hit.distance : null; });
    if (/^Holo/.test(name)) asHologram(root);
    for (const s of SCREENS[name] ?? []) screen(s[0], findBone(root, s[1]), s[2], s[3], s[4], s[5]);
    for (const [file, bone] of SPARKS[name] ?? []) addEffect(findBone(root, bone), { file, bone, position: [0, 0, 0], yaw: 0, pitch: 0, roll: 0 }).catch((e) => console.warn('effect', file, e));
    if (CUTS[name]) p.cuts = CUTS[name].map(([kind, bone, off, from, to]) => ({ x: cutTrail(kind, bone ? root.getObjectByName(bone) : root, off, scene), from, to }));
    if (id === 'Veranda' && KEEPERS[slot]) {
      p.shop = KEEPERS[slot];
      scene.add(p.icon = marker('credits_symbol_particle.dds', ICON, 0xff0000));
    }
    if (name === 'KitFisto') scene.add(p.icon = marker('minigame_logo_speederbikeracing_128.dds', 1.5));
    if (name === 'CaptainBreaker') scene.add(p.icon = marker('minigame_logo_transport_128.dds', 1.5));
    const called = p.shop ? KEEPER_NAMES[p.shop] : TALKS[name]?.name ?? NAMES[name];
    if (called) scene.add(p.tag = TALKS[name]?.under ? twoLines(called, TALKS[name].under) : nameTag(called));
    placeTags(p);
  }));
}

// A prop that moves by itself (fans, conveyor buckets).
export function movingProp(root, clips) { const { mixer, act } = animate(root, clips); act.idle?.play(); mixer.setTime(now() % 3600); here.push({ root: new THREE.Group(), prop: root, mixer, act, more: [], now: 'idle' }); }

const at = new THREE.Vector3();
// Where someone's feet are. In the staged exercises the body moves and the root stays, so it is taken from the hips.
function spotOf(p, v) {
  if (p.apart) p.hips ??= p.root.getObjectByName('COG') ?? null;
  if (!p.stage && !(p.apart && p.hips)) return v.copy(p.root.position);
  (p.hips ??= p.root.getObjectByName('COG')).getWorldPosition(v); v.y = p.stage ? v.y - 1 : p.root.position.y; return v;
}
// Writes the place just over someone's head into v. It follows the head bone, so it moves with them.
export function overHead(p, v) {
  if (p.head === undefined) {
    p.root.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      o.geometry.computeBoundingBox(); const top = o.geometry.boundingBox.max.y, i = o.skeleton.bones.findIndex((b) => /^head$/i.test(b.name));
      if (i >= 0) p.head ??= { bone: o.skeleton.bones[i], rest: at.setFromMatrixPosition(o.skeleton.boneInverses[i].clone().invert()).y, top: 0 };
      p.top = Math.max(p.top ?? 0, top);
    });
    p.head ??= null;
  }
  if (p.head) { p.head.bone.getWorldPosition(v); v.y += p.top - p.head.rest + 0.06; } else { v.copy(p.root.position); v.y += (p.top ?? 1.8) + 0.06; }
}
// The parts of a person are made for the same bones: worked out once for all of them instead of once for each.
function oneSkeleton(root) {
  const kept = [];
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const s = o.skeleton, same = kept.find((k) => k.bones.length === s.bones.length && k.bones.every((b, i) => b === s.bones[i]) && k.boneInverses.every((m, i) => m.elements.every((v, e) => Math.abs(v - s.boneInverses[i].elements[e]) < 1e-5)));
    if (same) o.skeleton = same; else kept.push(s);
  });
}
// A ball round someone's hips that nothing he does leaves: outside the picture he is not drawn. The holotable's figures have bones of another size, so they always are.
const REACH = 2.4, view = new THREE.Frustum(), eyes = new THREE.Matrix4(), ball = new THREE.Sphere();
function bound(p) {
  const hips = /^Holo/.test(p.name) ? null : p.root.getObjectByName('COG'); if (!hips) return;
  p.ball = { hips, local: new THREE.Sphere(new THREE.Vector3(), REACH), turn: here.length % 6, owed: 0, dark: [], casts: true };
  p.root.traverse((o) => { if (o.isSkinnedMesh) { o.boundingSphere = p.ball.local; o.frustumCulled = true; } if (o.isMesh && o.castShadow) p.ball.dark.push(o); }); follow(p);
}
const follow = (p) => p.root.worldToLocal(p.ball.hips.getWorldPosition(p.ball.local.center));
// How long he has to move on by now; 0: not in this frame. Everyone near and in sight moves in every frame, the others in every second to sixth.
function due(p, dt, far) {
  const b = p.ball; if (!b) return dt;
  ball.center.copy(b.local.center).applyQuaternion(p.root.quaternion).add(p.root.position); ball.radius = REACH;
  const seen = view.intersectsSphere(ball); ball.radius += 4;              // a shadow reaches further than he does
  const casts = far < 40 * 40 && view.intersectsSphere(ball); if (casts !== b.casts) { b.casts = casts; for (const o of b.dark) o.castShadow = casts; }
  const every = !seen ? 6 : far > 30 * 30 ? 3 : far > 18 * 18 ? 2 : 1;
  b.owed += dt; const go = seen !== b.seen || ++b.turn % every === 0; b.seen = seen;
  p.root.matrixWorldAutoUpdate = go; if (!go) return 0;
  const t = b.owed; b.owed = 0; return t;
}
let feet = null;                                         // where the player is
// ---- who does what when ---- planned a minute at a time from the server's clock, so everybody sees the same; how often is our choice
const lasts = (p, name) => p.act[name].getClip().duration, pairOf = (p) => PAIRS.find((r) => r.test(p.name));
// The things someone does unasked, about every so many seconds: [{ at, len }]
function tricks(p, b) {
  const roll = dice(roomId, p.slot, b, 'trick'), out = [], len = lasts(p, p.fall) - 0.3;
  for (let t = p.next * (0.7 * roll() + 0.15); t + len < BLOCK; t += len + p.next * (0.7 + roll() * 0.8)) out.push({ at: t, len }); return out;
}
function plan(p, b) {
  if (p.group) return saysIn(p, b);
  const pair = pairOf(p), first = p.next && p.fall ? p : pair && p.fall && here.find((q) => q.next && q.fall && pair.test(q.name)), out = first ? tricks(first, b).map(({ at }) => ({ at, name: p.fall, len: lasts(p, p.fall) - 0.3 })) : [];
  if (!p.more.length) return out;
  const roll = dice(roomId, p.slot, b), rest = () => (SHOOTERS[p.name] ? 1 + roll() * 3 : 4 + roll() * 7);
  for (let t = roll() * 7; t < BLOCK; t += rest()) {
    const name = p.more[Math.floor(roll() * p.more.length)], len = lasts(p, name); if (t + len > BLOCK) continue;
    if (!out.some((c) => t < c.at + c.len && c.at < t + len)) out.push({ at: t, name, len }); t += len;
  }
  return out;
}
function behave(p) {
  if (p.walk || !p.act.idle || clock < p.forced) return;
  if (p.forced) { p.forced = 0; p.did = null; }
  if (p.voiced) { const does = p.act.talk && p.speak > 0 ? 'talk' : 'idle'; if (does !== p.now) enact(p, does, does === 'idle' ? idleAt(p, clock) : 0); return; }     // those with a line move while they say it
  const b = Math.floor(clock / BLOCK), t = clock - b * BLOCK; if (p.block !== b || p.known !== here.length) { p.block = b; p.known = here.length; p.plan = plan(p, b); }
  const does = p.plan.find((c) => t >= c.at && t < c.at + c.len), id = does ? `${b} ${does.at}` : 'idle'; if (id === p.did) return;
  p.did = id; if (does) enact(p, does.name, t - does.at); else if (p.now !== 'idle') enact(p, 'idle', idleAt(p, clock));
}
// others: where the other players are
export function updatePeople(dt, camera, others = []) {
  const eye = camera.position; camera.updateMatrixWorld(); view.setFromProjectionMatrix(eyes.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const t = now(), gone = t - clock; clock = t; fadeFlash(dt); updateCrowd(dt, feet ? [feet, ...others] : others);      // gone: also what passed while the page was out of sight
  for (const p of here) {
    const far = (p.prop ? p.prop.getWorldPosition(at) : spotOf(p, at)).distanceToSquared(eye);
    if (far > 60 * 60 && !p.prop && !p.together) { if (p.ball) { p.root.matrixWorldAutoUpdate = !!p.walk; p.ball.owed += gone; } continue; }   // whoever walks still gets on
    if (p.name?.startsWith('Holo')) { const at = clock % 60, mine = 'ABCD'.indexOf(p.name[4]) * 15; const on = at >= mine && at < mine + 10; if (on && !p.root.visible) p.act.idle.reset().play(); p.root.visible = on; }   // ten seconds each, five of nothing
    const step = due(p, gone, far); if (step) { p.mixer.update(step); if (p.ball) follow(p); }
    p.speak -= dt; if (p.name) behave(p);
    placeTags(p);
    p.cuts?.forEach((c) => { const t = p.act.idle.time; c.x.update(dt, t >= c.from && t < c.to); });
    if (!p.prop && far < 32 * 32) sound(p);
  }
}

// Sounds sit at fixed moments of an animation: play those passed since the last frame.
export function passed(times, before, now) { return times.some((t) => (now >= before ? t > before && t <= now : t > before || t <= now)); }
function sound(p) {
  const now = p.act[p.now]?.time ?? 0, before = p.time ?? now; p.time = now;
  for (const e of actorSounds(p.name)?.[p.now] ?? []) {
    if (!passed(e.times, before, now)) continue;
    const spot = spotOf(p, at);
    if (e.flash) shoot(p);
    play(e.sound, { at: [spot.x, spot.y + 1.2, spot.z] });
  }
}

// A shot leaves the rifle where Char_CloneNPC.adr puts it on the hand that holds it, and flies the way he is facing: down the range.
const HOT = new THREE.Vector3(0, 0.05, 0.45), way = new THREE.Vector3();
function shoot(p) {
  const hand = p.hand ??= p.root.getObjectByName('R_wield'); if (!hand) return;
  const from = hand.localToWorld(HOT.clone()); flash(from);
  p.root.getWorldDirection(way); bolt(p.root.parent, from, way);
}
// Someone does what he does when clicked, and with him whoever belongs to it.
function trick(p) {
  const pair = pairOf(p); if (p.now !== 'idle') return false;
  for (const q of here) if ((q === p || (pair && pair.test(q.name))) && q.fall) force(q, q.fall); return true;
}
// Someone clicked on who has something to show: who it was, or null.
export function poke(ray, near, most) {
  for (const p of here) {
    if (p.prop || !p.fall || p.now !== 'idle') continue;
    const s = spotOf(p, at), wide = p.act.trick ? 1.1 : p.crowd ? 0.4 : 0.7; s.y += 0.9; if (s.distanceTo(near) > 8 || ray.distanceToPoint(s) > wide || s.distanceTo(ray.origin) > most + wide) continue;
    return (p.crowd ? greet(p, near) : trick(p)) ? p : null;
  }
  return null;
}

// Another player did.
export function poked(slot, by) { const p = here.find((q) => q.slot === slot); if (p?.fall && p.now === 'idle') p.crowd ? greet(p, by) : trick(p); }

// Keep the player from walking through anyone.
export function pushOut(player) {
  const f = player.capsule.start; feet = player.feet;
  for (const p of here) {
    if (p.prop || /^(CutWall|Holo)/.test(p.name)) continue;
    const s = spotOf(p, at), dx = f.x - s.x, dz = f.z - s.z, d = Math.hypot(dx, dz);
    const wide = /^Hall(JuggleItems|Balls)$/.test(p.name) ? 0 : 0.62;
    if (d < wide && Math.abs(f.y - s.y) < 1.6) player.capsule.translate(at.set(dx / (d || 1), 0, dz / (d || 1)).multiplyScalar(wide - d));
  }
}
export const people = () => here;
