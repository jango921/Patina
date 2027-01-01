// Everything the player can change about himself: species, features, clothes, weapons, lightsabers.
//   web/assets/glb/cust/<part>.glb   converted from the packs, all on the player's own skeleton
//   web/assets/ui/custom.json        what there is to choose (read by web/src/looks.js)
// Run after build-ui.mjs (it uses store.json). Which choices belong to a species, their textures and icons come from the
// packs; the tints are read off the original icons; prices are ours.
import { trimPictures } from './build-pictures.mjs';
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { parseDme, remapSkinToSkeleton } from './dme.mjs';
import { readAdr } from './adr.mjs';
import { loadGR2 } from './gr2.mjs';
import { oaat } from './jenkins.mjs';
import { Glb, CT } from './glb.mjs';
import { buildClips } from './anim.mjs';
import { readSounds } from './adr-sounds.mjs';
import { ATTACKS, ATTACKS_FEMALE } from './attacks.mjs';
import { shotOf } from './shots.mjs';

const ROOT = join(import.meta.dirname, '..'), EX = join(ROOT, 'extracted'), OUT = join(ROOT, 'web/assets/glb/cust'), ART = join(ROOT, 'web/art/ui/sourceart');
mkdirSync(OUT, { recursive: true }); mkdirSync(ART, { recursive: true });
const index = (d) => new Map(readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), f]));
const DDS = index('dds'), DME = index('dme'), ADR = index('adr');
const dds = (n) => (n ? DDS.get(n.toLowerCase()) ?? null : null);

// ---- icons: number of the original picture set for a file ----
const rows = (f) => readFileSync(join(EX, 'txt', f), 'latin1').split(/\r?\n/).map((l) => l.split('^'));
const imageId = new Map(rows('Images.txt').filter((r) => r[1]).map((r) => [r[1].toLowerCase(), r[0]]));
const setOf = new Map(rows('ImageSetMappings.txt').filter((r) => r[1] === '6').map((r) => [r[2], +r[0]]));
const extra = [];
const shopExtra = new Map(readFileSync(join(ROOT, 'web/Runtime/Client/Resources/Images/images.txt'), 'utf8').split('\r\n').map((l) => l.split('^')));   // the shop's numbers for icons the game did not list
function icon(...names) {
  for (const n of names) for (const f of [`${n}_64.dds`, `${n}.dds`]) {
    const file = dds(f); if (!file) continue;
    let set = setOf.get(imageId.get(file.toLowerCase()));
    if (!set) { set = 960000 + extra.length; extra.push([set, file]); imageId.set(file.toLowerCase(), String(set)); setOf.set(String(set), set); }   // shipped but not listed: a number of our own
    const png = join(ART, file.replace(/\.dds$/i, '.png'));
    if (!existsSync(png)) execFileSync('magick', [join(EX, 'dds', file) + '[0]', png]);
    return set;
  }
  console.warn('no icon', names[0]); return 0;
}
icon('icon_nullset');                                     // the empty picture (set 1213) for the "None" choices
const iconColor = (n) => execFileSync('magick', [join(EX, 'dds', dds(n + '.dds')) + '[0]', '-gravity', 'center', '-crop', '40%x40%+0+0', '-alpha', 'off', '-resize', '1x1!', '-format', '%[fx:p{0,0}.r] %[fx:p{0,0}.g] %[fx:p{0,0}.b]', 'info:']).toString().split(' ').map(Number);
const words = (s) => s.replace(/([a-z])([A-Z0-9])|(\d)([A-Z][a-z])/g, '$1$3 $2$4').replace(/[_&]/g, (c) => (c === '&' ? ' & ' : ' ')).replace(/\bLt\b/, 'Light').replace(/\bDrk\b/, 'Dark').replace(/\s+/g, ' ').trim();

// ---- models ----
// Men and women have the same bones, each their own proportions. What is made next is made for `bones`.
const rigOf = (body) => ({ bones: loadGR2(join(EX, `gr2/${body}_Loc_Stand.gr2`)).root.Skeletons[0].Bones, bind: new Map(parseDme(readFileSync(join(EX, `dme/${body}_LOD0.dme`))).bones.map((b) => [b.namehash, b.invBind])) });
const RIGS = { Male: rigOf('Char_HumanMaleBody'), Female: rigOf('Char_HumanFemaleBody') };
let bones, names, bodyBind;
const make = (sex) => { ({ bones, bind: bodyBind } = RIGS[sex]); names = bones.map((b) => b.Name); };
make('Male');
const skeleton = (glb) => {
  const node = bones.map((b) => glb.node({ name: b.Name, translation: b.Transform.position.map(Number), rotation: b.Transform.orientation.map(Number), scale: [0, 4, 8].map((k) => +b.Transform.scaleShear[k]) }));
  bones.forEach((b, i) => { if (b.ParentIndex >= 0) (glb.json.nodes[node[b.ParentIndex]].children ||= []).push(node[i]); });
  return { node, root: node[bones.findIndex((b) => b.ParentIndex < 0)] };
};
const models = new Map();                                 // .adr name -> { file, adr }
const made = new Set();
// Smooth normals for the blades' glow shells, which come without.
function normals({ positions: p, indices }) {
  const n = new Float32Array(p.length), at = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  for (let i = 0; i < indices.length; i += 3) {
    const t = [indices[i], indices[i + 1], indices[i + 2]], [a, b, c] = t.map(at), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const v of t) for (let k = 0; k < 3; k++) n[v * 3 + k] += f[k];
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]); if (l > 1e-12) for (let k = 0; k < 3; k++) n[i + k] /= l; else n[i + 1] = 1; }
  return n;
}
// whole: made on the full body rig (bodies, outfits, gloves, boots); show: draw calls to use, where the game's own regions do not say
function part(name, { whole, show, skinned = true } = {}) {
  if (models.has(name)) return models.get(name);
  const adr = readAdr(join(EX, 'adr', ADR.get(name.toLowerCase() + '.adr')));
  let f = adr.model; while (f && !DME.has(f.toLowerCase()) && f.length > 8) f = f.slice(1);
  if (!DME.has(f.toLowerCase())) throw new Error('no model for ' + name);
  const real = DME.get(f.toLowerCase()), out = real.replace(/(_LOD0)?\.dme$/i, '') + '.glb', it = { file: 'cust/' + out, adr };
  models.set(name, it);
  if (made.has(out)) return it;
  made.add(out);
  const m = parseDme(readFileSync(join(EX, 'dme', real))), glb = new Glb();
  let skin, sk;
  if (skinned) {
    if (show) for (const mesh of m.meshes) {
      const on = show.map((k) => m.drawCalls[k]), seen = (v) => on.some((d) => v + mesh.vBase >= d.vOff && v + mesh.vBase < d.vOff + d.vCnt), kept = [];
      for (let i = 0; i < mesh.indices.length; i += 3) if (seen(mesh.indices[i])) kept.push(...mesh.indices.slice(i, i + 3));
      mesh.indices = new Uint32Array(kept);
    }
    if (!whole) {
      // parts made on the small head rig: its "root" is the body's upper spine, and some sit around their own origin
      if (m.bones.length < 30) for (const b of m.bones) if (b.namehash === oaat('root')) b.namehash = oaat('spineUpper');
      const own = m.bones.find((b) => b.namehash === oaat('head'))?.invBind, to = bodyBind.get(oaat('head'));
      if (own) for (const mesh of m.meshes) for (let v = 0; v < mesh.positions.length; v++) mesh.positions[v] += own[12 + v % 3] - to[12 + v % 3];
    }
    remapSkinToSkeleton(m, names, whole ? 0 : names.indexOf('head'));
    sk = skeleton(glb);
    const ibm = bones.flatMap((b) => [...bodyBind.get(oaat(b.Name))]);
    skin = glb.skin({ joints: sk.node, inverseBindMatrices: glb.accessor(ibm, 'MAT4', CT.FLOAT), skeleton: sk.root });
  }
  const primitives = m.meshes.filter((x) => x.indices.length).flatMap((mesh) => {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    mesh.positions.forEach((v, k) => { mn[k % 3] = Math.min(mn[k % 3], v); mx[k % 3] = Math.max(mx[k % 3], v); });
    const attributes = { POSITION: glb.accessor(mesh.positions, 'VEC3', CT.FLOAT, { min: mn, max: mx }, 34962) };
    mesh.normals ??= normals(mesh);
    if (mesh.normals) attributes.NORMAL = glb.accessor(mesh.normals, 'VEC3', CT.FLOAT, {}, 34962);
    if (mesh.uvs) attributes.TEXCOORD_0 = glb.accessor(mesh.uvs, 'VEC2', CT.FLOAT, {}, 34962);
    if (skinned) { attributes.JOINTS_0 = glb.accessor(mesh.joints, 'VEC4', CT.USHORT, {}, 34962); attributes.WEIGHTS_0 = glb.accessor(mesh.skinWeight, 'VEC4', CT.FLOAT, {}, 34962); }
    // one piece for each set of regions, so that what is covered by other clothes can be left out
    const pieces = new Map();
    for (let i = 0; i < mesh.indices.length; i += 3) { const r = mesh.region?.[mesh.indices[i]] ?? 0; if (!pieces.has(r)) pieces.set(r, []); pieces.get(r).push(...mesh.indices.slice(i, i + 3)); }
    return [...pieces].map(([region, list]) => ({ attributes, indices: glb.accessor(new Uint32Array(list), 'SCALAR', CT.UINT, {}, 34963),
      material: glb.material({ doubleSided: true, pbrMetallicRoughness: { metallicFactor: 0 }, extras: { dds: dds(mesh.texture), def: mesh.material?.def, ...(region && { region }) } }) }));
  });
  const mesh = glb.node({ name, mesh: glb.mesh({ primitives, name }), ...(skinned && { skin }) });
  glb.json.scenes[0].nodes = [...(skinned ? [sk.root] : []), mesh];
  writeFileSync(join(OUT, out), glb.build());
  return it;
}
// A weapon with moving parts (the bows): on its own few bones, with how it stands ("idle") and shoots ("attack").
function rigged(name) {
  const it = part(name, { skinned: false }), { files } = readSounds(join(EX, 'adr', ADR.get(name + '.adr'))), GR2 = index('gr2'), file = (n) => GR2.get(files[n] + '.gr2').slice(0, -4);
  const idle = file('loc_stand'), attack = file(Object.keys(files).find((n) => /^com_[a-z]+_attack1$/.test(n)));
  const m = parseDme(readFileSync(join(EX, 'dme', DME.get(it.adr.model.toLowerCase())))), rig = loadGR2(join(EX, 'gr2', attack + '.gr2')).root.Skeletons[0].Bones, own = rig.map((b) => b.Name);
  const glb = new Glb(), bind = new Map(m.bones.map((b) => [b.namehash, b.invBind]));
  const node = rig.map((b) => glb.node({ name: b.Name, translation: b.Transform.position.map(Number), rotation: b.Transform.orientation.map(Number) }));
  rig.forEach((b, i) => { if (b.ParentIndex >= 0) (glb.json.nodes[node[b.ParentIndex]].children ||= []).push(node[i]); });
  remapSkinToSkeleton(m, own, 0);
  const skin = glb.skin({ joints: node, inverseBindMatrices: glb.accessor(own.flatMap((n) => [...bind.get(oaat(n))]), 'MAT4', CT.FLOAT), skeleton: node[0] });
  const primitives = m.meshes.map((mesh) => {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    mesh.positions.forEach((v, k) => { mn[k % 3] = Math.min(mn[k % 3], v); mx[k % 3] = Math.max(mx[k % 3], v); });
    return { attributes: { POSITION: glb.accessor(mesh.positions, 'VEC3', CT.FLOAT, { min: mn, max: mx }, 34962), NORMAL: glb.accessor(mesh.normals, 'VEC3', CT.FLOAT, {}, 34962), TEXCOORD_0: glb.accessor(mesh.uvs, 'VEC2', CT.FLOAT, {}, 34962),
      JOINTS_0: glb.accessor(mesh.joints, 'VEC4', CT.USHORT, {}, 34962), WEIGHTS_0: glb.accessor(mesh.skinWeight, 'VEC4', CT.FLOAT, {}, 34962) }, indices: glb.accessor(mesh.indices, 'SCALAR', CT.UINT, {}, 34963),
      material: glb.material({ doubleSided: true, pbrMetallicRoughness: { metallicFactor: 0 }, extras: { dds: dds(mesh.texture), def: mesh.material?.def } }) };
  });
  glb.json.scenes[0].nodes = [node[0], glb.node({ name, mesh: glb.mesh({ primitives, name }), skin })];
  buildClips(glb, { idle: { gr2: idle }, attack: { gr2: attack, loop: false } }, join(EX, 'gr2'), own, node);
  writeFileSync(join(OUT, it.file.slice(5)), glb.build());
  return it;
}
const looks = ({ adr }, slot) => Object.fromEntries((adr.swaps[0] ?? []).filter((s) => s.slot === slot && dds(s.name)).map((s) => [s.label, dds(s.name)]));

// ---- the choices ----
// Slot numbers: 15 to 18 are the game's own (EquipmentSlotDefinitions.txt); colours and the gender had none there, 21 to 23 are ours.
const GENDER = 23, FACE = 15, STYLE = 16, SKIN = 17, BEARD = 18, HAIRCOLOR = 21, EYES = 22;
const HILT = 7, SHAPE = 10, GEM = 11;
const PRICE = { species: 500, feature: 50 };
let next = 950000;
const items = [], groups = [];
const add = (it) => { items.push({ id: next++, ...it }); return items.at(-1); };
function group(race, name, slot, list, sex) {
  if (!list.length) return;
  groups.push({ id: 5000 + groups.length, race, name, slot, ...(sex === 'Female' && { gender: 'female' }), items: list.map((x) => x.id ?? add({ race, slot, price: PRICE.feature, ...(sex === 'Female' && { gender: 'female' }), ...x }).id) });
}

const EYE = ['Black', 'Blue', 'Brown', 'Green', 'Magenta', 'Purple', 'Red', 'Yellow'];
const eyes = (prefix, list) => list.map((c) => ({ name: words(c), icon: icon(`Icon_Item_Cust_Eye_Color_${prefix}${c}`), tint: iconColor(`Icon_Item_Cust_Eye_Color_${prefix}${c}`) }));
// The icons show the tint on grey hair, about 1.25 times darker (measured on the head tails, whose tint is in the model).
const tints = (prefix) => [...DDS.values()].filter((f) => f.startsWith(prefix)).map((f) => f.slice(0, -4)).map((f) => ({ name: words(f.slice(prefix.length)), icon: icon(f), tint: iconColor(f).map((v) => Math.min(1, v * 1.25)) }));

const RACES = [
  { key: 'Human', name: 'Human', style: 'Hair', styleName: 'Hair Style', hair: ['Hair Color', 'Icon_Item_Cust_Human_Hair_'], beards: true, skin: (l) => [`Icon_Item_Cust_Human_M_Skin_${l}`, `Icon_Item_Cust_Human_F_Skin_${l.replace('LightBrown', 'LtBrown')}`], first: { style: 'FauxHawk', skin: 'Peach', hair: 'Brown', eyes: 'Blue' } },
  { key: 'Pantoran', name: 'Pantoran', style: 'Hair', styleName: 'Hair Style', hair: ['Hair Color', 'Icon_Item_Cust_Pantoran_Hair_'], beards: true, skin: (l) => [`Icon_Item_Cust_Pantoran_M_Skin_${l}`], first: { style: 'Flattop', skin: 'Blue', hair: 'Purple', eyes: 'Yellow' } },
  { key: 'Togruta', name: 'Togruta', style: 'HeadTails', styleName: 'Head Tails', hair: ['Tail Color', 'Icon_Item_Cust_Togruta_HeadTails_'], skin: (l) => [`Icon_Item_Cust_Togruta_Skin_${l}`], first: { style: 'SpikeTop', skin: 'Orange', hair: 'Blue', eyes: 'Blue' } },
  { key: 'Trandoshan', name: 'Trandoshan', style: 'Spikes', styleName: 'Spikes', skin: (l) => [`Icon_Item_Cust_Trandoshan_Skin_${l}`], eyes: ['Trandoshan', ['Orange', 'Red', 'Teal', 'Yellow', 'YellowGreen']], body: 'Char_TrandoshanMaleBody', headKeep: [0, 1], first: { style: 'ShortSpikes', skin: 'Green', eyes: 'Orange' } },
  { key: 'Twilek', name: "Twi'lek", style: 'Tails', styleName: 'Head Tails', skin: (l) => [`Icon_Item_Cust_Twilek_Male_Skin_${l.replace('Grey', 'Gray')}`], first: { style: 'Plain', skin: 'Blue', eyes: 'Brown' } },
  { key: 'Zabrak', name: 'Zabrak', style: 'Horns', styleName: 'Horns', hair: ['Hair Color', 'Icon_Item_Cust_Human_Hair_'], skin: (l) => [`Icon_Item_Cust_Zabrak_Skin_${l}`], first: { style: 'Spiky', skin: 'Khaki', hair: 'Brown', eyes: 'Brown' } },
];
// Hers: where her icons are spelled differently, and what a new woman looks like (ours).
const HERS = { Human: { style: 'Short', skin: 'Peach', hair: 'Brown', eyes: 'Blue' }, Pantoran: { style: 'TopBun', skin: 'Blue', hair: 'Purple', eyes: 'Yellow' }, Togruta: { style: 'TanoTop', skin: 'Orange', hair: 'Blue', eyes: 'Blue' },
  Trandoshan: { style: 'ShortSpikes', skin: 'Green', eyes: 'Orange' }, Twilek: { style: 'Thin', skin: 'Blue', eyes: 'Brown' }, Zabrak: { style: 'Spiky', skin: 'Khaki', hair: 'Brown', eyes: 'Brown' } };
const races = {}, women = {};
function species(r, sex) {
  const human = part(`Char_Human${sex}Body`, { whole: true }), her = sex === 'Female', shared = (slot) => items.filter((x) => x.race === r.key && x.slot === slot && !x.gender);   // colours are the same for both
  const pre = `Cust_${r.key}${sex}_`, listed = [...ADR.values()].filter((f) => f.startsWith(pre)).map((f) => f.slice(0, -4));
  const body = r.body ? part(r.body.replace('Male', sex), { whole: true }) : human, head = part(`Char_${r.key}${sex}Head`, { show: r.headKeep });
  const bodyLooks = looks(body, 'texture'), headLooks = looks(head, 'texture'), first = items.length;
  add({ race: r.key, slot: 0, species: 1, name: r.name, icon: icon(`Icon_Species_${r.key}${sex}`), price: PRICE.species, ...(her && { gender: 'female' }) });
  if (r.hair) group(r.key, r.hair[0], HAIRCOLOR, her ? shared(HAIRCOLOR) : tints(r.hair[1]), sex);
  group(r.key, r.styleName, STYLE, listed.filter((f) => f.includes(`_${r.style}_`)).flatMap((f) => {
    const m = part(f), short = f.split('_').pop(), tex = looks(m, 'texture'), bySkin = Object.keys(tex).some((l) => l.startsWith(r.key));
    const pic = `Icon_Item_${pre}${r.style}_${short.replace('Curley', 'Curly').replace(/^(Left|Right)$/, '$1Side').replace(/^Thin$/, her ? 'Plain' : '$&').replace(/^BothSides$/, her ? 'Both' : '$&')}`;
    if (r.style !== 'HeadTails' && !dds(`${pic}_64.dds`)) return [];      // no icon: never offered
    if (r.style === 'HeadTails') return [short, short + (short === 'ForkTop' ? 'Silver' : short === 'SpikeTop' ? 'Plain' : 'Crown')].filter((l) => tex[l]).map((l) => ({ name: words(l), icon: icon(`${pic}_${l}`), glb: m.file, tex: tex[l], key: l }));
    return [{ name: words(short), icon: icon(pic), glb: m.file, key: short, ...(bySkin ? { bySkin: tex } : { tex: Object.values(tex)[0] }) }];
  }), sex);
  group(r.key, r.key === 'Trandoshan' ? 'Scale Color' : 'Skin Tone', SKIN, Object.keys(headLooks).filter((l) => bodyLooks[l]).map((l) => { const c = l.slice(r.key.length); return { name: words(c), key: l, icon: icon(...(her ? r.skin(c).map((n) => n.replace('_M_', '_F_').replace('_Male_', '_Female_').replace(/(_F_Skin_)LightBrown$/, '$1LtBrown')) : r.skin(c))), body: bodyLooks[l], head: headLooks[l] }; }), sex);
  if (r.beards && !her) group(r.key, 'Facial Hair', BEARD, listed.filter((f) => f.includes('_FacialHair_')).map((f) => { const m = part(f), short = f.split('_').pop(), none = short === 'CleanShaven';
    return { name: words(short), icon: none ? 1213 : icon(`Icon_Item_${f}`), ...(!none && { glb: m.file, tex: Object.values(looks(m, 'texture'))[0] }) }; }).sort((a, b) => !!a.glb - !!b.glb));
  // face markings; the Twi'leks wear theirs on the head tails
  const wear = r.key === 'Twilek' ? part(her ? 'Cust_TwilekFemale_Tails_Thin' : 'Cust_TwilekMale_Tails_Plain') : head, marks = looks(wear, 'ao'), look = new Map([...DDS.keys()].map((k) => [k, 1]));
  const pic = (l) => `Icon_Item_${pre}Overlay_${l.replace('Swirls', 'Swirly').replace('CrissCrossWraps', 'CrissCrossStraps')}`;
  const design = Object.entries(marks).filter(([l]) => l !== 'None' && look.has((pic(l) + '_64.dds').toLowerCase())).map(([l, tex]) => ({ name: words(l), icon: icon(pic(l)), overlay: tex }));
  if (design.length) group(r.key, r.key === 'Twilek' ? 'Tail Design' : 'Face Design', FACE, [{ name: 'None', icon: 1213 }, ...design], sex);
  group(r.key, 'Eye Color', EYES, her ? shared(EYES) : eyes(...(r.eyes ?? ['', EYE])), sex);
  const mine = [...items.slice(first), ...(her ? [...shared(HAIRCOLOR), ...shared(EYES)] : [])], want = her ? HERS[r.key] : r.first, find = (slot, k) => mine.find((x) => x.slot === slot && k && (x.key === k || x.key === r.key + k || x.name === words(k)))?.id ?? mine.find((x) => x.slot === slot)?.id;
  const start = {};
  for (const [slot, k] of [[STYLE, want.style], [SKIN, want.skin], [HAIRCOLOR, want.hair], [EYES, want.eyes], [FACE], [BEARD]]) { const id = find(slot, k); if (id) start[slot] = id; }
  (her ? women : races)[r.key] = { name: r.name, item: items[first].id, body: body.file, head: head.file, start };
}
for (const r of RACES) species(r, 'Male');

// ---- lightsabers ----
// Hilts are the shop's own items (same numbers), so what is bought there turns up here. A few plain ones everybody has.
const FREE = /Training|SpiralingHilt|PulsatingHilt_Pulsating_|UnstableHilt|KatanaHilt|Zebra/, stock = JSON.parse(readFileSync(join(ROOT, 'web/assets/ui/store.json')))['Lightsaber Shop'];
const fileOf = new Map([...setOf].map(([image, set]) => [set, image])), nameOf = new Map([...imageId].map(([f, id]) => [id, f]));
const hilts = [];
for (const [id, name] of Object.values(stock).flat()) {
  const f = nameOf.get(fileOf.get(id)), key = /^icon_item_(wield_lightsaberhilt.+)_64\.dds$/.exec(f)?.[1];
  const adr = [...ADR.keys()].map((a) => a.slice(0, -4)).filter((a) => key?.replace(/(katana|pulsating|spiraling|unstable)hilt_/, '$1_').startsWith(a + '_') || key === a).sort((a, b) => b.length - a.length)[0];
  if (!adr) { console.warn('no hilt model', name, f); continue; }
  const m = part(adr, { skinned: false }), tex = looks(m, 'texture'), label = Object.keys(tex).find((l) => key.endsWith('_' + l.toLowerCase()) || (/blue$/.test(key) && /Blue$/.test(l))) ?? Object.keys(tex)[0];
  const kind = /hilt(standard|double|reverse)/.exec(adr)[1];
  hilts.push({ id, name, slot: HILT, icon: id, glb: m.file, tex: tex[label], kind, class: { standard: 1, double: 7, reverse: 3 }[kind], ...(FREE.test(DDS.get(f)) && { free: 1 }) });
}
// ---- the other weapons ----
// Also the shop's own items. Some icons spell the model's name differently.
const SPELLED = { blasterrifle_bowcaster: 'blasterrifle_bowcasterembo', blasterrifle_deathwatch: 'blasterrifle_deathwatch_blasterrifle', pistol_dc17chromer: 'pistol_dc17chrome', pistol_steelapistol: 'pistol_steela', blasterrifle_pykeblaster: 'pistol_pyke' };
// How a weapon is held says its model's name, except for three whose items have another class in the server project's list
// (weapons.yaml); the models agree, they carry the animations of that class as well.
const CLASS = { 215: 'longrifle', 2924: 'pistol', 2925: 'pistol' };
// Its hand is in section 15 of its .adr. "One shot" launchers are held like the other hip guns but fire their own way: their .adr names that animation.
const hand = (b) => (b.includes('L_WIELD') ? 'L_wield' : 'R_wield');
// One model has a second .adr, for a look with effects of its own.
const GLOWING = { 2571: 'Wield_LongRifle_DC15AGlow.adr' };
const weapons = [], effects = new Set();
for (const [id, name] of JSON.parse(readFileSync(join(ROOT, 'web/assets/ui/store.json')))['Wearables Shop'].Weapons) {
  const f = nameOf.get(fileOf.get(id)) ?? extra.find(([set]) => set === id)?.[1].toLowerCase() ?? shopExtra.get(String(id))?.toLowerCase(), key = f?.replace(/^icon_item_wield_|(_64)?\.dds$/g, '');
  const other = Object.keys(SPELLED).find((k) => key?.startsWith(k + '_')), as = other ? key.replace(other, SPELLED[other]) : key;
  const adr = [...ADR.keys()].map((a) => a.slice(0, -4)).filter((a) => 'wield_' + as === a || `wield_${as}_`.startsWith(a + '_')).sort((a, b) => b.length - a.length)[0];
  if (!adr) { console.warn('no weapon model', name, f); continue; }
  const kind = CLASS[id] ?? adr.split('_')[1], from = join(EX, 'adr', ADR.get(adr + '.adr')), bone = hand(readFileSync(from));
  const attack = Object.keys(readSounds(from).files).some((n) => n.startsWith('com_heavyhipgunoneshot_')) ? 'heavyhipgunoneshot' : kind;
  const m = kind === 'bow' ? rigged(adr) : part(adr, { skinned: false }), tex = looks(m, 'texture'), label = Object.keys(tex).find((l) => key.endsWith('_' + l.toLowerCase())) ?? Object.keys(tex)[0];
  const own = !Object.keys(tex).some((l) => key.endsWith('_' + l.toLowerCase())) && ['_c', '_cg', '_ce'].map((e) => dds(`wield_${key}${e}.dds`)).find(Boolean);   // shipped, but not in the model's list
  const shot = /^(polearm|onehandgadget)$/.test(kind) ? null : shotOf(GLOWING[id] ? join(EX, 'adr', GLOWING[id]) : from, attack); if (shot) effects.add(shot.fx);
  weapons.push({ id, name, slot: HILT, icon: id, weapon: 1, glb: m.file, ...((own || label) && { tex: own || tex[label] }), kind, ...(bone !== 'R_wield' && { bone }), ...(attack !== kind && { attack }), ...(shot && { shot }) });
}
// ---- clothes ----
// The shop's own items again. A few of its icons are misspelled, or named after another model.
const TYPOS = [[/disguse/, 'disguise'], [/pumpkinhead(\w+)_halloweenpumpkinheads/, 'halloweenpumpkin$1_pumpkin$1'], [/onderonrexhelm/, 'onderonrexgoggles'], [/spacetrooperhelm_/, 'spacetrooperhelmet_'], [/supercommandocaptainsuit/, 'supercommandocaptainarmor'],
  [/darthmauls5gloves/, 'darthmauls5cuffs'], [/hands_deathwatchhelmet/, 'hands_carlacgloves'], [/clonecommanderneyo(gloves|boots)/, 'cloneseason4$1'], [/clonecommandercoltboots/, 'clonefivesseason4boots']];
const WEAR = { Headgear: ['head', 1], Gloves: ['hands', 2], Outfits: ['body', 3], Boots: ['feet', 4] };   // slots of EquipmentSlotDefinitions.txt
const iconFile = (id) => (nameOf.get(fileOf.get(id)) ?? extra.find(([set]) => set === id)?.[1] ?? shopExtra.get(String(id)))?.toLowerCase();
const keyOf = (id) => TYPOS.reduce((k, [a, b]) => k?.replace(a, b), /^icon_item_wear_[a-z]+_[a-z]+_(\w+?)(_64)?\.dds$/.exec(iconFile(id) ?? '')?.[1]);
const clothes = [], START = {}, none = [];
// One piece in the cut for one sex, or null if the game has none.
function cut(sex, id, name, where, slot, key) {
  const pre = `wear_human_${sex.toLowerCase()}_`;
  const adr = key && [...ADR.keys()].filter((a) => a.startsWith(`${pre}${where}_`)).map((a) => a.slice(pre.length, -4)).filter((a) => key === a || key.startsWith(a + '_')).sort((a, b) => b.length - a.length)[0];
  if (!adr) return null;
  const label = key.slice(adr.length + 1), whole = slot > 1;
  const find = (a) => { const f = ADR.get(`${pre}${a}.adr`); return f && readAdr(join(EX, 'adr', f)).swaps[0]?.find((s) => s.slot === 'texture' && s.label.toLowerCase() === label && dds(s.name)) && a; };
  const own = ['_c', '_cg', '_ca', '_ce'].map((e) => dds(`${pre}${key}${e}.dds`)).find(Boolean);
  const model = find(adr) ?? find(adr + 'glow') ?? adr, m = part(`Wear_Human_${sex}_` + model, { whole }), all = m.adr.swaps;
  const pick = (list) => { const t = (list ?? []).filter((s) => s.slot === 'texture' && dds(s.name)); return t.find((s) => s.label.toLowerCase() === label) ?? t.find((s) => own && dds(s.name) === own) ?? (own ? null : t[0]); };
  const look = pick(all[0]);   // models of two or more materials use the same picture for each
  if (!look && !own) console.warn('no look', sex, name, key);
  // hats and gloves come in the shape of each species' head and hands, where the game has them
  const fit = Object.fromEntries(RACES.filter((r) => r.key !== 'Human' && ADR.has(`wear_${r.key.toLowerCase()}_${sex.toLowerCase()}_${model}.adr`)).map((r) => { const p = part(`Wear_${r.key}_${sex}_${model}`, { whole }); return [r.key, p.file]; }).filter(([, f]) => f !== m.file));
  return { glb: m.file, hides: look?.hides ?? all[0]?.[0]?.hides ?? m.adr.hides, ...((look || own) && { tex: look ? dds(look.name) : own }), ...(Object.keys(fit).length && { fit }) };
}
for (const [shelf, [where, slot]] of Object.entries(WEAR)) for (const [id, name] of JSON.parse(readFileSync(join(ROOT, 'web/assets/ui/store.json')))['Wearables Shop'][shelf]) {
  const key = keyOf(id);
  const his = cut('Male', id, name, where, slot, key);
  if (!his) { none.push(name); continue; }
  const it = { id, name, slot, icon: id, wear: 1, ...his };
  if (key === 'head_younglinghelmet_grey' || key === 'body_simplegi_padawan1' || key === 'feet_boots_padawan1') { it.free = 1; START[slot] = id; }   // what a new padawan has on
  clothes.push(it);
}
console.log(`clothes ${clothes.length}, a new padawan's ${JSON.stringify(START)}; no model for: ${none.join(', ')}`);

const gems = [...DDS.values()].filter((f) => f.startsWith('Icon_Item_LS_Crystal_Color_')).map((f) => f.slice(0, -4)).map((f) => {
  const c = iconColor(f), top = Math.max(...c), name = words(f.slice(27)).replace('Lt ', 'Light '), dark = name === 'Black';
  return add({ name, slot: GEM, icon: icon(f), tint: dark ? [0.16, 0.12, 0.3] : c.map((v) => (name === 'Silver' ? v / top * 0.8 : (v / top) ** 1.4)), ...(dark && { dark }) });
}).map((x) => x.id);
// Shapes with a model of their own. Pulsing and unstable are the plain blade with an effect of the game's own (extracted/xml).
const BLADES = [['Basic', 'General', 'Standard'], ['Short', 'Yoda', 'Short'], ['Tapered', 'Tapered'], ['Katana', 'Katana'], ['Forked', 'Forked'], ['Darksaber', 'Darksaber'], ['Darksaber_Ancient', 'DarksaberAncient', 'Ancient Darksaber'], ['ZebraCrystal', 'Zebra_Stripe', 'Zebra Stripe'],
  ['Basic', 'Pulsing', 'Pulsing', 'weapon_pulsing.xml'], ['Basic', 'Unstable', 'Unstable', 'weapon_unstable.xml'],
  ['FX_Basic_Compressed', 'Compressed', 'Compressed', 'weapon_compressed.xml'], ['FX_Basic_Sparking', 'Sparking', 'Sparking', 'weapon_sparking.xml'], ['FX_Basic_Spiral', 'Spiral', 'Spiral', 'weapon_spiral.xml'],
  ['FX_Basic_Ring', 'Ring', 'Ring', 'weapon_ring.xml'], ['TaperedHalo', 'Halo', 'Halo', 'weapon_halo.xml'], ['FX_Basic_Buggy', 'Buggy', 'Buggy', 'weapon_buggy.xml']];   // new ones go last: saved choices are numbers
const shapes = BLADES.map(([adr, pic, name = words(pic), effect]) => add({ name, slot: SHAPE, icon: icon(`Icon_Item_LS_Crystal_${pic}`), glb: part(`Wield_LightsaberBlade_${adr}`, { skinned: false }).file, ...(effect && { effect }) }).id);
mkdirSync(join(ROOT, 'web/assets/effects'), { recursive: true });
for (const effect of [...BLADES.map((b) => b[3]), ...effects]) if (effect) writeFileSync(join(ROOT, 'web/assets/effects', effect), readFileSync(join(EX, 'xml', index('xml').get(effect.toLowerCase())), 'utf8').replace(/File="([^"]+)"/g, (all, n) => `File="${dds(n) ?? n}"`));   // with the pictures' real capitals

// ---- women ---- after everything else: saved choices are numbers
make('Female');
for (const r of RACES) species(r, 'Female');
for (const it of clothes) {
  const [where] = Object.values(WEAR).find(([, slot]) => slot === it.slot); it.her = cut('Female', it.id, it.name, where, it.slot, keyOf(it.id));
  if (!it.her) throw new Error("no woman's model for " + it.name);      // the game has one for every piece
}
make('Male');
// ---- the real names, and what a change of looks costs, where they are known (tools/build-oxide.mjs) ---- last: up to here the names are used to find things
const firstGem = items.find((x) => x.slot === GEM && x.name === 'Blue').id;
{
  const known = JSON.parse(readFileSync(join(ROOT, 'tools/oxide-items.json')));
  for (const x of [...items, ...hilts, ...weapons, ...clothes]) { const k = x.icon !== 1213 && known[x.icon]; if (!k) continue; if (!x.species) x.name = k[0]; if (x.price && k[1]) x.price = k[1]; }
}

// The gender itself. The game's own words for it (texts 2 and 3); that it can be changed in this window, and the price, are ours.
const genders = ['Male', 'Female'].map((sex) => add({ name: sex, slot: GENDER, price: PRICE.feature, icon: icon(`Icon_Species_Human${sex}`), sex: sex.toLowerCase() }).id);

// ---- how he, or she, stands and moves with a lit lightsaber ----
for (const sex of ['Male', 'Female']) {
  make(sex); const pre = `char_human${sex.toLowerCase()}body_loc_`, end = sex === 'Female' ? '_female' : '';
  const glb = new Glb(), { node, root } = skeleton(glb), clips = {}, GR2 = index('gr2');
  for (const [k, n] of [['standard', 'Standard'], ['reverse', 'Reverse'], ['double', 'DualBlade'], ['dual', 'DualWield']]) for (const [c, g] of [['idle', 'Stand'], ['run', 'Run']]) {
    const f = GR2.get(`${pre}lightsaber${n.toLowerCase()}_${g.toLowerCase()}.gr2`);
    if (f) clips[`${c}_${k}`] = { gr2: f.slice(0, -4) }; else console.warn('no stance', k, c);
  }
  // Loc_<kind>_Sprint in Char_HumanMaleBody.adr
  for (const [k, n] of [['standard', 'LightsaberStandard'], ['reverse', 'ReverseLightsaber'], ['double', 'DualBladeLightsaber'], ['dual', 'DualWieldLightsaber'], ...[...new Set(weapons.map((w) => w.kind))].map((k) => [k, k === 'longrifle' && sex === 'Male' ? 'LongRifle_HumanMale' : k])]) {
    const f = GR2.get(`${pre}sprint_${n.toLowerCase()}.gr2`);
    if (f) clips[`sprint_${k}`] = { gr2: f.slice(0, -4) };   // none for the gadgets
  }
  for (const k of new Set(weapons.map((w) => w.kind))) for (const [c, g] of [['idle', 'stand'], ['run', 'run'], ['walk', 'walk']]) {
    const f = GR2.get(`${pre}${k}_${g}.gr2`);
    if (f) clips[`${c}_${k}`] = { gr2: f.slice(0, -4) };   // no walk for the heavy ones, none at all for the gadgets
  }
  glb.json.scenes[0].nodes = [root];
  const meta = buildClips(glb, clips, join(EX, 'gr2'), names, node);
  writeFileSync(join(OUT, `stances${end}.glb`), glb.build());
  console.log(`stances ${sex}: ` + meta.map((m) => `${m.name} ${m.duration.toFixed(2)}s`).join(', '));
}

// ---- the attacks: action slot 1 ----
for (const [sex, list, end] of [['Male', ATTACKS, ''], ['Female', ATTACKS_FEMALE, '_female']]) {
  make(sex);
  const glb = new Glb(), { node, root } = skeleton(glb), clips = {}, GR2 = index('gr2');
  for (const [name, { gr2 }] of Object.entries(list)) clips[name] = { gr2: GR2.get(gr2 + '.gr2').slice(0, -4), loop: false };
  glb.json.scenes[0].nodes = [root];
  const meta = buildClips(glb, clips, join(EX, 'gr2'), names, node);
  writeFileSync(join(OUT, `attacks${end}.glb`), glb.build());
  console.log(`attacks ${sex}: ` + meta.map((m) => `${m.name} ${m.duration.toFixed(2)}s`).join(', '));
}

if (extra.length) {                                        // into the client's copies of the tables, replacing what an earlier run added
  const dir = join(ROOT, 'web/Runtime/Client/Resources/Images');
  for (const [f, line] of [['images.txt', ([id, n]) => `${id}^${n}`], ['ImageSetMappings.txt', ([id]) => `${id}^6^${id}`]]) {
    const old = readFileSync(join(dir, f), 'utf8').split('\r\n').filter((l) => l && !/^96\d{4}\^/.test(l));
    writeFileSync(join(dir, f), [...old, ...extra.map(line)].join('\r\n') + '\r\n');
  }
}
writeFileSync(join(ROOT, 'web/assets/ui/custom.json'), JSON.stringify({ races, women, genders, items: [...items, ...hilts, ...weapons, ...clothes], groups, hilts: hilts.map((h) => h.id), gems, shapes, start: { clothes: START, hilt: hilts.find((h) => h.free && /Training/.test(h.tex))?.id, gem: firstGem, shape: shapes[0] } }));
console.log(`${made.size} models, ${items.length + hilts.length} choices; ` + groups.map((g) => `${g.race} ${g.name} ${g.items.length}`).join(', '));
console.log(`hilts ${hilts.length} (${hilts.filter((h) => h.free).map((h) => h.name).join(', ')} free), crystals ${gems.length}, shapes ${shapes.length}`);
trimPictures();                                          // the tables the page hands out follow from these
