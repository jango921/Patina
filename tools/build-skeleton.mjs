// Extract the HumanMale skeleton (bind pose + inverse-bind matrices) to JSON.
// Source: any Char_HumanMaleBody_*.gr2 (all share the same 46-bone rig).
import { writeFileSync } from 'node:fs';
import { loadGR2 } from './gr2.mjs';

const src = process.argv[2] || 'extracted/gr2/Char_HumanMaleBody_Loc_Stand.gr2';
const out = process.argv[3] || 'web/assets/glb/char/skeleton.json';

const { root } = loadGR2(src);
const skel = root.Skeletons[0];
const bones = skel.Bones.map((b) => {
  const t = b.Transform, ss = t.scaleShear;
  return {
    name: b.Name,
    parent: b.ParentIndex,
    pos: t.position.map((x) => +x.toFixed(6)),
    quat: t.orientation.map((x) => +x.toFixed(6)),              // x,y,z,w
    scale: [ss[0], ss[4], ss[8]].map((x) => +x.toFixed(6)),     // diagonal of 3x3
    inverseBind: b.InverseWorldTransform.map((x) => +x.toFixed(6)), // 4x4 column-major
  };
});
const data = { source: src.split('/').pop(), upAxis: 'Z', boneCount: bones.length, bones };
writeFileSync(out, JSON.stringify(data));
console.log(`wrote ${out}: ${bones.length} bones (Z-up), from ${data.source}`);
console.log('roots:', bones.filter((b) => b.parent < 0).map((b) => b.name).join(', '));
