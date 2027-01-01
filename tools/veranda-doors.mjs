// Door leaves and lit door signs for the Veranda, placed from the original zone data.
//  * extracted/gcnk/JediTemple_*.gcnk: "GCNK", u32 ver, u32 rawSize, u32 packedSize, zlib data.
//    Object records are  name.adr\0, u8, pos(3f), 1f, yaw/pitch/roll(3f), 0f*, scale(f), u32, u32 id.
//  * Sign faces are one cell of DoorSigns_Anim.swf: background + icon (by Images.txt id) + shading.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { inflateSync } from 'node:zlib';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..'), EX = join(ROOT, 'extracted');
const SIGNS_OUT = join(ROOT, 'web/assets/signs');

// Every Veranda structure piece sits at this zone transform; our scene uses its local space.
export const ORIGIN = [916, 150, 1563], ORIGIN_YAW = -Math.PI / 2;
const BOUNDS = { x: [-40, 8], y: [20, 36], z: [-9, 25] };

export function readPlacements() {
  const found = new Map();
  for (const f of readdirSync(join(EX, 'gcnk')).filter((f) => /^JediTemple_-?\d+_-?\d+\.gcnk$/.test(f))) {
    const file = readFileSync(join(EX, 'gcnk', f));
    if (file.toString('latin1', 0, 4) !== 'GCNK') continue;
    const d = inflateSync(file.subarray(16)), text = d.toString('latin1');
    for (const m of text.matchAll(/(JediHallway_Door|JediTemple_DoorSign_Sign_\w+)\.adr\0/g)) {
      const at = m.index + m[0].length + 1, fl = (i) => d.readFloatLE(at + i * 4);
      const [x, y, z] = [0, 1, 2].map((i) => fl(i) - ORIGIN[i]);
      const position = [z, y, -x];                       // undo the -90 deg zone yaw
      if (!['x', 'y', 'z'].every((a, i) => position[i] > BOUNDS[a][0] && position[i] < BOUNDS[a][1])) continue;
      found.set(d.readUInt32LE(at + 40), { name: m[1], position,
        rotation: [fl(5), fl(4) - ORIGIN_YAW, fl(6)], scale: fl(8) });
    }
  }
  return [...found.values()];
}

// sign -> its model, Images.txt icon id, and the centre/scale of its cell on the 1024px sheet
const SIGNS = {
  Hallway:                { dme: 'JediTemple_DoorSign_Sign_Hallway_LOD0', icon: 2781, cell: [305.35, 100.9, 0.805] },
  LightsaberConstruction: { dme: 'JediTemple_DoorSign_Sign_Lightsaber_Chamber_LOD0', icon: 2778, cell: [716.05, 100.75, 0.8] },
  Workshop:               { dme: 'JediTemple_DoorSign_Sign_Workshop_LOD0', icon: 2789, cell: [718.1, 309.1, 0.802] },
  Archives:               { dme: 'JediTemple_DoorSign_Sign_Archives_LOD0', icon: 2773, cell: [306.6, 920.25, 0.805] },
  Veranda:                { dme: 'JediTemple_DoorSign_Sign_Veranda_LOD0', icon: 2785, cell: [306.8, 308.3, 0.803] },
  WarRoom:                { dme: 'JediTemple_DoorSign_Sign_WarRoom_LOD0', icon: 2788, cell: [305.4, 509.7, 0.803] },
  Hangar:                 { dme: 'JediTemple_DoorSign_Sign_Hangar_LOD0', icon: 2776, cell: [306.4, 715.7, 0.803] },
  Club:                   { dme: 'JediTemple_DoorSign_Sign_Club_LOD0', icon: 2782, cell: [715, 509.5, 0.803] },
  TrainingRoom:           { dme: 'JediTemple_DoorSign_Sign_TrainingRoom_LOD0', icon: 2786, cell: [716.2, 715.9, 0.803] },
  Lounge:                 { dme: 'JediTemple_DoorSign_Sign_Lounge_LOD0', icon: 2780, cell: [717.3, 920.2, 0.803] },
};
const CELL_W = 512, CELL_H = 229;

export function dmeFor(name) {
  if (name === 'JediHallway_Door') return { dme: name };
  const key = name.replace('JediTemple_DoorSign_Sign_', ''), s = SIGNS[key];
  if (!s) throw new Error('no sign definition for ' + name);
  return { dme: s.dme, edit: (model) => {
    for (const mesh of model.meshes) {
      if (!/\.swf$/i.test(mesh.texture || '')) continue;
      const [cx, cy, k] = s.cell;                        // sheet UVs -> this cell's own 0..1
      for (let i = 0; i < mesh.uvs.length; i += 2) {
        mesh.uvs[i] = (mesh.uvs[i] * 1024 - cx) / (CELL_W * k) + 0.5;
        mesh.uvs[i + 1] = ((mesh.uvs[i + 1] + 1) * 1024 - cy) / (CELL_H * k) + 0.5;
      }
      mesh.texture = `sign:${key}.png`; mesh.material = null;
    }
  } };
}

// Each door leads where the sign above it says. Works on placed pieces ({name, position, rotation}).
export function linkDoors(pieces) {
  const doors = pieces.filter((p) => /_Door(_\d+)?$/.test(p.name)), out = [];
  for (const sign of pieces.filter((p) => /_DoorSign_Sign_/.test(p.name))) {
    const away = (d) => Math.hypot(d.position[0] - sign.position[0], d.position[2] - sign.position[2]);
    const door = doors.filter((d) => away(d) < 6).sort((a, b) => away(a) - away(b))[0];
    // the club's sign hangs over an open arch with the door model named differently
    const at = door ?? sign;
    out.push({ to: sign.name.replace(/.*_Sign_/, ''), position: door ? door.position : [sign.position[0], sign.position[1] - 5, sign.position[2]],
      yaw: at.rotation[1] });
  }
  return out;
}

function* swfTags(d) {
  let p = Math.ceil((5 + 4 * (d[0] >> 3)) / 8) + 4;
  while (p < d.length) {
    const c = d.readUInt16LE(p); p += 2;
    let len = c & 63; if (len === 63) { len = d.readUInt32LE(p); p += 4; }
    yield [c >> 6, d.subarray(p, p + len)]; p += len;
  }
}

export function buildSignFaces() {
  mkdirSync(SIGNS_OUT, { recursive: true });
  const swf = inflateSync(readFileSync(join(EX, 'swf/DoorSigns_Anim.swf')).subarray(8));
  const tmp = (n) => join(SIGNS_OUT, '.' + n);
  for (const [tag, b] of swfTags(swf)) {
    const id = tag === 6 || tag === 35 ? b.readUInt16LE(0) : 0;
    if (tag === 6 && id === 5) writeFileSync(tmp('bg.jpg'), b.subarray(2));
    if (tag === 35 && id === 14) {
      const n = b.readUInt32LE(2);
      writeFileSync(tmp('shade.jpg'), b.subarray(6, 6 + n)); writeFileSync(tmp('shade.gray'), inflateSync(b.subarray(6 + n)));
    }
  }
  const images = readFileSync(join(EX, 'txt/Images.txt'), 'latin1');
  for (const [key, { icon }] of Object.entries(SIGNS)) {
    const file = new RegExp(`^${icon}\\^(.+?)\\r?$`, 'm').exec(images)[1];
    execFileSync('magick', [tmp('bg.jpg'),
      '(', join(EX, 'dds', file), '-resize', '412x184!', ')', '-gravity', 'center', '-composite',
      '(', tmp('shade.jpg'), '-size', `${CELL_W}x${CELL_H}`, '-depth', '8', 'gray:' + tmp('shade.gray'),
      '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', ')', '-compose', 'over', '-composite',
      join(SIGNS_OUT, key + '.png')]);
  }
  execFileSync('rm', ['-f', tmp('bg.jpg'), tmp('shade.jpg'), tmp('shade.gray')]);
}
