// The player's basic attacks, from the game's own lists: which animation belongs to which kind of weapon
// (Com_PlayerAttack_Basic_Group in AnimationGroups.xml, by wield type), and its file and sounds (Char_HumanMaleBody.adr).
// "atk_<kind>_<n>" -> { gr2, sounds }. The group also lists animations no file was made for; they are left out, as the game had to.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readSounds } from './adr-sounds.mjs';

const EX = join(import.meta.dirname, '../extracted');
// wield types (WieldTypeAnimationMappings.txt) -> the names used here for how a weapon is held
const KINDS = { 1: 'standard', 2: 'double', 3: 'reverse', 4: 'dual', 5: 'pistol', 6: 'blasterrifle', 7: 'longrifle', 8: 'heavyshouldergun', 9: 'heavyhipgun', 11: 'polearm', 13: 'bow', 15: 'heavyhipgunoneshot' };
const group = /<AnimationGroup [^>]*name="Com_PlayerAttack_Basic_Group"[\s\S]*?<\/AnimationGroup>/.exec(readFileSync(join(EX, 'xml/AnimationGroups.xml'), 'latin1'))[0];
const attacksOf = (body) => {
 const { files, anims } = readSounds(join(EX, `adr/${body}.adr`)), ATTACKS = {};
 for (const [, name, type] of group.matchAll(/<AnimationGroupSlot name="([^"]+)"[^>]*filterType="(\d+)"/g)) {
  const kind = KINDS[type], gr2 = files[name.toLowerCase()]; if (!kind || !gr2) continue;
  ATTACKS[`atk_${kind}_${/\d+$/.exec(name)[0]}`] = { gr2, sounds: anims[name.toLowerCase()] ?? [] };
 }
 return ATTACKS;
};
export const ATTACKS = attacksOf('Char_HumanMaleBody'), ATTACKS_FEMALE = attacksOf('Char_HumanFemaleBody');
