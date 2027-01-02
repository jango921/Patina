// The rules of a house, without pictures: how large a piece may be, how high one may build, and what a house looks like when it is kept.
// Used by the game (house.js) and by the server, which keeps one document for each player and lot (server/character.mjs, collection `houses`).
// A house: { name: [three word numbers], locked, visited (ms), things: [{ item, p: [x, y, z], q: [x, y, z, w], s }] }
// The sizes and the height are those of the open server project Oxide; the turns of 15 degrees are ours.
export const STEP = Math.PI / 12, SMALLEST = 0.5, LARGEST = 2, ABOVE = 100;
export const MOST_PIECES = 20000;                         // in one house: nobody gets there by hand, it only keeps a document below what the database takes (ours)

const plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x), whole = (n) => Number.isInteger(n) && n >= 0 && n <= 1e9;
const numbers = (x, n, top) => Array.isArray(x) && x.length === n && x.every((v) => Number.isFinite(v) && Math.abs(v) <= top);
const only = (x, keys) => Object.keys(x).every((k) => keys.includes(k));
// Whether the item exists is not asked: a piece that is taken out of the list one day must not stop the rest of the house from being kept.
const isPiece = (t) => plain(t) && only(t, ['item', 'p', 'q', 's']) && whole(t.item) && numbers(t.p, 3, 1e5) && numbers(t.q, 4, 1.01) && t.s >= SMALLEST && t.s <= LARGEST;
export const isHouse = (h) => plain(h) && only(h, ['name', 'locked', 'visited', 'things']) && (h.name === undefined || (Array.isArray(h.name) && h.name.length === 3 && h.name.every((n) => n === null || whole(n))))
  && (h.locked === undefined || typeof h.locked === 'boolean') && (h.visited === undefined || (Number.isFinite(h.visited) && h.visited >= 0)) && Array.isArray(h.things) && h.things.length <= MOST_PIECES && h.things.every(isPiece);
