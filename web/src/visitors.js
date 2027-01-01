// The visitors of the rooms, on top of those Oxide lists (people.js): our choice, asked for by the user. Looks and animations are the game's own
// (tools/build-actors.mjs). Nobody of them has a name. How they behave: crowd.js. A name after Talk_ or Walk_ is one of the game's recipes.
const stand = (name, x, z, lx, lz, more) => ['Hall' + name, x, z, lx, lz, undefined, more];
// people in a ring round x, z, facing each other; the first stands at `from` degrees
const ring = (chat, x, z, from, names, r = names.length > 2 ? 0.95 : 0.7) => names.map((n, i) => { const a = (from + i * 360 / names.length) * Math.PI / 180; return stand('Talk_' + n, x + Math.sin(a) * r, z + Math.cos(a) * r, x, z, { chat }); });
const walk = (name, id, ...way) => stand('Walk' + name, way[0][0], way[0][1], way[1][0], way[1][1], { id, way });
const keeps = (name, x, z, how) => stand('Walk' + name, x, z, x, z + 1, how);
const scene3 = (names, x, z, lx, lz) => names.map((n) => stand(n, x, z, lx, lz, { apart: true }));
const above = (p) => { p[5] = 30.5; return p; };
export const VISITORS = {
  Hallway: [
    ...scene3(['JuggleJedi', 'JuggleA', 'JuggleB', 'JuggleItems'], 0, -21, 0, 0), ...scene3(['HelmetA', 'HelmetB'], -31.5, 27, 0, 27),
    stand('DataPad', 31, -7.2, 24, 4), stand('MeditateA', -6.6, -19.6, 0, -14), stand('MeditateB', -5.4, -21.6, 0, -14),
    ...ring('a', -10, 6.2, 20, ['HumanMale_AmbientJedi02', 'TwilekFemale_AmbientJedi05', 'TogrutaMale_AmbientJedi05']),
    ...ring('b', 22, 3.6, 0, ['Clone_Ambient09', 'HumanFemale_AmbientJedi03', 'CloneS4_Ambient02', 'ZabrakMale_AmbientJedi02'], 1.1),
    ...ring('c', -21.5, 13, 80, ['PantoranFemale_AmbientJedi02', 'RodianMale_jediSimple02']),
    ...ring('d', -22, -7.3, 60, ['CloneS4_Ambient01', 'ZabrakFemale_AmbientJedi01', 'HumanMale_AmbientJedi04']),
    ...ring('e', 33.3, 9.5, 30, ['Clone_uniform02', 'HumanFemale_uniform01']),
    ...ring('f', 9.5, 7.2, 100, ['TwilekFemale_AmbientJedi11', 'PantoranMale_AmbientJedi03']),
    // two who watch the juggling
    stand('Talk_TwilekMale_AmbientJedi03', 1.1, -15.4, 0.2, -20, { chat: 'g' }), stand('Talk_PantoranFemale_AmbientJedi04', -0.4, -15.2, 0, -20, { chat: 'g' }),
    // and those who walk: from window to window, along the water, from door to door
    walk('_HumanFemale_AmbientJedi01', 'pair', [-28, -2.6], [-13, -1.8], [0, -0.4], [13, -1.8], [27, -2.6], [29.6, 4], [29.6, 14], [29.6, 29, 14, 24, 36], [28.2, 14], [28.2, 4], [26, -0.6], [13, 0.4], [0, 1.6], [-13, 0.4], [-26, -0.6, 12]),
    keeps('_HumanMale_AmbientJedi01', -28, -1.7, { beside: 'pair' }),
    walk('_CloneS4_Ambient03', 'patrol', [-29.5, 24], [-29.5, 14], [-29.5, 2], [-26, 0.8], [-13, 1.8], [0, 3], [13, 1.8], [26, 0.8, 5, 26, -9], [13, -0.2], [0, 1], [-13, -0.2], [-26, -1], [-27.6, 4], [-27.6, 14], [-27.6, 24], [-25, 31, 6, 0, 31]),
    keeps('_Clone_Ambient12', -28.6, 24, { beside: 'patrol' }),
    walk('_TwilekFemale_AmbientJedi01', 'alone', [31.2, 26], [31.2, 14], [31.2, 2], [18, -3.6], [9.5, -4, 9, 0, -20], [0, -2.6], [-18, -3.8], [-31, -1], [-32.4, 9, 7, -37, 6.5], [-31, -2], [-18, -2.8], [0, -1.6], [18, -2.6], [31, 0], [32.2, 14.5], [31.8, 26, 5, 20, 26]),
    walk('_TwilekMale_jediRobe04', 'thinker', [-20.2, 18], [-20.2, 26, 10, 0, 26], [-24.5, 27], [-24.5, 10], [-19.8, 8, 9, 0, 20], [-24.5, 10], [-24.5, 17]),
    walk('_HumanMale_uniform01', 'officer', [33, 24], [32.6, 14], [31.6, -1.6, 8, 36, -3.7], [30.6, 3], [27.2, 5.8], [19.8, 8.2, 8, 5, 20], [27.2, 6.8], [30.8, 13]),
    walk('_ZabrakFemale_AmbientJedi06', 'droid', [16, -5.4], [0, -4.8], [-15, -5], [-30, -4.6, 6, -30, -12], [-29, 6], [-23, 6.6], [-16.5, 3.6, 7, -9, 12], [-14, 2.6], [0, 4.6], [14, 2.8], [18, -1.6]),
    keeps('R2', 17, -5.4, { behind: 'droid' }),
    walk('Mouse', 'mouse', [33.5, -5.6], [17, -5.2], [0, -3.6], [-17, -5.4], [-33.4, -5.4], [-34, 1], [-33.6, 11], [-33.6, 21, 3], [-26, 11], [-26, 3], [-12, 3.6], [0, 5.6, 2], [12, 4.6], [17, 3], [25.6, 6.4], [33.8, 3]),
    walk('Gonk', 'gonk', [-23.5, 17], [-23.5, 32, 6], [-33, 32, 9], [-33.6, 16, 5]),
  ],
  Hangar: [
    stand('Mechanic', -90, -0.5, -90, -6),
    ...ring('a', -107, 3, 20, ['Clone_Ambient03', 'Clone_Generic02_Orange', 'PantoranMale_uniform01']),
    ...ring('b', -88, 16, 0, ['Clone_Generic03_Green', 'CloneS4_Ambient04', 'HumanFemale_AmbientJedi02']),
    ...ring('c', -73, 0.6, 70, ['HumanMale_uniform02', 'Clone_Generic02_Red']),
    ...ring('d', -105, 17, 110, ['Clone_Ambient04', 'TwilekMale_uniform01']),
    ...ring('e', -72, 15, 0, ['Clone_Ambient08', 'CloneS4_Ambient05', 'HumanMale_uniform03']),
    ...ring('f', -113, 14.6, 90, ['ZabrakMale_AmbientJedi01', 'Clone_Generic01_Blue']), stand('WalkR2', -111.2, 15.6, -113, 14.6),
    // two at Kit Fisto's speeders
    stand('Talk_Clone_Ambient14', -110.4, 25.8, -114.7, 25, { chat: 'g' }), stand('Talk_PantoranMale_uniform02', -110.8, 24.2, -114.7, 25, { chat: 'g' }),
    stand('WalkPit', -83.6, 1.6, -90, 0), stand('WalkPit', -84.6, 2.6, -83, 1), stand('WalkGonk', -92.6, 2, -88, 6), stand('WalkMouse', -99.6, 5, -90, 6),
  ],
  Lounge: [
    ...['BallJedi', 'Balls'].map((n) => stand(n, 11.8, -9, 5, -9)), stand('Talk_ZabrakFemale_AmbientJedi02', 8.7, -9.8, 11.8, -9, { chat: 'g' }), stand('Talk_HumanMale_AmbientJedi03', 8.9, -7.9, 11.8, -9, { chat: 'g' }),
    stand('Waiter', 7, 7.4, 0, 3),
    ...ring('a', 0.6, -6.4, 0, ['HumanFemale_AmbientJedi04', 'PantoranMale_AmbientJedi01', 'Clone_Generic01_Purple']),
    ...ring('b', 12, 3.9, 40, ['TwilekFemale_AmbientJedi03', 'HumanMale_AmbientJedi07', 'Clone_Generic03_Orange']),
    ...ring('c', -12, -2.8, 90, ['ZabrakMale_AmbientJedi03', 'PantoranFemale_AmbientJedi01']),
    ...ring('d', 10.6, 13, 0, ['TogrutaMale_AmbientJedi05', 'HumanFemale_Ambient01']),
    ...ring('e', -15.5, 10.6, 90, ['Clone_Generic02_Green', 'TwilekMale_AmbientJedi01']),
    ...ring('f', -13.6, 1.8, 90, ['PantoranFemale_AmbientJedi03', 'PantoranMale_AmbientJedi02']),
    ...ring('h', 2.4, 5.6, 0, ['TogrutaMale_AmbientJedi04', 'HumanFemale_AmbientJedi06', 'Clone_Ambient11']), stand('WalkR2', 0.6, 6.4, 2.4, 5.6),
  ],
  WarRoom: [
    stand('DataPad', 74.4, -8.2, 66.4, -6),
    // two at the far side of the holotable
    stand('Talk_HumanMale_uniform04', 63, -9.6, 66.4, -6, { chat: 'h' }), stand('Talk_TogrutaFemale_uniform01', 69.6, -9.8, 66.4, -6, { chat: 'h' }),
    ...ring('a', 84.4, 4, 0, ['Clone_uniform01', 'PantoranFemale_uniform01', 'CloneS4_Ambient04']),
    ...ring('b', 65.4, 6, 90, ['ZabrakMale_uniform01', 'Clone_uniform03']),
    ...ring('c', 87, 11, 60, ['TwilekMale_uniform02', 'HumanMale_uniform05']),
    ...ring('d', 60, 1.6, 90, ['Clone_uniform04', 'PantoranMale_uniform02']),
    ...ring('e', 75.4, 5, 0, ['HumanMale_uniform06', 'CloneS4_Ambient05', 'HumanFemale_uniform01']), stand('WalkMouse', 72.6, 0.2, 66, 0),
  ],
  // only upstairs, on the gallery round the exercises
  TrainingRoom: [
    ...ring('a', 31, 12, 30, ['HumanMale_uniform05', 'Clone_Generic01_Red', 'ZabrakFemale_AmbientJedi03']),
    ...ring('b', 31, -18, 0, ['Clone_Generic02_Blue', 'HumanFemale_AmbientJedi05', 'TogrutaMale_AmbientJedi06']),
    ...ring('c', 21.6, 2, 0, ['PantoranMale_AmbientJedi04', 'TwilekFemale_AmbientJedi12']),
    ...ring('d', 8.4, -34, 90, ['Clone_Generic03_Blue', 'ZabrakMale_AmbientJedi04']),
    ...ring('e', 12, 34, 90, ['Clone_Ambient05', 'HumanMale_AmbientJedi07']),
    // these look down at the exercises
    stand('Talk_PantoranFemale_AmbientJedi06', 23.6, 11.2, 0, 11, { chat: 'g' }), stand('Talk_Clone_Generic01_Green', 23.6, 9.4, 0, 11, { chat: 'g' }),
    stand('Talk_HumanMale_AmbientJedi03', 23.6, -9, 0, -11, { chat: 'h' }), stand('Talk_ZabrakFemale_AmbientJedi05', 23.6, -10.8, 0, -11, { chat: 'h' }),
    stand('MeditateA', 33, -6.6, 0, -6.6), stand('MeditateB', 33.2, -4.4, 0, -4.4),
    ['PushUpClone', 31.4, 22.4, 0, 22.4, undefined], ['PushUpClone', 31, 24.4, 0, 24.4, undefined],
    ...ring('f', 17, 30.6, 0, ['Clone_Ambient11', 'Clone_Ambient14', 'HumanFemale_AmbientJedi06']),
    ...ring('i', 28.6, -3, 40, ['TwilekMale_AmbientJedi04', 'PantoranFemale_AmbientJedi03', 'Clone_Ambient08']), stand('WalkR2', 27, -1.4, 28.6, -3),
    ...ring('j', 20, -31, 90, ['ZabrakMale_AmbientJedi01', 'PantoranMale_AmbientJedi02']),
  ],
  // it is quiet here: small groups and readers
  Archives: [
    stand('Reader', 3, -24, 3, 0), stand('Reader', -31, -15, 0, -10), stand('DataPad', 17, 23, 10, 10), stand('MeditateB', -1.2, 24.4, 0, 0), stand('MeditateA', 1.4, 24.4, 0, 0),
    ...ring('a', -20, 7, 60, ['ZabrakFemale_AmbientJedi02', 'HumanMale_AmbientJedi03']),
    ...ring('b', 12, 7.4, 0, ['PantoranMale_AmbientJedi05', 'HumanFemale_AmbientJedi05', 'TogrutaMale_AmbientJedi06']),
    ...ring('c', 23, -14, 90, ['TwilekFemale_AmbientJedi12', 'ZabrakMale_AmbientJedi05']),
    ...ring('d', -12, -24.4, 20, ['TwilekMale_AmbientJedi01', 'PantoranFemale_AmbientJedi06', 'HumanMale_AmbientJedi07']),
    ...ring('e', -20, 25, 0, ['HumanFemale_AmbientJedi04', 'PantoranMale_AmbientJedi01']),
    ...ring('f', 0, 19.6, 90, ['PantoranFemale_AmbientJedi03', 'PantoranMale_AmbientJedi02']),
    ...ring('g', -8, -6.6, 40, ['ZabrakMale_AmbientJedi01', 'HumanFemale_AmbientJedi06', 'TwilekMale_AmbientJedi04']), stand('WalkR2', -9.8, -5.6, -8, -6.6),
  ],
  // the shops: on the terrace below, round the middle and on the walk above (these have a height of their own, for there are floors under them)
  Veranda: [
    ...ring('a', -37, 28, 20, ['HumanFemale_AmbientJedi03', 'Clone_Ambient03', 'TogrutaMale_AmbientJedi05']),
    ...ring('b', -26.6, 27.4, 90, ['PantoranMale_AmbientJedi03', 'TwilekFemale_AmbientJedi05']),
    ...ring('c', -16, 29, 0, ['Clone_Generic03_Green', 'HumanMale_AmbientJedi04', 'ZabrakFemale_AmbientJedi01', 'PantoranFemale_AmbientJedi04'], 1.1),
    ...ring('d', -5, 27.4, 40, ['ZabrakMale_AmbientJedi02', 'TwilekFemale_AmbientJedi11', 'CloneS4_Ambient02']),
    ...ring('e', 8, 29, 90, ['TwilekMale_AmbientJedi03', 'HumanFemale_Ambient01']), stand('WalkR2', 9.6, 30.4, 8, 29),
    ...ring('f', -31.4, 7, 0, ['Clone_Generic02_Orange', 'HumanMale_AmbientJedi07']), ...ring('g', -0.6, 7, 0, ['PantoranFemale_AmbientJedi01', 'RodianMale_jediSimple02']),
    ...ring('h', -23.4, 8, 60, ['HumanMale_AmbientJedi02', 'ZabrakFemale_AmbientJedi02']), ...ring('i', -8.6, 8, 20, ['TwilekMale_AmbientJedi01', 'Clone_Generic02_Red', 'HumanFemale_AmbientJedi04']),
    ...ring('j', -27, -0.8, 90, ['PantoranFemale_AmbientJedi02', 'Clone_Generic01_Purple']).map(above), ...ring('k', -10, -0.8, 0, ['TogrutaMale_AmbientJedi06', 'HumanFemale_AmbientJedi02', 'HumanMale_AmbientJedi03']).map(above),
    // customers, a little to the side of the shopkeepers
    above(stand('Talk_ZabrakMale_AmbientJedi05', -22.6, -2.6, -21.2, -4.9, { chat: 'l' })), above(stand('Talk_TwilekFemale_AmbientJedi03', -20, -2.5, -21.2, -4.9, { chat: 'l' })),
    stand('Talk_Clone_Ambient05', 17.2, 28.6, 18.6, 26, { chat: 'm' }), stand('Talk_PantoranMale_AmbientJedi05', 19.8, 28.7, 18.6, 26, { chat: 'm' }),
    stand('Talk_HumanFemale_AmbientJedi05', -45.6, 26.4, -44.2, 23.8, { chat: 'n' }), stand('Talk_Clone_Generic03_Orange', -43, 26.5, -44.2, 23.8, { chat: 'n' }),
  ],
};
