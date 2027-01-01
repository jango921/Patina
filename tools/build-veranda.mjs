// Build the Veranda hub: convert its DMEs to glB and emit a scene manifest.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { dmeToGlb } from './dme-to-glb.mjs';
import { readPlacements, dmeFor, buildSignFaces, linkDoors } from './veranda-doors.mjs';

// Resolve a DMAT texture name (often UPPERCASE) to the real on-disk filename case.
const ddsReal = new Map();
for (const f of readdirSync(join(import.meta.dirname, '../extracted/dds'))) ddsReal.set(f.toLowerCase(), f);
const resolveTex = (n) => ddsReal.get(n.toLowerCase()) || n;

const DME = join(import.meta.dirname, '../extracted/dme');
const GLB_OUT = join(import.meta.dirname, '../web/assets/glb');
const MANIFEST = join(import.meta.dirname, '../web/assets/veranda.scene.json');
mkdirSync(GLB_OUT, { recursive: true });

const all = readdirSync(DME).filter(f => f.endsWith('.dme'));
// Structure pieces are pre-placed in shared world space -> identity transform.
const structure = all.filter(f => /^JediTemple_Veranda_/i.test(f) && !/_(Fountain|Door)\.dme$/i.test(f));
// (Veranda_Door is never placed in the zone; the real leaves are JediHallway_Door, below.)
// Origin-centered props we place by hand.
const propFiles = all.filter(f => /^Furniture_Veranda_/i.test(f) || /^Waterfall_VerandaFountain/i.test(f) || /^JediTemple_Veranda_Fountain\.dme$/i.test(f));

function convert(fname, edit) {
  const { glb, model } = dmeToGlb(readFileSync(join(DME, fname)), resolveTex, typeof edit === 'function' ? edit : null);
  const out = fname.replace(/\.dme$/i, '.glb');
  writeFileSync(join(GLB_OUT, out), glb);
  return { glb: out, name: fname.replace(/\.dme$/i, ''), meshes: model.meshes.length, bbox: model.bbox };
}

console.log(`Converting ${structure.length} structure pieces...`);
const structOut = structure.map(convert);
console.log(`Converting ${propFiles.length} props...`);
const propOut = propFiles.map(convert);

// Hand placement for origin-centered props. Deck is at Y~22; terrace center ~x -16, z 10.
// Positions are tunable in the editor overlay at runtime.
const DECK_Y = 22.4; // top of FloorLeft/FloorRight
const placedProps = [];
const place = (name, pos, rot=[0,0,0], scale=1) => {
  const key = name.toLowerCase().replace(/_lod0$/, '');
  const p = propOut.find(o => o.name.toLowerCase().replace(/_lod0$/, '') === key);
  if (p) placedProps.push({ ...p, position: pos, rotation: rot, scale });
};
// Fountain: position from the zone file. (The zone has no loose benches or plants here.)
const FOUNTAIN = [-16.04, 23.23, 18.29];
place('JediTemple_Veranda_Fountain', FOUNTAIN);
place('Waterfall_VerandaFountain', [FOUNTAIN[0], FOUNTAIN[1] - 0.9, FOUNTAIN[2]]);

// Doors and door signs, at their original zone positions.
buildSignFaces();
const doorGlb = new Map();
for (const p of readPlacements()) {
  const { dme, edit } = dmeFor(p.name);
  if (!doorGlb.has(dme)) doorGlb.set(dme, convert(dme + '.dme', edit));
  placedProps.push({ ...doorGlb.get(dme), ...p });
  console.log(`  ${p.name} @ ${p.position.map(v => v.toFixed(2))}`);
}

const scene = {
  name: 'Veranda',
  generated: new Date().toISOString(),
  up: 'Y',
  // ForgeLight is left-handed/DirectX; flip handled in client (configurable).
  structure: structOut,
  props: placedProps,
  doors: linkDoors(placedProps),
  sky: {
    dome: 'Default_DomeGradient.dds',
    horizon: 'Ring_Coruscant.dds',
    horizonBottom: -17, horizonTop: 53,
    sun: { heading: 220, pitch: 35, color: [255,255,145], brightness: 1.1 },
    ambientBrightness: 2.5,
    fog: { color: [103,153,196] },
  },
  spawn: { position: [-16, DECK_Y + 1.7, 11], lookAt: [-16, DECK_Y + 1.7, 0] },
};
writeFileSync(MANIFEST, JSON.stringify(scene, null, 2));
console.log(`\nManifest -> ${MANIFEST}`);
console.log(`Structure: ${structOut.length} pieces, Props placed: ${placedProps.length}`);
const totalMeshes = [...structOut, ...propOut].reduce((a,b)=>a+b.meshes,0);
console.log(`Total glB meshes: ${totalMeshes}`);
