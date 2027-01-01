// Puts the art the original Flash windows load by number where they look for it:
//   web/Runtime/Client/Resources/Images/*.txt  (number -> file name tables, from the packs)
//   web/art/ui/sourceart/<name>.png            (converted from extracted/dds; needs ImageMagick)
import { trimPictures } from './build-pictures.mjs';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..'), TXT = join(ROOT, 'extracted/txt'), DDS = join(ROOT, 'extracted/dds');
const tables = join(ROOT, 'web/Runtime/Client/Resources/Images'), art = join(ROOT, 'web/art/ui/sourceart');
mkdirSync(tables, { recursive: true }); mkdirSync(art, { recursive: true });
const crlf = (f) => readFileSync(join(TXT, f), 'utf8').replace(/\r?\n/g, '\r\n');   // the windows split on CRLF
writeFileSync(join(tables, 'images.txt'), crlf('Images.txt'));
writeFileSync(join(tables, 'ImageSetMappings.txt'), crlf('ImageSetMappings.txt'));

const WANT = /^(minigame_(logo|icon)_[a-z_]+_145x60|activity_cat_[a-z_]+_256x98|ui_icon_mkpl_[a-z_]+|ui_icon_chat_channel_[a-z]+_32|affiliation_icons_lightside_32|icon_hud_[a-z_]+|profile_(?:hero|quote|hobbie|icon_pool)_\w+|ui_social_pt\w+icon_32|icon_quiz_question\d+_(?:64x64|result\d_251x420)|icon_trophy_\w+|icon_game_\w+|icon_emote_(wave|bow|laugh|nod_yes|point|fist_pump|cry)|icon_dance_01_64)\.dds$/i;     // skips the translated copies
// the pictures of the minigames' stages, by number
const STAGE_ART = new Set(Object.values(JSON.parse(readFileSync(join(ROOT, 'web/assets/ui/stages.json')))).flatMap((g) => g.stages.flatMap((x) => [x.icon, x.picture])).map(String));
const stageArt = new Set(readFileSync(join(TXT, 'Images.txt'), 'latin1').split(/\r?\n/).map((l) => l.split('^')).filter((r) => STAGE_ART.has(r[0])).map((r) => r[1].toLowerCase()));
const files = readdirSync(DDS).filter((f) => WANT.test(f) || stageArt.has(f.toLowerCase()));
// The menu tabs draw their icon at half size, so the 32-pixel ones are doubled.
for (const f of files) execFileSync('magick', [join(DDS, f) + '[0]', ...(/^ui_icon_mkpl_.*_32\.dds$/i.test(f) ? ['-filter', 'Mitchell', '-resize', '64x64'] : []), join(art, f.replace(/\.dds$/i, '.png'))]);
console.log(`UI art: ${files.length} images -> ${art}`);

// ---- shop stock ----
// Every item icon in the packs, sorted into the Veranda's shops: web/assets/ui/store.json + the icons.
// The item list itself lived on the server. Names and the prices of looks are those of tools/oxide-items.json (see build-oxide.mjs) where it knows the item;
// the other names are read from the icon file names, and the other prices are ours.
const rows = (f) => readFileSync(join(TXT, f), 'latin1').split(/\r?\n/).map((l) => l.split('^'));
const imageName = new Map(rows('Images.txt').filter((r) => +r[0]).map((r) => [r[0], r[1]]));
const real = new Map(readdirSync(DDS).map((f) => [f.toLowerCase(), f]));
const words = (s) => s.replace(/_?Default\d*$/i, '').replace(/([a-z])([A-Z0-9])|(\d)([A-Z][a-z])/g, '$1$3 $2$4').replace(/_/g, ' ').replace(/\b0(\d)\b/g, '$1').replace(/\s+/g, ' ').trim();
// shop, category, price range, file name pattern (its first group is the item's name)
const STOCK = [
  ['Lightsaber Shop', 'Single Hilts', 900, /^Wield_LightsaberHiltStandard_(.+)/], ['Lightsaber Shop', 'Double Hilts', 1400, /^Wield_LightsaberHiltDouble_(.+)/],
  ['Lightsaber Shop', 'Other Hilts', 1200, /^Wield_LightsaberHilt[A-Za-z]*_(.+)/],
  ['Droid Shop', 'Astromechs', 1500, /^Char_(AstroMech.+)/], ['Droid Shop', 'Droids', 1200, /^Char_(.*Droid.*)/], ['Droid Shop', 'Pets', 1000, /^Char_(.+)/],
  ['Droid Shop', 'Droid Parts', 400, /^Cust_((?:AstroMech|MouseDroid|PitDroid|\w*Droid).*)/],
  ['Speeder Bike Shop', 'Speeders', 2500, /^(?:Furniture|Vehicle|Mount)_((?:Speeder|Swoop|Podracer).*)/], ['Speeder Bike Shop', 'Starships', 3000, /^Ship_(.+)/],
  ['Speeder Bike Shop', 'Model Ships', 600, /^Furniture_(?:ShipPack|MiniShips)_(?:\d+_)?(.+)/],
  ['Wearables Shop', 'Headgear', 500, /^Wear_\w+?_\w+?_Head_(.+)/], ['Wearables Shop', 'Outfits', 800, /^Wear_\w+?_\w+?_Body_(.+)/],
  ['Wearables Shop', 'Gloves', 250, /^Wear_\w+?_\w+?_Hands_(.+)/], ['Wearables Shop', 'Boots', 300, /^Wear_\w+?_\w+?_Feet_(.+)/], ['Wearables Shop', 'Weapons', 700, /^Wield_(.+)/],
  ...[['Clone', 'Clone'], ['Human', 'Human'], ['Pantoran', 'Pantoran'], ['Togruta', 'Togruta'], ["Twi'lek", 'Twilek'], ['Trandoshan', 'Trandoshan'], ['Zabrak', 'Zabrak']]
    .map(([label, k]) => ['Customize', label, 350, new RegExp(`^Cust_(${k}.+)`)]),
  ['Housing Shop', 'Building Sets', 450, /^Furniture_BuildingSet(.+)/], ['Housing Shop', 'Outdoors', 400, /^Furniture_(?:EnvironmentSet|(?=Plants))(.+)/],
  ['Housing Shop', 'Defenses', 900, /^Furniture_((?:Turrets|Onderon).*)/], ['Housing Shop', 'Decorations', 200, /^Furniture_((?:Fatheads|BattleScar|MiniFig|Halloween|WookieLifeDay|Party|Banner|Poster).*)/],
  ['Housing Shop', 'Temple', 550, /^Furniture_((?:Lounge|WarRoom|Hangar|Club|TrainingRoom|DuelingChamber|Veranda|Archives|Workshop).*)/], ['Housing Shop', 'Furniture', 500, /^Furniture_(.+)/],
];
const KNOWN = JSON.parse(readFileSync(join(ROOT, 'tools/oxide-items.json')));
const shops = {}, seen = new Set(); let count = 0, named = 0;
// Some icons (the speeders among them) are missing from the tables: give those numbers of our own, in our copy only.
const maps = rows('ImageSetMappings.txt'), listed = new Set([...imageName.values()].map((f) => f.toLowerCase())), more = [];
for (const [low, f] of real) if (/^icon_item_.+_64\.dds$/.test(low) && !listed.has(low)) { const id = String(900000 + more.length); imageName.set(id, f); maps.push([id, '6', id]); more.push([id, f]); }
writeFileSync(join(tables, 'images.txt'), crlf('Images.txt').replace(/\s*$/, '\r\n') + more.map(([id, f]) => `${id}^${f}\r\n`).join(''));
writeFileSync(join(tables, 'ImageSetMappings.txt'), crlf('ImageSetMappings.txt').replace(/\s*$/, '\r\n') + more.map(([id]) => `${id}^6^${id}\r\n`).join(''));
for (const [set, type, image] of maps) {
  const file = real.get(imageName.get(image)?.toLowerCase()), key = /^Icon_Item_(.+)_64\.dds$/i.exec(file ?? '')?.[1];
  if (type !== '6' || !key || seen.has(key)) continue;
  const line = STOCK.find(([, , , re]) => re.test(key)); if (!line) continue;
  seen.add(key);
  const [shop, category, price, re] = line;
  // "AnakinTunic_Anakin" -> "Anakin Tunic"; keep the variant when it says something new
  const [main, ...rest] = re.exec(key)[1].split(/_(?=[^_]+$)/), extra = rest.filter((r) => !main.toLowerCase().includes(r.toLowerCase()));
  const spread = [...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 9;
  const known = KNOWN[set]; if (known) named++;
  ((shops[shop] ??= {})[category] ??= []).push([+set, known?.[0] ?? words([main, ...extra].join('_')), known?.[1] || Math.round(price * (0.7 + spread * 0.1) / 4.7 / 5) * 5]);   // under 1000: the window cuts off a fourth digit
  const png = join(art, imageName.get(image).replace(/\.dds$/i, '.png'));
  if (!existsSync(png)) execFileSync('magick', [join(DDS, file), png]);
  count++;
}
mkdirSync(join(ROOT, 'web/assets/ui'), { recursive: true });
writeFileSync(join(ROOT, 'web/assets/ui/store.json'), JSON.stringify(shops));
console.log(`shops: ${count} items, ${named} with their real names; ` + Object.entries(shops).map(([s, c]) => `${s}: ${Object.entries(c).map(([n, l]) => n + ' ' + l.length).join(', ')}`).join(' | '));
trimPictures();                                          // the tables the page hands out follow from these
