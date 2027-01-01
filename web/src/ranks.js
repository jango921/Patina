// The battle classes and their ranks: plain numbers, used by the page, by the server and by tools/build-locale.mjs.
// From the game's files: the numbers of the classes (ScriptsBase.lua, ProfessionWindow.swf), their pictures (Images.txt) and the numbers of their names in the game's texts.
// From the fan wiki (cwa.fandom.com: Battle class, Specialty class, Jedi Champion Gear): the experience each rank needs, the same for every class, and which part of the gear comes with which grade.
//   Its two pages differ on the sixth rank (9375 and 8843); 8843 is used here, as it lies on the curve of the others.
// By likeness only: the parts of the Sith, Mercenary and Exile gear come in the order known from the Jedi and the Troopers.
const three = (from) => Array.from({ length: 15 }, (_, i) => from + i), grades = (from, last) => [0, 1, 2, 3, 4].map((i) => from + i).concat(last);
export const TROOPER = 1, JEDI = 1001, SITH = 1002, MERCENARY = 1003, SCOUNDREL = 1004, TECHNICIAN = 1005, EXILE = 1006;
export const BATTLE = 2, SPECIALTY = 3;                    // the kinds, as the window asks for them
// name: text; ranks: texts of the sixteen ranks; titles: texts of the six grades; gear: boots, gloves, headgear, weapon, suit; started: the message on choosing it for the first time
export const CLASSES = [
  { id: TROOPER, type: BATTLE, name: 52577, icon: 6164, ranks: [...three(52717), 52602], titles: grades(52597, 52602), gear: [3105, 3106, 3107, 3108, 3104], started: 'BC_Start_Trooper.swf' },
  { id: JEDI, type: BATTLE, name: 52575, icon: 6163, ranks: [...three(52702), 52596], titles: grades(52591, 52596), gear: [3111, 3112, 3113, 3133, 3110], started: 'BC_Start_LightSide.swf' },
  { id: SITH, type: BATTLE, name: 52576, icon: 6162, ranks: [...three(52732), 52608], titles: grades(52603, 52608), gear: [3115, 3116, 3117, 3118, 3114], started: 'BC_Start_DarkSide.swf' },
  { id: MERCENARY, type: BATTLE, name: 52578, icon: 6165, ranks: [...three(52747), 52614], titles: grades(52609, 52614), gear: [3140, 3141, 3142, 3143, 3139], started: 'BC_Start_Mercenary.swf' },
  { id: EXILE, type: BATTLE, name: 54573, icon: 7021, ranks: [...three(54558), 54573], titles: grades(60745, 60744), gear: [3834, 3832, 3831, 3835, 3833] },
  { id: SCOUNDREL, type: SPECIALTY, name: 53679, icon: 6377, ranks: [...three(53680), 53695], titles: [53696, 53697, 53700, 53698, 53699, 53695], gear: [] },
  { id: TECHNICIAN, type: SPECIALTY, name: 54140, icon: 6737, ranks: [...three(54147), 54146], titles: [], gear: [] },
];
export const classOf = (id) => CLASSES.find((c) => c.id === Number(id));
export const NEEDED = [0, 800, 2238, 3964, 6104, 8843, 12240, 16588, 22327, 29673, 39369, 52557, 69964, 93382, 126782, 173183];
export const TOP = NEEDED.length;                          // ranks count from 1
export const rankAt = (xp) => NEEDED.findLastIndex((n) => xp >= n) + 1;
export const gradeOf = (rank) => Math.ceil(rank / 3);      // 1 to 6: three ranks each, the last has one
export const opensGrade = (rank) => rank % 3 === 1;        // the first rank of a grade
export const gearAt = (c, rank) => (rank > 1 && opensGrade(rank) ? c.gear[gradeOf(rank) - 2] ?? 0 : 0);
export const rankOfGear = (at) => (at + 1) * 3 + 1;

// The titles of the grades follow those won in tournaments (tournament.js); their numbers are kept with the characters, so the order must stay.
export const WON = 2;
const TITLED = CLASSES.filter((c) => c.titles.length);
// The Scoundrel stands behind the others in this list, so nobody's title has changed by it.
export const LAST_TITLE = WON + TITLED.length * 6;
export const titleNumber = (c, grade) => WON + TITLED.indexOf(c) * 6 + grade;
export const titleText = (n) => TITLED[Math.floor((n - WON - 1) / 6)]?.titles[(n - WON - 1) % 6] ?? 0;
export const RANK_TEXTS = [...new Set(CLASSES.flatMap((c) => [c.name, ...c.ranks, ...c.titles]))];
