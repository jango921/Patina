// Who comes when, for the thirteen missions. The client never held this: the server sent the ships in.
// The moments are read off the recordings (minutes:seconds of the film the mission was timed on; `from` is where its flight begins).
// The ways they fly are the game's own (txt/Rails.txt, RailPoints.txt): fixed ones through the place, others around the player.
// OURS: which of those ways a group takes and how many there are, chosen to look like the film and to come near the kills on its result screen.
const V = 'vulture', H = 'hyena', T = 'tri', R = 'rocket', D = 'transport';
const KINGS = ['grievous', 'dooku'];
const VENATOR = 'Ship_RepublicDestroyer', BURNING = 'Ship_RepublicDestroyer_Damaged', WRECK = 'Ship_RepublicDestroyerDestroyed', FRIGATE = 'Ship_CISFrigate01', RECUSANT = 'Ship_RecusantDestroyer', CONTROL = 'Ship_DroidControlShip',
  GUNSHIP = 'Ship_LAATGunship', TORRENT = 'Ship_TorrentV19', JEDI = 'Ship_JediStarfighter_NPC', YWING = 'Ship_YWing_NPC';
// from the front, from the front to one side, from behind, across, circling
const FRONT = [329, 330, 118, 119, 244], SIDES = [58, 117, 327, 328], CROSS = [134, 135, 120, 126], RING = [141, 142, 143, 144], HOLD = [137, 136, 95, 96], ARC = [271, 277, 278, 279, 280, 281, 282, 283], FLOCK = [293, 296, 297, 298, 299, 300], BEHIND = [121, 122, 123, 124], PASS = [145, 146, 147, 148], TURN = [413, 414, 415, 416];

// painted droids as the recording shows them: from and to which second a colour is seen; all others are bare metal
const PAINT = {
  263.8: [[28, 42, 'Blue'], [47, 52, 'Red'], [60, 67, 'Blue'], [126, 136, 'Blue']],
  465.9: [[15, 58, 'Green'], [59, 68, 'Blue'], [84, 125, 'Green'], [150, 161, 'Green']],
  707.3: [[8, 14, 'Red'], [22, 28, 'Blue'], [40, 48, 'Blue'], [54, 58, 'Red'], [64, 70, 'Blue'], [80, 119, 'Blue']],
  1561: [[23, 28, 'Blue'], [92, 98, 'Red'], [99, 107, 'Blue'], [113, 121, 'Red'], [121, 132, 'Blue'], [157, 166, 'Red']],
};

function film(from, crowd, make) {
  const waves = [], powers = [], ground = [], when = (t) => (typeof t === 'number' ? t : t.split(':').reduce((a, b) => a * 60 + +b, 0) - from);
  make({
    // n of a kind, in turn on the ways given, gap seconds between rows
    // crowd: how much fuller than written, to come near the kills of the recording; no group is larger than eight
    fly(t, kind, n, on, gap = 0.7, more = {}) {
      if (KINGS.includes(kind)) { waves.push({ at: when(t), kind, n, on, gap, ...more }); return; }
      const all = Math.round(n * crowd), first = Math.min(8, all); waves.push({ at: when(t), kind, n: first, on, gap, ...more });
      if (all > first) waves.push({ at: when(t) + 3, kind, n: all - first, on: [...on.slice(1), on[0]], gap, ...more });
    },
    // a big or friendly ship on a fixed way; it is closest to the player at moment t
    ship: (t, ship, path, more = {}) => waves.push({ meet: when(t), at: 0, ship, path, ...more }),
    // ends: it arrives there at moment t instead, and stays; back: it drifts in tail first
    // transports and other enemies on a fixed way, met at moment t
    meet: (t, kind, path, n = 1, gap = 1.2, more = {}) => waves.push({ meet: when(t), at: 0, kind, on: [path], n, gap, ...more }),
    take: (t, kind, z = 0, y = 0) => powers.push({ at: when(t), kind, y, z }),
    // on the ground beside the way: how far to the side each one stands
    land: (t, kind, ...sides) => sides.forEach((z, i) => ground.push({ at: when(t) + i * 0.8, kind, z })),
    // a marching column: rows of so many abreast, z is its middle
    march: (t, kind, z, rows, wide, apart = 2.6) => { for (let i = 0; i < rows * wide; i++) ground.push({ at: when(t), kind, z: z + (i % wide - (wide - 1) / 2) * apart, back: Math.floor(i / wide) * apart }); },
    // head down from the bridges the way passes under between two moments
    hang: (from2, to) => ground.push({ hang: [when(from2), when(to)] }),
  });
  for (const w of waves) if ([V, H, T].includes(w.kind)) { const t = w.meet ?? w.at + 3; const ink = PAINT[from]?.find(([a, b]) => t >= a && t <= b)?.[2]; if (ink) w.skin ??= ink + 'Graphic'; }
  return { waves, powers, ground };
}

// pieces of the zones that the recording does not show where the file has them
export const GONE = { christophsis: [['Ship_RepublicDestroyer_Damaged', 3961, 3790], ['Ship_RepublicDestroyer_Damaged', 4689, 4893]] };

export const SCRIPTS = {
  excarga: film(14, 2.1, ({ fly, ship, meet, take }) => {
    meet(12, D, 231); meet(8, D, 520); fly(3, V, 4, [329, 330]); fly(9, V, 5, FRONT); fly(15, V, 5, SIDES); fly(21, T, 4, CROSS); fly(27, V, 6, ARC, 0.9); fly(33, T, 4, RING);
    fly(39, V, 5, FLOCK, 0.9); fly(45, T, 5, FRONT); meet(57, D, 234); meet(56, D, 235); meet(58, D, 454); take('1:06', 'missile', -3); take('1:07', 'ring', 3); fly(50, V, 5, SIDES); fly(56, V, 4, PASS); meet(60, D, 240); fly(63, V, 6, FRONT); meet(66, D, 238); fly(70, T, 5, CROSS); fly(76, V, 6, ARC, 0.9);
    ship(96, GUNSHIP, 455); ship(107, GUNSHIP, 456); meet(104, D, 239); meet(103, D, 245); fly(83, T, 6, RING); fly(90, T, 6, FLOCK, 0.9); take('1:56', 'missile', -2); take('1:57', 'shield', 3); fly(97, T, 5, FRONT); fly(104, V, 6, SIDES); fly(110, T, 5, CROSS); meet(117, T, 255, 3); meet(119, T, 257, 3); ship(118, JEDI, 258); meet(135, V, 246, 4);
    fly(118, V, 6, ARC, 0.9); fly(125, T, 5, FRONT); meet(140, D, 237); meet(143, D, 236); meet(141, D, 471); fly(133, V, 5, SIDES); fly(139, T, 4, RING);
  }),
  quell: film(28.1, 1.35, ({ fly, ship, meet, take }) => {
    ship('0:35', GUNSHIP, 486); ship('0:35', GUNSHIP, 496); ship('0:36', GUNSHIP, 497); ship('0:29', TORRENT, 739);
    fly('0:32', V, 6, FRONT); fly('0:37', V, 6, SIDES); fly('0:42', V, 7, FRONT); fly('0:47', V, 6, CROSS); fly('0:52', R, 7, ARC, 0.6); fly('0:58', R, 7, FLOCK, 0.6);
    ship(50, BURNING, [[5220, 800, 5000, 0, 8], [5140, 757, 5000, 0, 8], [5065, 715, 4999, 0, 8], [4982, 687, 4998, 0, 8]], { ends: true, back: true, level: true, deck: [R, 14], burns: 1381 }); ship(1, WRECK, [3989, 213, 5877, 2.22], { ends: true });          // the Liberty, its slow drift measured from the film: it stays, and the way passes it four times
    ship('1:16', BURNING, 306, { meet: undefined, at: 21.5, burns: 1748 });          // the one that goes down, on the falling path
    ship('1:09', GUNSHIP, 312); fly('1:04', R, 7, ARC, 0.6); fly('1:11', R, 6, FLOCK, 0.6); fly('1:17', R, 6, FRONT); ship('1:33', GUNSHIP, 310); ship('1:35', TORRENT, 309); ship('1:36', TORRENT, 483);
    fly('1:24', V, 8, [329, 330]); fly('1:30', V, 8, SIDES); fly('1:36', V, 6, CROSS); fly('1:42', V, 6, RING); ship('1:59', GUNSHIP, 311); fly('1:48', V, 7, FLOCK, 0.9);
    fly('1:55', H, 6, FRONT); take('2:07', 'shield', -3); take('2:08', 'missile', 3); fly('2:01', H, 5, SIDES); fly('2:08', V, 8, ARC, 0.7);  fly('2:15', V, 7, FRONT); take('2:24', 'ring', -3); 
    fly('2:22', V, 7, CROSS); fly('2:28', H, 6, FLOCK, 0.9); ship('2:40', GUNSHIP, 526); ship('2:34', TORRENT, 529); fly('2:35', V, 8, SIDES); fly('2:41', V, 7, ARC, 0.8); take('2:52', 'shield'); fly('2:48', H, 6, FRONT); fly('2:54', V, 8, RING); fly('3:00', V, 7, CROSS); ship('3:09', TORRENT, 503); ship('3:09', TORRENT, 530);
    ship('3:19', VENATOR, 308); ship('3:19', FRIGATE, 307); ship('3:19', GUNSHIP, 319); fly('3:07', V, 7, FRONT); fly('3:13', H, 5, SIDES); ship('3:19', TORRENT, 527); ship('3:19', TORRENT, 528); 
  }),
  ambush: film(263.8, 1.3, ({ fly, ship, meet, take }) => {
    ship('4:36', TORRENT, 605); ship('4:36', TORRENT, 603); fly('4:29', V, 4, PASS); fly('4:35', V, 4, [118, 119]); meet('4:53', V, 598, 3); meet('4:54', V, 600, 3); fly('4:44', V, 4, SIDES);
    fly('4:57', H, 6, FRONT); fly('5:01', T, 5, SIDES); fly('5:07', V, 6, CROSS); fly('5:13', V, 6, FRONT); fly('5:19', T, 5, RING); fly('5:25', V, 6, ARC, 0.9); fly('5:31', V, 6, FLOCK, 0.9); fly('5:37', T, 5, FRONT); ship(1, FRIGATE, [3290, 2620, 3340, 0.38], { ends: true }); ship(1, CONTROL, [2500, 3165, 3560, 0], { ends: true }); ship('5:54', TORRENT, 608);
    take('5:48', 'shield'); fly('5:44', V, 6, SIDES); fly('5:50', H, 5, CROSS); fly('5:56', R, 7, ARC, 0.6); ship(0, VENATOR, [[4236, 2688, 4318, 0, 4.3], [4070, 2684, 3640, 0, 4.3]], { meet: undefined, at: 0, ends: true, level: true, yaw: 3.55, deck: [R, 8] }); ship(1, VENATOR, [5115, 1495, 4105, 3.91], { ends: true }); ship(60, VENATOR, [6506, 188, 4046, -1.68], { ends: true }); ship(0, 'Ship_RepublicDestroyerOpen', [[5960, 996, 4000, 0, 1], [5945, 996, 4000, 0, 1]], { meet: undefined, at: 0 }); fly('6:02', R, 7, FLOCK, 0.6); fly('6:08', R, 6, FRONT); take('6:13', 'ring', -3); take('6:14', 'shield', 3); fly('6:14', V, 6, SIDES);
    ship('6:24', FRIGATE, 594, { armed: true }); ship('6:31', FRIGATE, 601, { armed: true }); fly('6:21', V, 6, FRONT); fly('6:27', T, 5, CROSS); ship('6:36', FRIGATE, 596); meet('6:52', T, 604, 3); fly('6:33', V, 5, RING);
  }),
  mustafar: film(465.9, 1.15, ({ fly, ship, meet, take, hang }) => {
    hang('7:50', '10:50');
    meet(1, V, 531, 1); meet(1, V, 532, 1); meet(10, V, 533, 2); meet(2, V, 534, 2); fly('7:50', V, 5, FRONT); fly('7:56', V, 5, SIDES); fly('8:02', V, 5, FLOCK, 0.9); meet('8:07', D, 402); meet('8:16', D, 403); take('8:09', 'missile', -3); take('8:09', 'shield', 3); fly('8:09', V, 5, ARC, 0.8); fly('8:14', V, 6, FRONT);
    fly('8:20', H, 6, SIDES); fly('8:26', H, 5, FRONT); meet('8:37', V, 406, 4); fly('8:33', V, 6, [400, 401], 0.8); fly('8:39', V, 6, CROSS); fly('8:46', H, 6, FRONT); fly('8:53', V, 6, ARC, 0.8); fly('9:00', V, 5, [404, 405]); fly('9:07', H, 5, SIDES); fly('9:14', V, 6, FLOCK, 0.9); meet('9:23', T, 543, 3); fly('9:21', T, 5, FRONT);
    fly('9:28', V, 6, TURN); fly('9:34', V, 6, SIDES); take('9:42', 'shield'); meet('9:50', T, 544, 3); fly('9:41', H, 5, FRONT); fly('9:48', V, 6, [419, 420]); fly('9:55', V, 6, ARC, 0.8); take('10:05', 'safe'); fly('10:01', H, 5, CROSS); fly('10:08', T, 7, FRONT); fly('10:13', T, 6, SIDES); fly('10:18', T, 6, FLOCK, 0.8);
    fly('10:25', V, 6, [400, 401], 0.8); fly('10:31', H, 5, FRONT); fly('10:37', T, 6, SIDES); fly('10:43', V, 5, CROSS); ship('10:44', GUNSHIP, 514); ship('10:55', YWING, 579); ship('10:55', YWING, 580); ship('10:53', YWING, 571);
  }),
  kamino: film(707.3, 1.35, ({ fly, ship, meet, take }) => {
    ship('11:47', TORRENT, 689); ship('11:47', TORRENT, 701); ship('12:04', TORRENT, 679); ship('12:04', TORRENT, 690); fly('11:52', V, 5, PASS); fly('11:57', V, 5, FRONT); fly('12:02', H, 5, SIDES); meet('12:09', V, 680, 3); meet('12:09', V, 682, 3); ship('12:06', TORRENT, 685); ship('12:06', TORRENT, 687);
    fly('12:09', V, 6, CROSS); fly('12:15', T, 6, FRONT); fly('12:21', V, 6, ARC, 0.8); meet('12:24', D, 646); meet('12:44', D, 645); meet('12:41', D, 648); meet('12:41', D, 647); fly('12:28', T, 6, SIDES); meet('12:38', V, 672, 4); fly('12:35', V, 6, FLOCK, 0.9); meet('12:51', D, 664); meet('12:51', D, 665); take('12:46', 'shield', 3); take('12:47', 'missile', -3);
    fly('12:43', V, 6, FRONT); meet('12:56', V, 673, 4); meet('12:56', D, 657); fly('12:50', H, 6, SIDES); fly('12:57', V, 6, RING); ship('13:06', FRIGATE, 649); ship('13:06', FRIGATE, 650); fly('13:04', T, 6, CROSS); meet('13:16', D, 666); meet('13:16', D, 667); ship('13:16', FRIGATE, 655);
    fly('13:11', V, 6, FRONT); fly('13:18', V, 5, SIDES); fly('13:25', T, 6, ARC, 0.8); take('13:29', 'ring', -2); take('13:30', 'shield', 3); meet('13:32', D, 691); meet('13:32', D, 698); meet('13:29', D, 700); meet('13:32', D, 699); fly('13:32', R, 7, FLOCK, 0.6);  ship('13:33', TORRENT, 703); ship('13:39', TORRENT, 704); ship('13:40', FRIGATE, 652); ship('13:43', FRIGATE, 654);
    fly('13:37', R, 6, FRONT); fly('13:42', V, 5, SIDES); ship('13:52', GUNSHIP, 705); ship('13:40', VENATOR, 656, { meet: undefined, at: 73 });
  }),
  christophsis: film(874.8, 1.2, ({ fly, ship, meet, take }) => {
    ship(3, TORRENT, 566); ship(7, TORRENT, 565); ship(15, JEDI, 494); fly('14:38', V, 4, PASS); fly('14:43', V, 5, FRONT); meet('14:59', V, 386, 3); fly('14:49', T, 4, SIDES); ship('15:03', GUNSHIP, 387); meet('14:59', V, 495, 3); fly('14:56', V, 5, CROSS); fly('15:03', V, 5, FRONT);
    take('15:10', 'shield', 3); take('15:12', 'ring', -3); meet('15:14', V, 498, 4); fly('15:10', T, 5, RING); meet('15:24', V, 499, 3); fly('15:18', V, 5, [361, 362], 0.9); fly('15:25', H, 5, FRONT); meet('15:35', V, 388, 3); fly('15:33', V, 5, [359, 360]); fly('15:40', V, 5, SIDES); ship('15:46', JEDI, 500);
    ship('15:51', FRIGATE, 365); fly('15:47', T, 5, [368, 370], 0.9); fly('15:54', V, 5, FRONT); ship('16:04', FRIGATE, 367); take('16:06', 'shield', -3); take('16:07', 'missile', 3); fly('16:01', H, 5, CROSS); fly('16:08', V, 6, ARC, 0.8); fly('16:14', T, 5, SIDES); ship('16:27', VENATOR, 358, { meet: undefined, at: 45, ends: true }); ship(1, BURNING, [5010, 1690, 4121, 1.2], { ends: true }); meet('16:34', V, 501, 4); meet('16:38', V, 502, 4);
    fly('16:21', V, 6, FRONT); fly('16:27', H, 4, FLOCK, 0.9); fly('16:32', V, 4, SIDES); ship('16:56', VENATOR, 366);
  }),
  dorin: film(1054, 1.1, ({ fly, ship, meet, take }) => {
    ship('17:52', JEDI, 160); fly('17:39', V, 5, PASS); take('17:47', 'missile'); fly('17:45', V, 5, FRONT); fly('17:51', T, 5, SIDES); fly('17:58', V, 6, CROSS); take('18:06', 'ring', -3); fly('18:05', V, 6, FRONT); fly('18:11', H, 5, ARC, 0.8);
    fly('18:18', V, 5, SIDES); fly('18:25', V, 5, FRONT); fly('18:32', T, 5, RING); meet('18:37', V, 208, 5); take('18:41', 'safe', -3); take('18:42', 'shield', 3); fly('18:40', V, 6, FLOCK, 0.9); fly('18:46', H, 5, FRONT); fly('18:53', V, 5, CROSS); fly('19:01', V, 5, FRONT); take('19:06', 'ring'); take('19:11', 'missile'); meet('19:14', V, 177, 3); fly('19:08', V, 5, SIDES);
    meet('19:20', T, 174, 3); meet('19:20', T, 175, 3); meet('19:20', V, 178, 3); meet('19:26', V, 176, 3); take('19:27', 'shield'); fly('19:20', V, 6, FRONT); fly('19:27', V, 5, SIDES); fly('19:34', T, 5, FLOCK, 0.8); take('19:47', 'missile'); fly('19:41', V, 5, FRONT); fly('19:48', R, 7, ARC, 0.6); fly('19:54', R, 7, FLOCK, 0.6); meet('19:58', V, 179, 4); meet('19:58', V, 180, 4);
    meet('20:05', 'grievous', 215); take('20:07', 'missile', -3); take('20:15', 'missile', 3); fly('20:14', V, 5, FRONT); fly('20:24', V, 5, SIDES); fly('20:33', V, 5, CROSS); meet('20:52', V, 221, 2); meet('20:56', V, 222, 2); ship('21:02', YWING, 218); ship('21:02', YWING, 220); ship('21:05', TORRENT, 219); ship('21:05', TORRENT, 223);
    // the fleet that comes at the end, measured from the film (five ships, each within four pixels)
    ship(0, VENATOR, [27481, 1521, 9483, -0.09], { meet: undefined, at: 188.2, ends: true }); ship(0, VENATOR, [27716, 1188, 9801, -0.23], { meet: undefined, at: 188.2, ends: true }); ship(0, VENATOR, [28055, 1359, 10154, -0.61], { meet: undefined, at: 189.2, ends: true }); ship(0, VENATOR, [27145, 1208, 9945, 0.22], { meet: undefined, at: 190.6, ends: true }); ship(0, VENATOR, [28291, 1032, 10372, -0.92], { meet: undefined, at: 190.6, ends: true });
  }),
  feluciaground: film(1311, 1.1, ({ fly, ship, meet, take, land, march }) => {
    march('22:35', 'walker', 0, 2, 3); march('22:38', 'walker', -14, 3, 4); march('22:42', 'walker', 12, 2, 3); march('23:07', 'walker', 0, 2, 3); march('23:50', 'walker', -6, 1, 5); march('23:52', 'walker', -10, 2, 4);          // where the film shows them
    land('23:51', 'aat', -2); land('24:02', 'aat', -4, 6); land('24:03', 'spider', -1); land('24:06', 'aat', 12);
    land('24:58', 'spider', -26, -30); land('25:02', 'spider', 26, 31); land('24:57', 'aat', 26, 32, 29); march('25:01', 'stap', 2, 1, 4, 5); march('25:02', 'walker', -14, 2, 3); march('24:58', 'walker', -16, 2, 4); march('25:03', 'walker', 14, 1, 2);
    fly('21:56', V, 5, FRONT); fly('22:02', V, 6, SIDES); fly('22:08', V, 5, FLOCK, 0.9); fly('22:14', V, 6, CROSS); fly('22:20', V, 6, FRONT); take('22:42', 'ring', -3); take('22:43', 'shield', 3); fly('22:32', V, 5, SIDES); fly('22:39', H, 5, FRONT);
    meet('22:44', V, 576, 2); meet('22:46', V, 577, 2); meet('22:46', V, 578, 2); fly('22:47', V, 6, ARC, 0.8); fly('22:54', V, 6, RING); fly('23:01', H, 5, SIDES); take('23:14', 'missile'); fly('23:08', V, 6, FRONT); take('23:20', 'shield'); fly('23:15', T, 6, CROSS); fly('23:22', V, 6, FLOCK, 0.9); fly('23:29', H, 5, FRONT); fly('23:36', V, 6, SIDES);
    ship('23:49', GUNSHIP, 321); ship('23:49', GUNSHIP, 322); take('23:48', 'safe', -3); take('23:49', 'ring', 3); fly('23:43', T, 6, FRONT); fly('23:52', V, 6, ARC, 0.8); fly('24:00', V, 5, SIDES); fly('24:08', V, 6, CROSS); fly('24:18', H, 6, FRONT); fly('24:25', T, 6, SIDES);
    fly('24:32', H, 6, FLOCK, 0.9); fly('24:39', T, 6, FRONT); fly('24:46', V, 5, RING); take('24:50', 'ring', -3); fly('24:54', V, 5, FRONT);
  }),
  // the cruisers, and the frigate beside the way, measured from the film: the zone's files name their gunfire and explosions but not where they stand
  feluciaspace: film(1561, 1.2, ({ fly, ship, meet, take }) => {
    ship(0, 'Ship_RepublicDestroyerOpen', [[27708, 400, 3000, 0, 1], [27733, 400, 3000, 0, 1]], { meet: undefined, at: 0 }); ship(45, VENATOR, [28900, 318, 3000, 1.5708], { ends: true }); ship(30, VENATOR, 197, { meet: undefined, at: 0 }); ship(1, FRIGATE, [30516, 400, 3000, -1.5708], { ends: true }); ship(1, VENATOR, [28400, 430, 2100, 0.97], { ends: true }); ship('26:25', GUNSHIP, 372); ship('26:25', GUNSHIP, 582); fly('26:05', V, 6, PASS); fly('26:10', V, 7, FRONT); fly('26:15', V, 6, SIDES); fly('26:20', V, 6, CROSS); take('26:25', 'missile', -3); take('26:26', 'safe', 3); meet('26:25', V, 203, 4); ship('26:35', GUNSHIP, 224);
    fly('26:27', V, 6, FRONT); fly('26:34', T, 5, RING); fly('26:41', V, 5, SIDES); fly('26:49', V, 5, [193, 194]); meet('27:04', V, 211, 4); ship('27:08', JEDI, 157); fly('26:57', V, 6, FRONT); fly('27:04', H, 5, CROSS); take('27:12', 'shield'); fly('27:11', V, 6, [199, 200, 204, 205]); fly('27:19', V, 5, SIDES); meet('27:30', V, 209, 4); ship('27:40', TORRENT, 213); ship('27:30', GUNSHIP, 226);
    fly('27:26', V, 6, FRONT); fly('27:33', T, 6, ARC, 0.8); fly('27:40', T, 7, FRONT); fly('27:46', T, 6, SIDES); fly('27:52', T, 7, FLOCK, 0.8); take('28:03', 'shield'); fly('27:59', V, 6, CROSS); fly('28:05', R, 7, ARC, 0.6); fly('28:11', R, 6, FRONT); ship('28:20', GUNSHIP, 206); ship('28:20', GUNSHIP, 247); fly('28:17', V, 6, SIDES);
    ship('28:31', GUNSHIP, 585); ship('28:31', GUNSHIP, 586); ship('28:33', GUNSHIP, 225); fly('28:23', V, 6, RING); fly('28:29', H, 6, FRONT); ship('28:36', TORRENT, 210); fly('28:36', V, 6, SIDES); fly('28:42', V, 6, FRONT); ship('28:39', GUNSHIP, 248); fly('28:48', T, 5, CROSS); ship('28:49', TORRENT, 212); ship('28:49', TORRENT, 572);
  }),
  austan: film(1795.3, 1.5, ({ fly, ship, meet, take }) => {
    fly('30:00', V, 5, PASS); ship('30:10', GUNSHIP, 508); fly('30:05', V, 5, FRONT); meet('30:16', D, 338); fly('30:11', V, 5, SIDES); ship('30:15', FRIGATE, 339); ship('30:15', FRIGATE, 505); fly('30:17', R, 7, ARC, 0.6); meet('30:21', T, 509, 3); meet('30:21', T, 510, 3); meet('30:21', D, 337); fly('30:24', T, 5, FRONT); fly('30:30', V, 6, CROSS);
    meet('30:37', D, 325); ship('30:37', FRIGATE, 506); take('30:43', 'missile', -3); take('30:44', 'ring', 3); fly('30:37', V, 5, [327, 328]); fly('30:44', V, 5, [331, 332]); fly('30:51', T, 5, [329, 330]); fly('30:58', V, 5, SIDES); fly('31:05', V, 6, [327, 328, 329]); meet('31:07', D, 511); ship('31:10', FRIGATE, 507); fly('31:12', H, 5, FRONT); fly('31:19', T, 6, [320, 292]);
    take('31:24', 'shield'); fly('31:26', 'dooku', 1, [334, 55, 335, 320, 327, 328, 329, 332], 0, { chain: true }); meet('31:33', T, 333, 3); meet('31:33', V, 336, 3); meet('31:36', V, 632, 3); meet('31:37', D, 512); meet('31:50', D, 323); meet('32:09', D, 324); fly('31:36', V, 6, FRONT); fly('31:44', V, 5, SIDES); take('31:46', 'missile'); fly('31:52', V, 6, CROSS); fly('32:00', T, 5, FRONT); take('32:02', 'shield'); fly('32:07', V, 5, [331, 332]);
  }),
  saleucami: film(1999, 1.4, ({ fly, ship, meet, take }) => {
    ship('33:32', GUNSHIP, 363); ship(0, VENATOR, [3240, 760, 2123, 2.33], { meet: undefined, at: 80, ends: true }); fly('33:24', V, 6, PASS); fly('33:29', V, 6, FRONT); fly('33:35', R, 7, ARC, 0.6); meet('33:40', T, 357, 4); fly('33:41', T, 6, FRONT); fly('33:47', T, 5, SIDES); fly('33:54', V, 6, [359, 360]); take('34:02', 'shield', -3); take('34:03', 'missile', 3); fly('34:01', V, 6, CROSS);
    fly('34:08', V, 5, [361, 362], 0.9); fly('34:15', H, 6, FRONT); fly('34:21', H, 6, SIDES); fly('34:27', H, 6, FLOCK, 0.9); ship(0, FRIGATE, 353, { meet: undefined, at: 48, ends: true }); fly('34:34', V, 6, [368, 370], 0.9); fly('34:41', V, 6, FRONT); fly('34:48', T, 6, SIDES); take('34:56', 'ring', -3); take('34:58', 'shield', 3); fly('34:55', V, 6, [385, 390]); meet('35:14', D, 383);
    fly('35:02', V, 6, ARC, 0.8); fly('35:09', H, 5, FRONT); fly('35:16', V, 5, SIDES); fly('35:22', V, 7, FRONT); fly('35:28', V, 7, CROSS); fly('35:34', V, 7, FLOCK, 0.9); fly('35:41', V, 7, SIDES); ship(0, FRIGATE, 355, { meet: undefined, at: 60.5, ends: true }); ship(0, FRIGATE, 354, { meet: undefined, at: 56, ends: true }); meet('36:06', D, 384, 2); fly('35:48', T, 5, FRONT); meet('36:16', D, 354); fly('35:56', V, 6, [359, 360]); fly('36:03', H, 5, FRONT);
    ship(0, VENATOR, 352, { meet: undefined, at: 81, ends: true }); ship('36:36', VENATOR, 356); ship('36:36', GUNSHIP, 377); ship('36:41', GUNSHIP, 379);
  }),
  malevolence: film(2240.9, 1.45, ({ fly, ship, meet, take }) => {
    fly('37:25', V, 5, [59, 47]); fly('37:31', V, 5, [58, 117]); take('37:34', 'missile'); fly('37:37', T, 5, [53, 49]); take('37:44', 'ring', -3); fly('37:43', V, 6, [63, 62], 0.9); fly('37:49', V, 6, [97, 98]); fly('37:55', H, 5, [118, 119]); ship('37:57', TORRENT, 78); ship('37:57', TORRENT, 79); take('38:04', 'missile', -3); take('38:05', 'safe', 3);
    fly('38:01', V, 6, [106, 107]); meet('38:15', V, 81, 2); meet('38:15', V, 82, 2); fly('38:08', V, 6, [134, 135]); fly('38:14', T, 6, [120, 126]); fly('38:21', V, 6, [127, 129, 130, 131]); fly('38:28', V, 6, [118, 119]); take('38:34', 'ring'); fly('38:34', H, 6, [132, 133]); take('38:44', 'shield'); fly('38:41', V, 6, [97, 98]); take('38:50', 'missile'); fly('38:48', T, 6, [141, 143]); fly('38:55', V, 6, [58, 117]);
    take('39:06', 'ring'); fly('39:02', V, 6, [134, 135]); fly('39:09', V, 5, [118, 119]); take('39:16', 'shield'); fly('39:16', H, 5, [120, 126]); take('39:24', 'safe', -3); take('39:25', 'missile', 3); ['83', '84', '85', '86'].forEach((p) => meet('39:24', V, +p, 2)); fly('39:24', T, 5, [138, 139]); fly('39:31', V, 5, [97, 98]); fly('39:38', V, 6, [58, 117]); fly('39:45', V, 5, [132, 133]); take('39:52', 'shield');
    ship('39:36', YWING, 71); ship('39:36', YWING, 72); ship('39:36', YWING, 73); ship('39:31', YWING, 90); ship('39:41', YWING, 75); ship('39:50', YWING, 76); ship('39:53', YWING, 91); fly('39:52', T, 6, [118, 119]); fly('39:58', V, 6, [134, 135]); take('40:04', 'missile'); fly('40:04', H, 5, [58, 117]); take('40:10', 'ring', -3); ship('40:02', YWING, 109); ship('40:02', YWING, 125); ship('40:05', YWING, 77); fly('40:10', V, 6, [97, 98]); fly('40:16', T, 5, [120, 126]);
  }),
  ortoplutonia: film(2502.4, 1.15, ({ fly, ship, meet, take, land, march, hang }) => {
    march('43:28', 'stap', 0, 1, 3, 6); march('43:58', 'stap', 5, 1, 3, 6); march('44:08', 'stap', 0, 2, 3, 4); march('44:11', 'stap', -4, 2, 4, 4); march('44:14', 'stap', 2, 2, 3, 4); land('44:04', 'aat', 14); land('44:12', 'aat', 12, 8, 14); land('44:16', 'mtt', 20); hang('44:12', '45:20');          // where the film shows them
    ship(8, GUNSHIP, 433); fly('41:49', V, 6, FRONT); fly('41:55', V, 6, SIDES); fly('42:01', V, 6, [293, 297], 0.8); fly('42:07', V, 6, [400, 401], 0.8); ship('42:06', GUNSHIP, 418); ship('42:12', GUNSHIP, 432); fly('42:13', V, 6, CROSS); meet('42:23', D, 421); fly('42:21', V, 5, FRONT); take('42:32', 'shield', -3); take('42:33', 'ring', 3); ship('42:37', GUNSHIP, 422); fly('42:29', V, 5, ARC, 0.8);
    fly('42:37', T, 6, FRONT); fly('42:43', V, 6, [404, 405]); fly('42:49', T, 6, TURN); fly('42:55', V, 6, SIDES); fly('43:01', V, 6, FLOCK, 0.9); fly('43:10', V, 5, FRONT); fly('43:18', H, 5, SIDES); fly('43:26', V, 5, [404, 405]);
    ship('43:15', GUNSHIP, 423); ship('43:30', GUNSHIP, 424); ship('43:28', GUNSHIP, 429); ship('43:28', GUNSHIP, 428); take('43:40', 'shield'); meet('43:38', 'spider', 633, 2, 3); meet('43:42', 'spider', 634); meet('43:42', 'spider', 635); meet('43:42', 'spider', 636); fly('43:36', V, 5, FRONT); fly('43:44', H, 6, FRONT); fly('43:51', H, 6, SIDES);
    fly('44:00', V, 5, [419, 420]); fly('44:08', V, 5, SIDES); fly('44:16', T, 6, FRONT); fly('44:23', H, 5, CROSS); fly('44:31', V, 5, FRONT); fly('44:39', V, 5, [404, 405]);
    fly('44:46', T, 6, SIDES); fly('44:53', V, 6, FLOCK, 0.9); fly('45:00', H, 5, FRONT); take('45:06', 'shield'); fly('45:07', V, 6, CROSS); fly('45:14', T, 6, FRONT); ship('45:22', TORRENT, 489); ship('45:22', TORRENT, 490); ship('45:22', TORRENT, 491);
  }),
};
// when the closing film begins, in seconds of each flight; read off the same recordings
export const FILM = { excarga: 153, quell: 184, ambush: 146.2, mustafar: 186, kamino: 120.7, christophsis: 124.2, dorin: 201, feluciaground: 195, feluciaspace: 176, austan: 146.7, saleucami: 187, malevolence: 197, ortoplutonia: 219.6 };
export const FACES = { 'Anakin Skywalker': 759, 'Clone Trooper': 768, 'Clone Pilot': 767, 'Obi-Wan Kenobi': 779, 'Plo Koon': 780, 'Count Dooku': 770, 'Wullf Yularen': 784, 'Admiral Yularen': 784 };          // image sets of the portraits
