// Build a single skinned character.glb from the pack: the GR2 skeleton (45 bones) +
// the default Human (Jedi) DME parts, bound by Jenkins-hashed bone names, plus (added
// below) decoded locomotion AnimationClips. The HumanMale art is authored Y-up (Maya;
// ArtToolInfo UpVector 0,1,0) and the mesh stands along +Y, so no axis flip is needed;
// a root node only spins the rig 180 deg about Y so it faces -Z (Three's forward).
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseDme, remapSkinToSkeleton } from './dme.mjs';
import { loadGR2 } from './gr2.mjs';
import { oaat } from './jenkins.mjs';
import { Glb, CT } from './glb.mjs';
import { buildClips } from './anim.mjs';

const EXTRACT = join(import.meta.dirname, '../extracted');
const DME = join(EXTRACT, 'dme'), GR2 = join(EXTRACT, 'gr2');
const OUT = join(import.meta.dirname, '../web/assets/glb/char');
mkdirSync(OUT, { recursive: true });

const ddsReal = new Map();
for (const f of readdirSync(join(EXTRACT, 'dds'))) ddsReal.set(f.toLowerCase(), f);
const resolveTex = (n) => (n ? (ddsReal.get(n.toLowerCase()) || n) : null);

// Third entry: draw calls to keep. Each part ships alternative pieces the game toggles per
// outfit (long/mid/short sleeves and trouser legs; skin and boot shafts hidden by cloth).
// Drawing them all at once makes the layers poke through each other when he moves.
const PARTS = [
  ['body',  'Char_HumanMaleBody_LOD0', [0, 2, 7, 8, 9, 10]],
  ['head',  'Char_HumanMaleHead_LOD0'],
  ['tunic', 'Wear_Human_Male_Body_SimpleGi_LOD0', [0, 1, 2, 5]],
  ['boots', 'Wear_Human_Male_Feet_Boots_LOD0', [1]],
  // the player's own hat: the padawan helmet, in its grey "Padawan1" colour
  ['helmet', 'Wear_Human_Male_Head_YounglingHelmet_LOD0'],
];
// locomotion clips -> movement states (name : gr2). The mapping follows the
// game's own table in Char_HumanMaleBody.adr (loc_walk, loc_run, Loc_Sprint, ...).
const CLIPS = {
  idle: { gr2: 'Char_HumanMaleBody_Loc_Stand' },
  walk: { gr2: 'Char_HumanMaleBody_Loc_Walk' },
  run:  { gr2: 'Char_HumanMaleBody_Loc_Run' },
  sprint: { gr2: 'Char_HumanMaleBody_Loc_Sprint' },
  jump: { gr2: 'Char_HumanMaleBody_Loc_Jump', loop: false, hipY: 1.0 },
  fall: { gr2: 'Char_HumanMaleBody_Loc_Fall', hipY: 1.0 },
  land: { gr2: 'Char_HumanMaleBody_Loc_Land', loop: false },
  // Double jump: the game's somersault opens the lightsaber fall clip (three turns, then he floats). This is the last turn
  // and the opening out. The clip carries its own height, so bring the hips down to where the other clips have them.
  flip: { gr2: 'Char_HumanMaleBody_Com_Lightsaber_Standard_Fall', loop: false, part: [0.645, 1.3], lower: 1.1 },
  // emotes, started from the widget on the left of the screen
  ...Object.fromEntries(['Wave', 'Bow', 'Laugh', 'DanceBasic1', 'NodYes', 'Point', 'FistPump', 'Cry'].map((n) => ['emo_' + n, { gr2: 'Char_HumanMaleBody_Emo_' + n, loop: false }])),
  emo_ClassChange: { gr2: 'Char_HumanMaleBody_Class_ChangeBattleClass', loop: false },          // on choosing another battle class
};

// --- skeleton (bind pose): the upright Stand rig, authored Y-up. (The Dead rig's bind
// pose is a prone death pose, which would lay the character down with no clip to stand him.)
const skelSrc = loadGR2(join(GR2, 'Char_HumanMaleBody_Loc_Stand.gr2'));
const bones = skelSrc.root.Skeletons[0].Bones;
const names = bones.map(b => b.Name);
console.log(`skeleton: ${bones.length} bones`);

// Inverse binds come from the MESH, not the GR2: the DME parts were modelled on a symmetric
// rig, while the GR2's rest pose is the clip's own posed skeleton (knees ~7cm off).
// Binding to the latter bends the mesh out of shape in every frame.
const bodyDme = parseDme(readFileSync(join(DME, PARTS[0][1] + '.dme')));
const bindByHash = new Map(bodyDme.bones.map(b => [b.namehash, b.invBind]));
const invBind = bones.map(b => {
  const m = bindByHash.get(oaat(b.Name));
  if (!m) throw new Error('no mesh bind for bone ' + b.Name);
  return m;
});

const glb = new Glb();

// bone nodes
const boneNode = bones.map((b, i) => glb.node({
  name: b.Name,
  translation: b.Transform.position.map(Number),
  rotation: b.Transform.orientation.map(Number),
  scale: [b.Transform.scaleShear[0], b.Transform.scaleShear[4], b.Transform.scaleShear[8]].map(Number),
}));
bones.forEach((b, i) => {               // wire children
  if (b.ParentIndex >= 0) {
    const pn = glb.json.nodes[boneNode[b.ParentIndex]];
    (pn.children ||= []).push(boneNode[i]);
  }
});
const rootBone = boneNode[bones.findIndex(b => b.ParentIndex < 0)];

// inverse bind matrices accessor (MAT4, in joint order)
const ibm = [];
for (const m of invBind) ibm.push(...m);
const ibmAcc = glb.accessor(ibm, 'MAT4', CT.FLOAT);
const skin = glb.skin({ joints: boneNode, inverseBindMatrices: ibmAcc, skeleton: rootBone });

// --- parts ---
const meshNodes = [];
const partInfo = [];
for (const [slot, name, keep] of PARTS) {
  const dme = parseDme(readFileSync(join(DME, name + '.dme')));
  // head's facial bones aren't in the body rig: rigidly attach them to the head bone
  const fallback = slot === 'head' || slot === 'helmet' ? Math.max(0, names.indexOf('head')) : 0;
  if (keep) for (const mesh of dme.meshes) {
    const shown = keep.map(k => dme.drawCalls[k]);
    const visible = (v) => shown.some(d => v + mesh.vBase >= d.vOff && v + mesh.vBase < d.vOff + d.vCnt);
    const kept = [];
    for (let i = 0; i < mesh.indices.length; i += 3)
      if (visible(mesh.indices[i])) kept.push(mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]);
    mesh.indices = new Uint32Array(kept);
  }
  // the head was exported with its own 'root', which sits at the body's spineUpper
  if (slot === 'head') for (const b of dme.bones) if (b.namehash === oaat('root')) b.namehash = oaat('spineUpper');
  const rep = remapSkinToSkeleton(dme, names, fallback);
  const prims = [];
  for (const mesh of dme.meshes) {
    const attributes = {};
    const mn = [Infinity,Infinity,Infinity], mx = [-Infinity,-Infinity,-Infinity];
    for (let i = 0; i < mesh.positions.length; i += 3) for (let j = 0; j < 3; j++) {
      const v = mesh.positions[i+j]; if (v<mn[j]) mn[j]=v; if (v>mx[j]) mx[j]=v;
    }
    attributes.POSITION = glb.accessor(mesh.positions, 'VEC3', CT.FLOAT, { min: mn, max: mx }, 34962);
    if (mesh.normals) attributes.NORMAL = glb.accessor(mesh.normals, 'VEC3', CT.FLOAT, {}, 34962);
    if (mesh.uvs) attributes.TEXCOORD_0 = glb.accessor(mesh.uvs, 'VEC2', CT.FLOAT, {}, 34962);
    if (mesh.uv1) attributes.TEXCOORD_1 = glb.accessor(mesh.uv1, 'VEC2', CT.FLOAT, {}, 34962);
    if (mesh.joints) {
      attributes.JOINTS_0 = glb.accessor(mesh.joints, 'VEC4', CT.USHORT, {}, 34962);
      attributes.WEIGHTS_0 = glb.accessor(mesh.skinWeight, 'VEC4', CT.FLOAT, {}, 34962);
    }
    const idx = glb.accessor(mesh.indices, 'SCALAR', CT.UINT, {}, 34963);
    const mat = { pbrMetallicRoughness: { baseColorFactor: [1,1,1,1], metallicFactor: 0, roughnessFactor: 1 }, doubleSided: true };
    const dds = resolveTex(mesh.texture);
    if (dds) { mat.extras = { dds }; if (mesh.material) {
      const { ao, glow, def } = mesh.material;
      Object.assign(mat.extras, { def }, ao && mesh.uv1 && { ao: resolveTex(ao) }, glow && { glow: resolveTex(glow) });
    } }
    prims.push({ attributes, indices: idx, material: glb.material(mat) });
  }
  const meshIdx = glb.mesh({ primitives: prims, name: slot });
  meshNodes.push(glb.node({ name: slot, mesh: meshIdx, skin }));
  partInfo.push({ slot, name, bonesMatched: `${rep.matched}/${rep.total}`, misses: rep.misses.length });
  console.log(`${slot}: ${name} -> ${dme.meshes.length} mesh(es), bones ${rep.matched}/${rep.total}` + (rep.misses.length?` (misses ${rep.misses.length})`:''));
}

// Face -Z: the rig is already Y-up, so just spin it 180 deg about Y (quat [0,1,0,0]).
// Skinning ignores mesh-node transforms, so only the skeleton root is parented here;
// the meshes deform to follow it.
const upRoot = glb.node({ name: 'CharacterRoot', rotation: [0, 1, 0, 0], children: [rootBone] });
glb.json.scenes[0].nodes = [upRoot, ...meshNodes];

// --- animations: decode the locomotion clips ---
const clipMeta = buildClips(glb, CLIPS, GR2, names, boneNode);

writeFileSync(join(OUT, 'character.glb'), glb.build());
writeFileSync(join(OUT, 'character.json'), JSON.stringify({
  name: 'HumanMalePadawan', glb: 'char/character.glb', parts: partInfo, clips: clipMeta,
}, null, 2));

// The woman: her own proportions and her own animations, on the same bones. Only skeleton and clips; web/src/looks.js puts body, head and clothes on.
{
  const own = loadGR2(join(GR2, 'Char_HumanFemaleBody_Loc_Stand.gr2')).root.Skeletons[0].Bones, hips = own.find((b) => b.Name === 'COG').Transform.position.map(Number)[1], g = new Glb();
  const node = own.map((b) => g.node({ name: b.Name, translation: b.Transform.position.map(Number), rotation: b.Transform.orientation.map(Number) }));
  own.forEach((b, i) => { if (b.ParentIndex >= 0) (g.json.nodes[node[b.ParentIndex]].children ||= []).push(node[i]); });
  g.json.scenes[0].nodes = [node[own.findIndex((b) => b.ParentIndex < 0)]];
  const clips = Object.fromEntries(Object.entries(CLIPS).map(([n, c]) => [n, { ...c, gr2: c.gr2.replace('HumanMale', 'HumanFemale'), ...(c.hipY && { hipY: hips }) }]));
  buildClips(g, clips, GR2, own.map((b) => b.Name), node);
  writeFileSync(join(OUT, 'character_female.glb'), g.build());
}
console.log(`wrote character.glb (${(glb.build().length/1024|0)} KB) + character.json; clips: ${clipMeta.map(c=>c.name).join(', ')}`);
