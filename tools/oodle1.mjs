// Granny Oodle1 decompressor — JS port of opengr2's libopengrn/oodle1.c
// (MPL-2.0, derived from nwn2mdk gr2_decompress.cpp). Range coder + adaptive
// weight windows + LZ backrefs. All 32-bit arithmetic is wrapped with >>>0.
const u32 = (x) => x >>> 0;

class Decoder {
  constructor(stream, pos) { this.s = stream; this.p = pos; this.numer = stream[pos] >>> 1; this.denom = 0x80; this.next = 0; }
  decode(max) {
    while (this.denom <= 0x800000) {
      this.denom = u32(this.denom << 8);
      let n = u32(this.numer << 8);
      n |= (this.s[this.p] << 7) & 0x80;
      n |= (this.s[this.p + 1] >> 1) & 0x7f;
      this.numer = u32(n);
      this.p++;
    }
    this.next = Math.floor(this.denom / max);
    const v = Math.floor(this.numer / this.next);
    return v < max - 1 ? v : max - 1;
  }
  commit(max, val, err) {
    this.numer = u32(this.numer - this.next * val);
    if (val + err < max) this.denom = u32(this.next * err);
    else this.denom = u32(this.denom - this.next * val);
    return val;
  }
  decodeCommit(max) { return this.commit(max, this.decode(max), 1); }
}

function maxElement(arr, len, off) {
  let mx = 0, idx = off;
  for (let i = off; i < len; i++) if (arr[i] > mx) { mx = arr[i]; idx = i; }
  return idx;
}

class Window {
  constructor(maxValue, countCap) {
    this.count_cap = countCap + 1;
    this.ranges = [0, 0x4000]; this.rlen = 2;
    this.weights = [4]; this.wlen = 1;
    this.values = [0]; this.vlen = 1;
    this.weight_total = 4;
    this.thresh_increase = 4;
    this.thresh_range_rebuild = 8;
    this.thresh_weight_rebuild = Math.max(256, Math.min(32 * maxValue, 15160));
    this.thresh_increase_cap = maxValue > 64 ? Math.min(2 * maxValue, (this.thresh_weight_rebuild >> 1) - 32) : 128;
  }
  rebuildRanges() {
    if (this.rlen !== this.wlen + 1) this.rlen = this.wlen + 1;
    const rw = Math.floor((8 * 0x4000) / this.weight_total) & 0xffff;
    let start = 0;
    for (let i = 0; i < this.wlen; i++) { this.ranges[i] = start; start = (start + Math.floor((this.weights[i] * rw) / 8)) & 0xffff; }
    this.ranges[this.rlen - 1] = 0x4000;
    if (this.thresh_increase > this.thresh_increase_cap / 2) this.thresh_range_rebuild = this.weight_total + this.thresh_increase_cap;
    else { this.thresh_increase *= 2; this.thresh_range_rebuild = this.weight_total + this.thresh_increase; }
  }
  rebuildWeights() {
    let total = 0;
    for (let i = 0; i < this.wlen; i++) { this.weights[i] >>= 1; total += this.weights[i]; }
    this.weight_total = total & 0xffff;
    for (let i = 1; i < this.wlen; i++) {
      while (i < this.wlen && this.weights[i] === 0) {
        this.weights[i] = this.weights[this.wlen - 1];
        this.values[i] = this.values[this.vlen - 1];
        this.wlen--; this.vlen--;
      }
    }
    const it = maxElement(this.weights, this.wlen, 1);
    if (it < this.wlen) {
      let t = this.weights[it]; this.weights[it] = this.weights[this.wlen - 1]; this.weights[this.wlen - 1] = t;
      t = this.values[it]; this.values[it] = this.values[this.vlen - 1]; this.values[this.vlen - 1] = t;
    }
    if (this.wlen < this.count_cap && this.weights[0] === 0) { this.weights[0] = 1; this.weight_total++; }
  }
  tryDecode(dec) {
    if (this.weight_total >= this.thresh_range_rebuild) {
      if (this.thresh_range_rebuild >= this.thresh_weight_rebuild) this.rebuildWeights();
      this.rebuildRanges();
    }
    const value = dec.decode(0x4000);
    let it = this.rlen - 1;
    for (let i = 0; i < this.rlen; i++) if (this.ranges[i] > value) { it = i; break; }
    if (it === 0) it = 0;
    it--;
    dec.commit(0x4000, this.ranges[it], this.ranges[it + 1] - this.ranges[it]);
    const index = it;
    this.weights[index]++; this.weight_total++;
    if (index > 0) return { index: 0xFFFF, value: this.values[index] };
    if (this.wlen >= this.rlen && dec.decodeCommit(2) === 1) {
      const idx = this.rlen + dec.decodeCommit(this.wlen - this.rlen + 1) - 1;
      this.weights[idx] += 2; this.weight_total += 2;
      return { index: 0xFFFF, value: this.values[idx] };
    }
    this.values[this.vlen++] = 0;
    this.weights[this.wlen++] = 2;
    this.weight_total += 2;
    if (this.wlen === this.count_cap) { this.weight_total -= this.weights[0]; this.weights[0] = 0; }
    return { index: this.vlen - 1, value: 0 };
  }
}

class Dictionary {
  constructor(p) {
    this.decoded_size = 0; this.backref_size = 0;
    this.decoded_value_max = p.decoded_value_max;
    this.backref_value_max = p.backref_value_max;
    this.lowbit_value_max = Math.min(this.backref_value_max + 1, 4);
    this.midbit_value_max = Math.min(Math.floor(this.backref_value_max / 4) + 1, 256);
    this.highbit_value_max = Math.floor(this.backref_value_max / 1024) + 1;
    this.lowbit = new Window(this.lowbit_value_max - 1, this.lowbit_value_max);
    this.highbit = new Window(this.highbit_value_max - 1, p.highbit_count + 1);
    this.midbit = []; for (let i = 0; i < this.highbit_value_max; i++) this.midbit.push(new Window(this.midbit_value_max - 1, this.midbit_value_max));
    this.decoded = []; for (let i = 0; i < 4; i++) this.decoded.push(new Window(this.decoded_value_max - 1, p.decoded_count));
    this.size = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 16; j++) this.size.push(new Window(64, p.sizes_count[3 - i]));
    this.size.push(new Window(64, p.sizes_count[0]));
  }
}

const BIG = [128, 192, 256, 512];

export function unoodle1(data, start, compLen, outSize, stop0, stop1) {
  const out = Buffer.alloc(outSize);
  if (compLen === 0) return out;
  // three TParameter structs, 12 bytes each, at the start of the compressed block
  const params = [];
  for (let i = 0; i < 3; i++) {
    const b = start + i * 12;
    const w0 = data.readUInt32LE(b), w1 = data.readUInt32LE(b + 4);
    params.push({
      decoded_value_max: w0 & 0x1ff,
      backref_value_max: (w0 >>> 9) & 0x7fffff,
      decoded_count: w1 & 0x1ff,
      highbit_count: (w1 >>> 19) & 0x1fff,
      sizes_count: [data[b + 8], data[b + 9], data[b + 10], data[b + 11]],
    });
  }
  // pad so Decode can read one byte past the end
  const stream = Buffer.concat([data.subarray(start + 36, start + compLen), Buffer.alloc(8)]);
  const dec = new Decoder(stream, 0);
  const steps = [stop0, stop1, outSize];
  let pos = 0;
  for (let r = 0; r < 3; r++) {
    const dict = new Dictionary(params[r]);
    while (pos < steps[r]) pos += block(dict, dec, out, pos);
  }
  return out;
}

function block(dict, dec, out, pos) {
  let d1 = dict.size[dict.backref_size].tryDecode(dec);
  if (d1.index !== 0xFFFF) d1 = { value: (dict.size[dict.backref_size].values[d1.index] = dec.decodeCommit(65)) };
  dict.backref_size = d1.value;

  if (dict.backref_size > 0) {
    const brSize = dict.backref_size < 61 ? dict.backref_size + 1 : BIG[dict.backref_size - 61];
    const brRange = Math.min(dict.backref_value_max, dict.decoded_size);
    let d3 = dict.lowbit.tryDecode(dec);
    if (d3.index !== 0xFFFF) d3 = { value: (dict.lowbit.values[d3.index] = dec.decodeCommit(dict.lowbit_value_max)) };
    let d4 = dict.highbit.tryDecode(dec);
    if (d4.index !== 0xFFFF) d4 = { value: (dict.highbit.values[d4.index] = dec.decodeCommit(Math.floor(brRange / 1024) + 1)) };
    let d5 = dict.midbit[d4.value].tryDecode(dec);
    if (d5.index !== 0xFFFF) d5 = { value: (dict.midbit[d4.value].values[d5.index] = dec.decodeCommit(Math.min(Math.floor(brRange / 4) + 1, 256))) };
    const offset = (d4.value << 10) + (d5.value << 2) + d3.value + 1;
    dict.decoded_size += brSize;
    const repeat = Math.floor(brSize / offset), remain = brSize % offset;
    for (let i = 0; i < repeat; i++) out.copy(out, pos + i * offset, pos - offset, pos);
    out.copy(out, pos + repeat * offset, pos - offset, pos - offset + remain);
    return brSize;
  } else {
    const i = pos % 4;
    let d2 = dict.decoded[i].tryDecode(dec);
    if (d2.index !== 0xFFFF) d2 = { value: (dict.decoded[i].values[d2.index] = dec.decodeCommit(dict.decoded_value_max)) };
    out[pos] = d2.value & 0xff;
    dict.decoded_size++;
    return 1;
  }
}
