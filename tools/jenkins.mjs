// ForgeLight Jenkins one-at-a-time hash: SIGNED int32 arithmetic (sign-propagating
// shifts), names hashed UPPERCASE. Verified against PS2 BONE_HASHMAP (BARREL/ACTION).
export function oaat(key) {
  key = key.toUpperCase();
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    let c = key.charCodeAt(i); if (c > 127) c -= 256; // signed char
    h = (h + c) | 0; h = (h + ((h << 10) | 0)) | 0; h = (h ^ (h >> 6)) | 0;
  }
  h = (h + ((h << 3) | 0)) | 0; h = (h ^ (h >> 11)) | 0; h = (h + ((h << 15) | 0)) | 0;
  return h >>> 0;
}
