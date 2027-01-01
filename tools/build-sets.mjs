// The shop's item sets ("Item Sets" view of CWAStore.swf): which things belong together, what the set is called, and its own picture.
//   node tools/build-sets.mjs <folder with a copy of github.com/soir20/oxide>      (after build-ui.mjs and build-custom.mjs)
//   -> web/assets/ui/sets.json    { shops: { shop: [[category, [[number of its picture, name, [items], blades of its lightsabers?]]]] }, pictures: { number: file } }     and the pictures in web/art
// The list of sets lived on the server and is lost. What is left of it, and used here:
//   pictures   the packs hold one for nearly every set (Icon_Set_Wear_*, Icon_Item_Furniture_Set_*)
//   names      the client's texts (client_original/decoded/texts.json); a name marked "not in the texts" in the output is the one its items carry
//   contents   gear: Oxide lists the pieces of a suit one after the other, with the same texture. Furniture: the files are named after their set;
//              where one was split into several (cruiser, training room), the texts or pictures say how
//   prices     the pieces together: that is how the window itself adds it up
// Left out, because nothing says which piece is in which: Halloween and Life Day Decorations I/II, Officers' Club I/II, Flat Panels I/II,
// Republic Heroes and Separatist Villains Decoration Packs, the weapon packs.
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { trimPictures } from './build-pictures.mjs';

const ROOT = join(import.meta.dirname, '..'), from = process.argv[2], TXT = join(ROOT, 'extracted/txt'), DDS = join(ROOT, 'extracted/dds');
if (!from) { console.log('node tools/build-sets.mjs <folder with a copy of github.com/soir20/oxide>'); process.exit(1); }
const rows = (f) => readFileSync(join(TXT, f), 'latin1').split(/\r?\n/).map((l) => l.split('^'));
const images = new Map(rows('Images.txt').map((r) => [r[0], r[1]])), real = new Map(readdirSync(DDS).map((f) => [f.toLowerCase(), f]));
const files = new Map(), numbers = new Map();             // number of a picture -> its file, and back
for (const [set, type, image] of rows('ImageSetMappings.txt')) {
  const f = type === '6' && real.get(images.get(image)?.toLowerCase()); if (!f || files.has(+set)) continue;
  files.set(+set, f); const k = f.toLowerCase().replace(/(_64)?\.dds$/, ''); if (!numbers.has(k)) numbers.set(k, +set);
}
// A few of the sets' pictures are in the packs but in no table: numbers of our own for those, from 970000 (build-ui.mjs and build-custom.mjs do the same).
const listed = new Set([...files.values()].map((f) => f.toLowerCase())), extra = [];
for (const [low, f] of [...real].sort()) if (/^(icon_set_wear_|icon_item_furniture_set_|icon_miniatures_set_).*\.dds$/.test(low) && !/_small\.dds$/.test(low) && !listed.has(low)) {
  const id = 970000 + extra.length, k = low.replace(/(_64)?\.dds$/, ''); extra.push([id, f]); files.set(id, f); if (!numbers.has(k)) numbers.set(k, id);
}
const known = new Set(Object.values(JSON.parse(readFileSync(join(ROOT, 'client_original/decoded/texts.json'))).ids).filter((x) => typeof x === 'string').map((x) => x.trim()));
const store = JSON.parse(readFileSync(join(ROOT, 'web/assets/ui/store.json'))), sold = new Set(Object.values(store).flatMap((s) => Object.values(s).flat()).map((x) => x[0]));
const out = {}, ours = [], plain = [], short = [], double = [], same = new Map(), seen = new Set();
function add(shop, category, name, picture, items) {
  const have = [...new Set(items)].filter((x) => sold.has(x)); if (have.length < new Set(items).size) short.push(`${name} ${have.length}/${new Set(items).size}`);
  if (!have.length || (shop === 'Wearables Shop' && short.at(-1)?.startsWith(name + ' '))) return;     // half a suit is no set
  if (same.has(have.join())) return void double.push(`${name} = ${same.get(have.join())}`); same.set(have.join(), name);   // two suits, but one icon and so one thing in the shop
  let id = picture && numbers.get(picture.toLowerCase()); if (!id) { id = have[0]; plain.push(name); }
  if (seen.has(id)) throw new Error(`two sets with the picture ${id}: ${name}`); seen.add(id);
  if (!known.has(name)) ours.push(name);
  const list = (out[shop] ??= []); let c = list.find((x) => x[0] === category); if (!c) list.push(c = [category, []]);
  c[1].push([id, name, have]);
}

// ---- gear ----
const items = [];
for (const f of readdirSync(join(from, 'config/items/gear')).filter((x) => x.endsWith('.yaml'))) {
  let name = null, it = null;
  for (const line of readFileSync(join(from, 'config/items/gear', f), 'utf8').split(/\r?\n/)) {
    let m;
    if ((m = /^#\s*(.+)/.exec(line))) name = m[1].trim().replace(/^'(.*)'$/, '$1').trim();
    else if (/^- guid: /.test(line)) { items.push(it = { file: f.slice(0, -5), name: name ?? '' }); name = null; }
    else if (it && (m = /^ {2}(icon_set_id|slot|texture_alias): (.+)/.exec(line))) it[m[1]] = m[2].trim();
  }
}
const groups = [];
for (const it of items) {
  const g = groups.at(-1), a = g?.[0], first = (x) => x.name.split(' ')[0];
  if (a && a.file === it.file && !g.some((x) => x.slot === it.slot) && (a.texture_alias === it.texture_alias || first(a) === first(it))) g.push(it); else groups.push([it]);
}
// The categories' names are from the texts too (28-32, 107-112), and their order is that of their pictures (1155-1162, ui_icon_mkpl_*gear).
const CATEGORY = { clone_trooper: 'Clone Trooper Gear', jedi: 'Jedi Gear', bounty_hunter: 'Bounty Hunter Gear', republic: 'Republic Gear', planetary_forces: 'Planetary Forces Gear', separatist: 'Separatist Gear', retired: 'Retired Gear', costume: 'Costume Gear', unreleased: 'Retired Gear' };
// name of the first piece in Oxide: [what the texts call the set, its picture where that is not named like the texture, further pieces, another category]
const GEAR = {
  "Aurra Sing's Body Suit": ['Aurra Sing'], "Assassin Aurra Sing's Suit": ['Assassin Aurra Sing'], "Chata Hyoki's Suit": ["Chata Hyoki's Gear"], "Cad Bane's Fugitive Vest": ["Cad Bane's Fugitive Outfit", 'CadBaneSeason4'],
  'Subtram Hunter Suit': ['Subtram Hunter', null], "Asajj Ventress' Bounty Hunter Suit": ['Bounty Hunter Asajj Ventress', 'AsajjVentressSeason4'], "Derrown's Bounty Suit": ['Derrown'], "Twazzi's Bounty Suit": ['Twazzi'],
  "Rako Hardeen's Fugitive Vest": ["Rako Hardeen's Fugitive Outfit"], 'Latts Razzi Suit': ['Latts Razzi'], "Bossk's Jumpsuit": ['Bossk'],
  'Clone Diver Armored Suit': ['Clone Diver'], "Captain Rex's Aerial Armor": ['Aerial Captain Rex'], "Captain Rex's Phase II Armor": ['Captain Rex Phase II', 'CaptainRexV2'], 'Captain Rex Onderon Suit': ['Captain Rex Onderon Outfit'],
  "Captain Rex's Zygerrian Uniform": ['Zygerrian Captain Rex', 'ZygerrianRex'], "Commander Cody's Phase II Armor": ['Commander Cody Phase II', 'CommanderCodySeason4'], "Commander Blitz's Suit": ['Commander Blitz', 'CloneBlitz'], 'Commander Bacara Suit': ['Commander Bacara', 'CloneBacara'],
  "Commando Boss' Armor": ['Commando Boss', 'CloneCommando_Boss'], "Commando Scorch's Armor": ['Commando Scorch', 'CloneCommando_Scorch'], "Zag's Armor": ['Zag', 'CupidTrooperZag'], "Evader's Armor": ['Evader', 'CupidTrooperEvader'],
  "Clone Commando Gregor's Armor": ['Clone Commando Gregor Outfit', 'CloneCommandoGregor'], 'Felucian Commando Armor': ['Felucian Commando', null], "Scraps' Armor": ['Scraps', 'CloneCommandoScraps'], "Racket's Armor": ['Racket', 'CloneCommandoBosky'],
  "Throttle's Armor": ['Throttle', 'CloneCommandoThrottle'], "Trigger's Armor": ['Trigger', 'CloneCommandoTrigger'], 'Wookiee Clone Trooper Armor': ['Wookiee Clone Trooper', 'CloneCommandoWookiee'], 'Flamethrower Clone Trooper Armor': ['Flamethrower Clone Trooper', 'CloneFlamethrower'],
  "Spark's Stealth Pilot Armor": ['Clone Stealth Pilot'], 'Special Ops Armor': ['Special Ops Trooper', 'CloneStealthFlightTrooper'], "ARC Trooper Echo's Armor": ['ARC Trooper Echo', 'ARCEcho'], "ARC Trooper Fives' Armor": ['ARC Trooper Fives', 'ARCFives'],
  "Fives' Phase II Armor": ['Arc Trooper Fives Phase II', 'CloneFivesSeason4'], "Commander Trauma's Armor": ['Commander Trauma', 'CommanderTrauma'], "Commander Colt's Armor": ['Commander Colt', 'CloneColt'], "Kix's Clone Trooper Armor": ['Kix', 'CloneKix'], "Boost's Armor": ['Boost', 'BoostSeason4'],
  "Commander Wolffe's Armor": ['Commander Wolffe', 'CommanderWolffeV2'], "Wolffe's Snow Armor": ['Snow Commander Wolffe', 'CommanderWolffeSnow'], "Commander Wolffe's Phase II Armor": ['Phase II Commander Wolffe', 'CommanderWolffeSeason4'], 'Wolfpack Jetpack': ['Wolfpack Jetpack', 'CloneSeason4JetPack'],
  "Draa's Armor": ['Draa', 'CloneDraa'], "Burner's Armor": ['Burner', 'CloneRedmond'], "Breaker's Armor": ['Captain Breaker', 'CloneCaptainBreaker'], 'Clone Trooper Armor': ['Clone Trooper', 'CloneBasic'], 'Battle-Damaged Clone Trooper Suit': ['Battle-Damaged Clone Trooper', 'CloneDamaged'],
  'Shock Trooper Suit': ['Shock Trooper', 'CloneShock'], 'Clone Cadet Casual Red Tunic': ['Clone Cadet Casual Red Gear', 'CloneYoungAdult'], 'Clone Cadet Casual Tan Tunic': ['Clone Cadet Casual Tan Gear'], 'Clone Cadet Casual Grey Tunic': ['Clone Cadet Casual Grey Gear'],
  'Clone Snowtrooper Armor': ['Clone Snowtrooper', 'CloneSnow'], 'Elite Clone Armor': ['Elite Clone', 'CloneElite'], 'Clone Gunner Armor': ['Clone Trooper Gunner', 'GunnerBlue', [478, 477]], 'Warthog Helmet': ['Warthog', 'ClonePilotWarthog'],
  'Grey Darkside Trooper Armor': ['Grey Darkside Trooper', null], 'White Darkside Trooper Armor': ['White Darkside Trooper', null], 'Red Darkside Trooper Armor': ['Red Darkside Trooper', null], 'Shadow Tech Armor': ['Shadow Tech', 'CloneShadowTech'],
  'Grand Officer Armor': ['Grand Officer', 'CloneGrandOfficer'], "Barrage's Armor": ['Barrage', 'FeralCloneHavoc'], "Hevy's Training Armor": ['Hevy', 'DominoSquad'],
  'Skeletal Clone Trooper Armor': ['Skeletal Clone Trooper', 'CloneSkeleton'], 'Pirate Jedi Coat': ['Pirate Jedi', 'PirateJediPurple'], 'Zillo Beast Suit': ['Zillo Beast Costume'], 'Life Day Clone Trooper Armor': ['Life Day Clone Trooper', 'CloneRedRibbon'], 'Nutcracker Clone Trooper Armor': ['Nutcracker Clone Trooper', 'CloneNutcracker'],
  "Cupid Clone's Armor": ['Cupid Clone Trooper', 'CupidTrooper'], "Petro's Gypsy Suit": ["Petro's Gypsy Outfit", 'PetroDisguse'], "Obi-Wan's Festive Robe": ['Festive Obi-Wan'],
  "Adi Gallia's Tunic": ['Adi Gallia', 'AdiGalia'], "Anakin Skywalker's Original Robes": ['Original Anakin Skywalker', null], 'Republic Diver Gloves': ['Diver Anakin Skywalker', 'AnakinScuba'], 'Shotem Jedi Robes': ['Ancient Shotem Jedi'], 'Shotem Master Robes': ['Ancient Shotem Master', null], 'Miko Jedi Tunic': ['Ancient Miko Jedi'],
  "Quinlan Vos' Jedi Robes": ['Quinlan Vos Gear'], "Ahsoka Tano's Original Tunic": ['Original Ahsoka Tano'], "Ahsoka Tano's Zygerrian Suit": ['Zygerrian Ahsoka Tano', 'AhsokaZygerrian'], "Saesee Tiin's Flight Gear": ['Aerial Saesee Tiin'], "Saesee Tiin's Robes": ['Saesee Tiin', 'SaeseeTiin'], 'Temple Guard Cloak': ['Jedi Temple Guard'],
  'Covert Anakin Tunic': ['Covert Anakin Skywalker', 'AnakinStealth'], 'Fiery Ahsoka Tunic': ['Fiery Ahsoka Tano'], 'Sassy Ahsoka Tunic': ['Sassy Ahsoka Tano'], 'Adept Ahsoka Tunic': ['Adept Ahsoka Tano'], 'Icy Anakin Tunic': ['Icy Anakin Skywalker'], 'Ancient Cobal Robes': ['Ancient Cobal Jedi'], 'Mestare Jedi Robes': ['Ancient Mestare Jedi', 'KatanaCrystal'],
  "Mustafar Anakin's Tunic": ['Mustafar Anakin Skywalker', 'AnakinMustafar'], "Kashyyyk Obi-Wan's Robes": ['Kashyyyk Obi-Wan Kenobi'], "Camo Obi-Wan's Robes": ['Camo Obi-Wan Kenobi'], "Obi-Wan Kenobi's Original Uniform": ['Original Obi-Wan Kenobi', null], "Cold Weather Plo's Suit": ['Cold Weather Plo Koon'], 'Ermi Jedi Robe': ['Ancient Ermi Jedi'],
  "Kalifa's Suit": ['Kalifa', 'Kalifa'], 'Dahgee Jedi Robes': ['Ancient Dahgee Jedi', 'ZebraCrystal'], 'Aquatic Obi-Wan Tunic': ['Aquatic Obi-Wan Kenobi'], "Fiery Obi-Wan's Tunic": ['Fiery Obi-Wan Kenobi'], "Cold Weather Kit Fisto's Suit": ['Cold Weather Kit Fisto', 'KitFistoSnowGear'], "Flanneled Cold Weather Kit Fisto's Suit": ['Flanneled Cold Weather Kit Fisto', 'KitFistoSnowGearV2'],
  'Simple Padawan Robes': ['Simple Padawan'], 'Green Padawan Robes': ['Green Padawan'], 'Long Padawan Robes': ['Long Padawan', 'Padawan3', [144]], "Bariss' Cloak": ['Bariss Offee', 'BarrissOffee'], 'Adept Jedi Cloak': ['Adept Jedi', 'SparkingCrystalBlue'], 'Jedi Champion Robe': ['Jedi Champion', 'LightsideAffiliation'],
  "Even Piell's Climbing Suit": ['Even Piell', 'EvenPiellClimbingSuit'],
  'Zygerrian Guard Uniform': ['Zygerrian Guard', 'ZygerrianGuard'], "Bo Katan's Death Watch Suit": ['Bo Katan'], "Krismo Sodi's Kage Uniform": ['Krismo Sodi'], "Pre Vizsla's Death Watch Armor": ['Pre Vizsla Death Watch Armor'], "Baron Papanoida's Suit": ['Baron Papanoida', 'ChairmanPapanoida'], "Satine's Royal Guard Armor": ["Satine's Royal Guard", 'SatineRoyalGuard'],
  'Mandalorian Secret Service Armor': ['Mandalorian Secret Service', 'MandalorianSecretService'], "Nightsister Ventress' Outfit": ['Nightsister Asajj Ventress'], "Garnac's Suit": ['Garnac', 'Garnac'], 'Mandalorian Deathwatch Suit': ['Mandalorian Deathwatch', 'MandalorianBlackSilver'], 'Mandalorian Mercenary Armor': ['Mandalorian Mercenary', 'MandalorianRedSilver'],
  'Death Watch Armor': ['Death Watch', 'Deathwatch'], "Captain Typho's Armor": ['Captain Typho', 'CaptainTypho'], 'Toydarian Royal Guard Uniform': ['Toydarian Royal Guard', 'ToydarianRoyalGuard'], 'Mandalorian Police Captain Armor': ['Mandalorian Police Captain', 'MandalorianPoliceCaptain'], 'Coruscant Engineer Uniform': ['Coruscant Engineer', 'CoruscantEngineer'],
  "Sochek's Suit": ['Sochek', 'Sochek'], "Captain Ackbar's Uniform": ['Captain Ackbar', 'CaptainAckbar'], 'Gungan Warrior Armor': ['Gungan Warrior', 'GunganWarrior'], "Boss Lyonie's Robes": ['Boss Lyonie', 'BossLyonie'], 'Balnab Hunter Suit': ['Balnab Hunter', 'BalnabWarrior'], 'Umbaran Suit': ['Umbaran Soldier'], "Hondo Ohnaka's Tunic": ['Hondo Ohnaka', 'HondoOhnaka'],
  "Nightsister's Robes": ['Nightsister', 'Nightsister'], "Mortis Father's Suit": ['Mortis Father', 'MortisFather'], "Major Rigosso's Suit": ['Major Rigosso', 'MajorRigosso'], 'Usk Bunker General Suit': ['Usk Bunker General', 'UmbaranGeneralPurple'], 'Grek Bunker General Suit': ['Grek Bunker General', 'UmbaranGeneralRed'], 'Umbaran General Suit': ['Umbaran General', 'UmbaranGeneralBlue'],
  "Gerrera's Suit": ['Gerrera Outfit'], 'Police Guard Armor': ['Police Guard', 'MandalorianPoliceGuard'], 'Craggy Pirate Suit': ['Craggy Pirate Outfit'], 'Weequay Pirate Suit': ['Weequay Pirate', 'WeequayPirate'], 'Black Sun Armor': ['Black Sun Foot Soldier'], 'Nikto Spacesuit': ['Nikto'], 'Ming Po Robe': ['Ming Po Villager Outfit', 'MingPoMalePatterned'], 'Ming Po Militia Suit': ['Ming Po Militia Outfit'],
  'Carlac Death Watch Elite Suit': ['Carlac Death Watch Elite', 'DeathwatchElite'], 'Orange Death Watch Commander Suit': ['Orange Death Watch Commander', 'DeathWatchCommanderOrange'], 'Super Commando Captain Armor': ['Super Commando Captain'], 'Camouflaged Death Watch Armor': ['Camouflaged Death Watch', 'MandalorianGreenCamo'], 'Gold Death Watch Armor': ['Gold Death Watch', 'MandalorianGold'],
  "Vicious Savage's Pants": ['Vicious Savage'], 'Byzantium Sith Agent Suit': ['Byzantium Sith Agent', null], 'Carmine Sith Agent Suit': ['Carmine Sith Agent', null], 'Gray Sith Agent Suit': ['Gray Sith Agent', null], 'Scoundrel Suit': ['Scoundrel', 'LandoGreen'], 'Smuggler Vest': ['Smuggler', 'HanSoloBiker'],
  'Senator Ballroom Garb': ['Senator Ballroom', 'NabooBallroom'], "Admiral Yularen's Uniform": ['Admiral Yularen', 'WullfYularen', [181, 139]], "Orn Free Taa's Robes": ['Orn Free Taa', 'OrnFreeTaa'], "Republic Technician's Jumpsuit": ['Republic Technician'], 'General Snow Uniform Coat': ['General Snow Uniform', 'GeneralSnow'],
  "Han Solo's Outfit": ['Han Solo'], "Lando Calrissian's Suit": ['Lando Calrissian', 'LandoCalrissian'],
  'Bravis Sith Suit': ['Ancient Bravis Sith Gear'], 'Savek Sith Suit': ['Ancient Savek Sith'], "Moralo Eval's Prison Outfit": ["Moralo Eval's Prison Outfit"], "Count Dooku's Original Robes": ['Original Count Dooku'], "Osi Sobeck's Suit": ['Commander Osi Sobeck', 'OsiSobek'], "Asajj Ventress' Battle Suit": ['Asajj Ventress'],
  "Separatist Scientist's Coat": ['Separatist Scientist'], "Mina Bonteri's Suit": ['Mina Bonteri'], "Savage Opress' Armor": ['Savage Opress', 'Savage'], "Darth Sidious' Robes": ['Darth Sidious', 'DarthSidious'], 'Sith Infiltrator Armor': ['Sith Infiltrator', 'DarkForcePhase01'], 'Sith Marauder Robe': ['Sith Marauder', 'DarkForcePhase03'], 'Sith Inquisitor Suit': ['Sith Inquisitor', 'DarkForcePhase02'],
  'Sith Warrior Robe': ['Sith Warrior', null], 'Crimson Kofun Armor': ['Crimson Kofun Outfit'], 'Crimson Prowler Suit': ['Crimson Prowler', null],
  "Mara Jade's Battle Suit": ['Mara Jade'], 'Clone Trooper Diver Suit': ['Clone Trooper Diver', 'CloneDiver', [], 'Clone Trooper Gear'], "Commander Stone's Armor": ['Commander Stone', 'CommanderStone', [], 'Clone Trooper Gear'], "Captain Keeli's Armor": ['Captain Keeli', 'CaptainKeeli', [], 'Clone Trooper Gear'],
  'Azure Death Watch Commander Suit': ['Azure Death Watch Commander', 'DeathWatchCommanderAqua', [], 'Planetary Forces Gear'], 'Byzantium Death Watch Commander Suit': ['Byzantium Death Watch Commander', 'DeathWatchCommanderPlum', [], 'Planetary Forces Gear'], 'Cobalt Death Watch Commander Suit': ['Cobalt Death Watch Commander', 'DeathWatchCommanderBlue', [], 'Planetary Forces Gear'],
  'Republic Fleet Officer Uniform': ['Republic Fleet Officer', 'ImperialOfficer', [181, 139], 'Republic Gear'], 'Senatorial Naboo Bodysuit': ['Senatorial Naboo', 'PadmeBodySuit', [], 'Republic Gear'],
};
// not sets: pieces that belong to another one above, and things that were never sold and have no picture
const NOT = new Set(['Clone Gunner Helmet', 'Rusty Padawan Boots', 'Republic Fleet Officer Gloves']);
// The weapon that goes with a suit. That sets had one, a text says of the Cupid Clone Trooper's ("helmet, gloves, armor, boots, and bow"); Embo, Bossk, Savage Opress, the Shadow Tech and others hold theirs in the set's picture.
// Whose it is: its name, or that of its files (Wield_BlasterRifle_BowCaster_Embo). A character's other suits get the same one: that is ours. Suits nothing names a weapon for have none.
const WEAPONS = {
  213: ['Clone Trooper'], 240: ['Commander Cody', 'Commander Cody Phase II'], 244: ['Captain Rex', 'Aerial Captain Rex', 'Captain Rex Phase II', 'Captain Rex Onderon Outfit'], 239: ['Blinged-Out Trooper'],
  216: ['Commander Jet', 'Flamethrower Clone Trooper'], 217: ['Clone Trooper Gunner'], 218: ['Desert Trooper'], 2399: ['Skeletal Clone Trooper'], 2571: ['Shadow Tech'], 3108: ['Grand Officer'], 3726: ['Felucian Commando'], 1674: ['Cupid Clone Trooper'],
  222: ['Adi Gallia'], 223: ['Original Anakin Skywalker', 'Anakin Skywalker', 'Covert Anakin Skywalker', 'Icy Anakin Skywalker', 'Mustafar Anakin Skywalker'], 233: ['Mace Windu'], 512: ['Ancient Shotem Jedi'], 3788: ['Ancient Shotem Master'], 509: ['Ancient Miko Jedi'], 1436: ['Quinlan Vos Gear'],
  220: ['Original Ahsoka Tano', 'Ahsoka Tano', 'Zygerrian Ahsoka Tano', 'Fiery Ahsoka Tano', 'Sassy Ahsoka Tano', 'Adept Ahsoka Tano', 'Tranquil Ahsoka'], 1459: ['Ahsoka Tano'], 1792: ['Saesee Tiin', 'Aerial Saesee Tiin'], 516: ['Ancient Cobal Jedi'], 510: ['Ancient Mestare Jedi'],
  234: ['Original Obi-Wan Kenobi', 'Obi-Wan Kenobi', 'Kashyyyk Obi-Wan Kenobi', 'Camo Obi-Wan Kenobi', 'Aquatic Obi-Wan Kenobi', 'Fiery Obi-Wan Kenobi'], 232: ['Plo Koon', 'Cold Weather Plo Koon'], 515: ['Ancient Ermi Jedi'], 513: ['Shaak Ti'], 231: ['Luminara Unduli'], 1148: ['Ancient Dahgee Jedi'],
  229: ['Kit Fisto', 'Cold Weather Kit Fisto', 'Flanneled Cold Weather Kit Fisto'], 236: ['Simple Padawan'], 508: ['Bariss Offee'], 2862: ['Kofun Jedi', 'Crimson Kofun Outfit'], 3735: ['Forgotten Jedi'], 3835: ['Jedi Exile'], 3133: ['Jedi Champion'], 227: ['Jocasta Nu'], 511: ['Sulon Jedi', 'Kyle Katarn'], 3209: ["Petro's Gypsy Outfit"],
  506: ['Embo'], 238: ['Aurra Sing'], 1409: ['Assassin Aurra Sing'], 248: ['Cad Bane'], 2654: ["Cad Bane's Fugitive Outfit"], 2734: ['Quarzite Boba Fett'], 3783: ['Subtram Hunter'], 237: ['Asajj Ventress', 'Bounty Hunter Asajj Ventress', 'Nightsister Asajj Ventress'], 2659: ["Rako Hardeen's Fugitive Outfit"],
  3143: ['Corrupt Warlord'], 2789: ['Bossk'], 215: ['Boba Fett'], 247: ['Senatorial Naboo'], 243: ['Medical Officer'], 2513: ['Zygerrian Guard'], 224: ['Pre Vizsla', 'Pre Vizsla Death Watch Armor'], 1327: ['Ion Papanoida'], 1353: ["Satine's Royal Guard"], 1624: ['Nightsister'], 507: ['Death Watch'],
  253: ['Tusken Raider'], 518: ['Pink Tusken Raider'], 2337: ['Gungan Warrior'], 2391: ['Balnab Hunter'], 2448: ['Umbaran Soldier'], 2808: ['Major Rigosso'], 2819: ['Usk Bunker General'], 2815: ['Grek Bunker General'], 3158: ['Gerrera Outfit'], 3637: ['Black Sun Foot Soldier'], 3085: ['Ming Po Militia Outfit'],
  2764: ['Darth Maul'], 219: ['Zabrak Sith'], 514: ['Ancient Bravis Sith Gear'], 517: ['Ancient Savek Sith'], 225: ['Original Count Dooku'], 1632: ['Savage Opress'], 1656: ['Vicious Savage'], 235: ['Darth Sidious'], 3118: ['Sith Warrior'], 3045: ['Sith Infiltrator'], 3044: ['Sith Marauder'], 2938: ['Sith Inquisitor'], 3721: ['Crimson Prowler'],
  230: ['Luke Skywalker'], 246: ['Han Solo'], 252: ['Tamtel Skreej'], 245: ['Rebel Pilot'],
};
const garment = / (?:Body Suit|Battle Suit|Armor|Suit|Robes?|Tunic|Jacket|Vest|Uniform|Outfit|Cloak|Coat|Jumpsuit|Duster|Garb|Spacesuit)$/;
const pictureOf = (alias) => (numbers.has('icon_set_wear_' + alias?.toLowerCase()) ? alias : null);
for (const g of groups) {
  const a = g[0], own = GEAR[a.name], late = a.file === 'unreleased'; if (NOT.has(a.name)) continue;
  const picture = own && own[1] !== undefined ? own[1] : g.map((x) => pictureOf(x.texture_alias)).find(Boolean);
  if (g.length < 2 && !own) continue;
  if (late && !own && !picture) continue;
  const things = [...g.map((x) => +x.icon_set_id), ...(own?.[2] ?? [])];
  if (late && !things.some((x) => sold.has(x))) continue;
  if (late && !own && !g.every((x) => sold.has(+x.icon_set_id))) continue;
  if (own?.[1] && !pictureOf(own[1])) throw new Error('no picture ' + own[1]);
  add('Wearables Shop', own?.[3] ?? CATEGORY[a.file], own?.[0] ?? a.name.replace(garment, '').replace(/['’]s?$/, ''), picture && 'icon_set_wear_' + picture, things);
}

const order = [...new Set(Object.values(CATEGORY))]; out['Wearables Shop'].sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));

const suits = new Map(out['Wearables Shop'].flatMap((c) => c[1]).map((s) => [s[1], s])); let armed = new Set();
for (const [id, names] of Object.entries(WEAPONS)) for (const n of names) {
  if (!sold.has(+id) || !suits.has(n)) throw new Error(`weapon ${id} for ${n}: no such ${sold.has(+id) ? 'set' : 'thing in the shop'}`);
  suits.get(n)[2].push(+id); armed.add(n);
}
console.log(`${armed.size} suits with a weapon; without: ${[...suits.keys()].filter((n) => !armed.has(n)).join(', ')}`);

// The blade each lightsaber came with (Oxide's default_sabers.yaml): the set's fourth entry { hilt: [shape, crystal] }, and `blade` of every hilt in custom.json, for when it is equipped. By set, for two hilts can share a number: Kyle Katarn's is yellow, the Sulon Jedi's blue.
{
  const file = join(ROOT, 'web/assets/ui/custom.json'), data = JSON.parse(readFileSync(file)), parts = {}, text = (f) => readFileSync(join(from, 'config', f), 'utf8');
  for (const hand of ['primary', 'secondary']) for (const f of ['hilts', 'blades', 'colors'])
    for (const m of text(`items/gear/weapons/saber_customizations/${hand}/${f}.yaml`).matchAll(/^# *(.+?)\r?\n- guid: (\d+)[^]*?icon_set_id: (\d+)/gm)) parts[m[2]] = { name: m[1], icon: +m[3] };
  const came = [...text('default_sabers.yaml').matchAll(/hilt_item_guid: (\d+)\s+shape_item_guid: (\d+)\s+color_item_guid: (\d+)/g)].map((m) => m.slice(1).map((n) => parts[n])).filter(([h]) => h);
    // Four blades that build-custom.mjs does not have; model, texture and effect as in their .adr files. All use the tapered blade.
  const old = (x) => (typeof x === 'object' ? x.id : x) < 980000, glb = data.items.find((x) => x.name === 'Tapered Beam Crystal').glb;
  data.items = data.items.filter(old); data.shapes = data.shapes.filter(old);
  [['Unstable Tapered Beam Crystal', 416, 'weapon_unstable.xml'], ['Compressed Tapered Beam Crystal', 409, 'weapon_compressed.xml'], ['Kashyyyk Crystal', 1996, 'weapon_kashyyk.xml'], ['Gungan Crystal', 2142, 'Gungan_Bubbles.xml', 'Wield_LightsaberBlade_Gungan_Core.dds']]
    .forEach(([name, icon, effect, tex], i) => { data.items.push({ id: 980001 + i, name, slot: 10, icon, glb, effect, ...(tex && { tex }) }); data.shapes.push(980001 + i); });
  for (const f of ['weapon_kashyyk.xml', 'Gungan_Bubbles.xml']) copyFileSync(join(ROOT, 'extracted/xml', f), join(ROOT, 'web/assets/effects', f));
  const custom = data.items, OURS = { 'Ancient Darksaber Crystal': 'Ancient Darksaber', 'Forked Crystal': 'Forked' }, ours = (slot, name) => custom.find((x) => x.slot === slot && x.name === (OURS[name] ?? name))?.id;
  const bladeOf = (id, name) => {
    const all = came.filter(([h]) => h.icon === id), [, shape, gem] = all.find(([h]) => h.name.startsWith(name)) ?? all[0] ?? [], b = [ours(10, shape?.name), ours(11, gem?.name)];
    if (!b[0] || !b[1]) throw new Error(`no blade for ${name}: ${shape?.name}, ${gem?.name}`);
    return b;
  };
  for (const x of custom) if (x.slot === 7 && !x.weapon) x.blade = bladeOf(x.id, x.name);
  writeFileSync(file, JSON.stringify(data));
  for (const s of suits.values()) {
    const blades = {};
    for (const id of s[2]) {
      if (!custom.some((x) => x.id === id && x.slot === 7 && !x.weapon)) continue;
      blades[id] = bladeOf(id, s[1]);
    }
    if (Object.keys(blades).length) { s[3] = blades; console.log(`  ${s[1]}: ${Object.values(blades).map((b) => b.map((x) => custom.find((c) => c.id === x)?.name ?? x).join(', ')).join(' + ')}`); }
  }
}

// ---- furniture ---- [category, name, picture, which files]
const F = 'icon_item_furniture_set_', built = (n) => new RegExp(`^BuildingSet${n}_`), SHIPS = 'MiniShips_';
const HOUSE = [
  ['Furniture', 'Coruscant Diplomat Set', F + 'coruscanthc', /^CoruscantHighClass_(?!MaceWindow)/], ['Furniture', 'Lower City Coruscant Set', F + 'coruscantlc', /^CoruscantLowClass_/], ['Furniture', 'Dueling Chamber', F + 'dueling_chamber', /^DuelingChamber_/],
  ['Furniture', 'Gungan Set', F + 'gungan', /^Gungan_/], ['Furniture', 'Orto Plutonia Set', F + 'iceplanet', /^IcePlanet_/], ['Furniture', 'Kashyyyk', F + 'kashyyk', /^Kashykk_/], ['Furniture', 'Mon Calamari Set', F + 'moncalamari', /^MonCalamari_(?!TrophyCase)/],
  ['Furniture', 'Naboo Royalty Set', F + 'naboo_royalty', /^Naboo_/], ['Furniture', 'Party Deck Set', F + 'partydeck', /^PartyDeck_/], ['Furniture', 'Starship Set', F + 'starship', /^Starship_/], ['Furniture', 'Mandalorian Set', F + 'mandalore', /^Mandalore_/],
  ['Furniture', 'Cruiser Furniture Set I', F + 'starship01', /^Cargo_(Ramp|Catwalk|Bulkhead)/], ['Furniture', 'Cruiser Furniture Set II', F + 'starship02', /^Cargo_(Crate|Footlocker)/], ['Furniture', 'Cruiser Furniture Set III', F + 'starship03', /^Cargo_(Pillar|Bars)/], ['Furniture', 'Cruiser Furniture Set IV', F + 'starship04', /^Cargo_(Window|Canister|LightGlobe|Spotlight)/],
  ['Furniture', 'Jedi Temple Lounge Set', F + 'lounge', /^Lounge_/], ['Furniture', 'Jedi Temple Main Hall Set', F + 'mainhall', /^JediHallway_/], ['Furniture', 'Jedi Temple Archives Set', F + 'archives', /^Archives_/], ['Furniture', 'Jedi Temple War Room Set', F + 'warroom', /^WarRoom_(?!Holotable_?02)/],
  ['Furniture', 'Jedi Temple Hangar Set', F + 'hangar', /^Hangar_/], ['Furniture', 'Jedi Temple Training Room Set I', F + 'training_room_set01', /^TrainingRoom_(?!Screen|Poster)/], ['Furniture', 'Jedi Temple Training Room Set II', F + 'training_room_set02', /^TrainingRoom_(Screen|Poster)/],
  ['Furniture', 'Jedi Temple Workshop Set', F + 'workshop', /^Workshop_/], ['Furniture', 'Jedi Veranda Furniture', F + 'veranda02', /^Veranda_/], ['Furniture', 'Umbaran Furniture Pieces', F + 'umbaran', /^Umbara_(?!TrophyCase)/], ['Furniture', 'Felucian Set', F + 'felucia', /^Felucia_/],
  ['Furniture', "Max Rebo's DJ Set", F + 'maxrebodjconsole', /^DJSet_/], ['Furniture', 'Carlac Furniture Set', F + 'carlac', /^Carlac_/], ['Furniture', 'Sith Furniture Set', F + 'sith', /^Sith_/], ['Furniture', 'Kaminoan Set', F + 'kamino', /^Kamino_/], ['Furniture', 'Onderon Rebel Furniture Set', F + 'onderon', /^Onderon_/],
  ['Furniture', 'Alderaan Set', null, /^Alderaan_/], ['Furniture', 'Huttese Set', null, /^Hutta_/],
  ['Building Materials', 'Standard Construction Set', null, /^BuildingSetGeneric_.*_Default0/], ['Building Materials', 'Red Standard Construction Set', null, /^BuildingSetGeneric_.*_Red/], ['Building Materials', 'Blue Standard Construction Set', null, /^BuildingSetGeneric_.*_Blue/], ['Building Materials', 'Gold Standard Construction Set', null, /^BuildingSetGeneric_.*_Gold/],
  ['Building Materials', 'Mustafar Construction Set', null, built('Mustafar')], ['Building Materials', 'Ryloth Construction Set', null, built('Ryloth')], ['Building Materials', 'Kamino Construction Set', null, built('Kamino')], ['Building Materials', 'Asteroid Construction Set', F + 'asteroid', built('Asteroid')], ['Building Materials', 'Umbaran Construction Set', null, built('Umbara')],
  ['Building Materials', 'Carlac Construction Set', null, built('Carlac')], ['Building Materials', 'Sith Construction Set', null, built('Sith')], ['Building Materials', 'Character Themed Construction Set', null, /^BuildingSetCharacters_.*_(Rex|Cody)/], ['Building Materials', 'Character Themed Construction Set II', null, /^BuildingSetCharacters_.*_(Fives|Wolffe)/],
  ['Building Materials', 'Character Themed Construction Set III', null, /^BuildingSetCharacters_.*_(Gregor|Neyo)/], ['Building Materials', 'Stairs Pack I', null, /^StairSet_/], ['Building Materials', 'Flat Panels Pack III', 'icon_item_furniture_walls_pack03', /^Panels_/], ['Building Materials', 'Repulsorlift Platforms', F + 'repulsorliftplatforms', /^Platforms_(Scrolling|Square)/],
  ['Building Materials', 'Mustafar Terrain Set', null, /^EnvironmentSetMustafar_/], ['Building Materials', 'Felucia Terrain Set', null, /^EnvironmentSetFelucia_/], ['Building Materials', 'Geonosis Terrain Set', null, /^EnvironmentSetGeonosis_/],
  ['Decorations', 'Republic Heroes Minis Set I', 'icon_miniatures_set_republic_heroes', /^MiniFigures_(Anakin|CaptainRex|Obiwan|Yoda)/], ['Decorations', 'Confederacy Villains Minis I', 'icon_miniatures_set_confederacy_villains', /^MiniFigures_(Asajj|CountDooku|DarthSidious|GeneralGrievous|Poggle)/],
  ['Decorations', 'Republic Ship Minis Set I', 'icon_miniatures_set_republic_ships', new RegExp(`^${SHIPS}(Jedi|Republic|StarfighterHyper|Torrent|YWing)`)], ['Decorations', 'Confederacy Ship Minis I', 'icon_miniatures_set_confederacy_ships', new RegExp(`^${SHIPS}(Banking|DroidControl|TradeFed|Vulture)`)],
  ['Decorations', 'Clone Trooper Decoration Pack', F + 'clonetrooperdecpack', /^Fatheads_(CloneTrooper|Cody|CommanderStone|Rex)/], ['Decorations', 'Bounty Hunters Decoration Pack I', F + 'bountyhuntersdecpack', /^Fatheads_(Aura|Boba|C21|Latts)/],
  ['Decorations', 'Potted Galactic Plants I', F + 'plants', [2622, 2623, 2624, 2625]], ['Decorations', 'Galactic Potted Plants II', F + 'plants02', [2726, 2727, 2728, 2729]],
  ...[['Anti-Air', 'AntiAir'], ['ARC Trooper', 'ArcTrooper'], ['Blaster', 'BlasterTurret'], ['Deactivator'], ['Energy Converter', 'EnergyConverter'], ['Energy Generator', 'EnergyGenerator'], ['Gravity Well', 'GravityWellProjector'], ['Ion Cannon', 'IonCannon'], ['Ion Repeater', 'IonRepeater'], ['Missile', 'MissileTurret'], ['Mortar Cannon', 'MortarCannon'], ['Particle Beam', 'ParticleBeam'],
    ['Power Surger', 'PowerSurger'], ['Repeating Blaster', 'RepeatingBlaster'], ['Thermal Grenade', 'ThermalGrenadeTurret'], ['Turbolaser Battery', 'TurbolaserBattery']].map(([n, f = n]) => ['Turrets', n + ' Turrets', null, new RegExp(`^Turrets_${f}_`)]),
];
// Numbers of our own (900000 and up) are things the original never gave one to: they were not sold.
const furniture = [...files].flatMap(([id, f]) => { const m = /^Icon_Item_Furniture_(.+?)(?:_64)?\.dds$/i.exec(f); return m && sold.has(id) && !/^Set_/.test(m[1]) ? [[id, m[1]]] : []; });
for (const [category, name, picture, which] of HOUSE) {
  if (picture && !numbers.has(picture)) throw new Error('no picture ' + picture);
  add('Housing Shop', category, name, picture, Array.isArray(which) ? which : furniture.filter(([, f]) => which.test(f)).map(([id]) => id));
}

// ---- pictures ----
const art = join(ROOT, 'web/art/ui/sourceart'); let made = 0; const pictures = {};      // of furniture sets: the shop shows the picture large
for (const [shop, list] of Object.entries(out)) for (const [id] of list.flatMap((c) => c[1])) { const f = files.get(id), png = join(art, f.replace(/\.dds$/i, '.png')); if (shop === 'Housing Shop') pictures[id] = f.replace(/\.dds$/i, '.png'); if (!existsSync(png)) { execFileSync('magick', [join(DDS, f) + '[0]', png]); made++; } }
const tables = join(ROOT, 'web/Runtime/Client/Resources/Images');
for (const [f, line] of [['images.txt', ([id, n]) => `${id}^${n}`], ['ImageSetMappings.txt', ([id]) => `${id}^6^${id}`]]) {
  const old = readFileSync(join(tables, f), 'utf8').split('\r\n').filter((l) => l && !/^97\d{4}\^/.test(l));
  writeFileSync(join(tables, f), [...old, ...extra.map(line)].join('\r\n') + '\r\n');
}
writeFileSync(join(ROOT, 'web/assets/ui/sets.json'), JSON.stringify({ shops: out, pictures }));
for (const [shop, list] of Object.entries(out)) console.log(`${shop}: ${list.map(([n, l]) => `${n} ${l.length}`).join(', ')}`);
console.log(`${made} new pictures\nnot in the texts (${ours.length}): ${ours.join(', ')}\nwithout a picture of their own (${plain.length}): ${plain.join(', ')}\nthe same things as another: ${double.join(', ')}\nincomplete, left out if gear (${short.length}): ${short.join(', ')}`);
console.log('pictures without a set: ' + [...numbers].filter(([k, id]) => /^icon_set_wear_/.test(k) && !seen.has(id)).map(([k]) => k.slice(14)).join(', '));
trimPictures();
