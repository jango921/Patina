// The six tracks of Speeder Bike Racing. map: the number of the small map in the original HUD; music: the sound emitter called after the track.
// Which of the Coruscant skies belongs to which track, and where the two other skies of Orto Plutonia begin, was server data: see web/src/sr/.
const CORUSCANT = { open: 'sky_coruscant_bbe' }, ORTO = { open: 'sky_ortoplutonia_bbe', cave: 'sky_ortoplutonia_caves_bbe', inside: 'sky_ortoplutonia_interior_bbe' };
export const TRACKS = [
  { id: 'Coruscant1', zone: 'SR_Coruscant_bbe', map: 1, music: 2137, skies: CORUSCANT },
  { id: 'Coruscant2', zone: 'SR_Coruscant_Track2_bbe', map: 2, music: 2138, skies: { open: 'sky_coruscant_industrial_bbe', city: 'sky_coruscant_bbe' } },
  { id: 'Coruscant3', zone: 'SR_Coruscant_Track3_bbe', map: 3, music: 2139, skies: { open: 'sky_coruscant_industrial2_bbe', city: 'sky_coruscant_bbe' } },
  { id: 'Orto1', zone: 'SR_OrtoPlutonia_Track1_bbe', map: 4, music: 2134, skies: ORTO },
  { id: 'Orto2', zone: 'SR_OrtoPlutonia_Track2_bbe', map: 5, music: 2135, skies: ORTO },
  { id: 'Orto3', zone: 'SR_OrtoPlutonia_Track3_bbe', map: 6, music: 2136, skies: ORTO },
];
// The bikes one can choose, three colours each, by the numbers of their names. SpeederRaceSpeederConfigs.txt gives three of the four another model than the one the name and its picture belong to; here the names count.
const COLORS = (adr) => ['', 'Alt01_', 'Alt02_'].map((c) => adr.replace(/bbe$/, c + 'bbe.dds'));
export const BIKES = [
  { adr: 'Speeder_barc_bbe', sound: 'Barc', names: [5824, 5826, 5828] },
  { adr: 'Speeder_ZephyrG_bbe', sound: 'ZephyrG', names: [5830, 5832, 5834] },
  { adr: 'Speeder_Starhawk_bbe', sound: 'Starhawk', names: [5842, 5844, 5846] },
  { adr: 'Speeder_74Z_bbe', sound: '74Z', names: [5836, 5838, 5840] },
].map((b) => ({ ...b, looks: COLORS(b.adr) }));
// The six stages: numbers of their texts and pictures; say: what the narrator says on the start screen.
// Their order, all open from the start, is that of the map in a film; short: the node of each on that map (MiniGameFlowStageSelect.swf).
const NODES = { Orto1: '02', Orto2: '05', Orto3: '06', Coruscant1: '01', Coruscant2: '03', Coruscant3: '04' };
export const STAGES = ['Orto', 'Coruscant'].flatMap((p) => [1, 2, 3].map((n) => { const k = p === 'Orto' ? 1 : 0; return { id: `${p}${n}`, short: `stage${NODES[p + n]}`, title: 7020 + k * 3 + n, text: 15124 + k, tile: k ? [233, 234, 1919][n - 1] : 229 + n, icon: 1791 + k * 3 + n, say: 1507 + k }; }));
// The checkpoints of each track in the order they are passed: numbers of the sheets in its collision file as Walls.gates lists them. The files do not say the order; it follows from the way each sheet faces and the arrows along the walls,
// and the small maps and films agree. Left out are those of the other ways one can go: on the first track of Coruscant 18, 17, 46, 45, 16 (a tunnel), 27, 26, 40 and 51, 20, 44.
export const ROUTES = {
  Coruscant1: { main: [7, 6, 5, 4, 38, 3, 2, 49, 1, 0, 53, 52, 39, 37, 36, 35, 34, 33, 32, 50, 31, 30, 29, 41, 28, 42, 25, 24, 43, 23, 22, 21, 15, 14, 19, 47, 13, 12, 48, 11, 10, 9, 8] },
  Coruscant2: { main: [9, 10, 11, 12, 13, 14, 15, 16, 17, 51, 52, 0, 1, 2, 3, 4, 35, 36, 54, 53, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 18, 5, 6, 7, 8] },
  Coruscant3: { main: [48, 47, 46, 45, 44, 43, 42, 41, 40, 39, 38, 37, 53, 54, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 50, 49] },
  Orto1: { main: [9, 0, 1, 2, 3, 4, 5, 6, 7, 14, 13, 8, 10, 12, 11] },
  Orto2: { main: [14, 15, 0, 16, 17, 7, 8, 9, 10, 11, 12, 13, 1, 2, 3, 4, 5, 6] },
  Orto3: { main: [17, 16, 15, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 12, 13, 14, 0] },
};
