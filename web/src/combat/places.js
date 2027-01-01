// Who stands where on the four planets. [kinds, x, z, radius, how many]
// That these enemies were on these planets is known: Umbarans, droids, millicreeps, Trandoshan pirates and a rancor on Umbara (texts and recordings), the Death Watch, droids and droidekas on Carlac, droids on
// Felucia and Ryloth. Where exactly the server put them is lost: the spots are ours, chosen by the places built into each planet (the road, the three bunkers, the airfield, the pirates' camp, the wreck ...).
const U = ['Umbaran', 'Umbaran', 'UmbaranBlue'], B = ['BattleDroid', 'BattleDroid', 'BattleDroidCommander'], S = ['BattleDroid', 'BattleDroid', 'SuperBattleDroid'], D = ['DeathWatch'], E = ['DeathWatch', 'DeathWatchElite'], P = ['Pistoleer', 'Rifler'];
// All of them can be reached on foot from where one arrives: the airfield of Umbara is ringed by its fortress wall, and Ryloth's first zone ends at the fort.
export const PLACES = {
  Umbara: [[U, 215, 150, 22, 5], [U, 230, 240, 20, 5], [U, 330, 190, 22, 5], [B, 420, 120, 22, 5], [S, 520, 200, 24, 6], [U, 588, 90, 16, 6], [U, 340, 468, 24, 5], [S, 468, 336, 26, 6], [U, 692, 470, 24, 5], [U, 504, 716, 24, 6],
    [U, 195, 725, 14, 6], [U, 745, 770, 14, 5], [S, 810, 166, 28, 6], [['CommandoDroid'], 842, 298, 22, 4], [S, 820, 450, 28, 6], [['Millicreep'], 700, 260, 20, 5], [['Millicreep'], 190, 440, 18, 5], [['Millicreep'], 560, 800, 18, 5],
    [P, 250, 800, 14, 5], [P, 405, 830, 22, 6], [['Rancor'], 420, 860, 8, 1], [['UmbaranGeneral', 'UmbaranBlue'], 870, 790, 16, 5]],
  Carlac: [[D, 120, 210, 18, 4], [D, 216, 146, 18, 4], [D, 90, 430, 18, 5], [E, 154, 594, 20, 6], [B, 260, 660, 22, 5], [S, 330, 560, 22, 6], [S, 400, 430, 22, 6], [['Droideka'], 460, 540, 18, 3], [E, 95, 840, 16, 6], [E, 468, 900, 16, 6], [E, 846, 396, 18, 6],
    [['Droideka'], 632, 484, 20, 3], [E, 630, 770, 20, 5], [['CommandoDroid'], 720, 620, 20, 4], [D, 300, 820, 20, 4], [E, 818, 720, 20, 5], [D, 400, 250, 20, 4]],
  Felucia: [[S, 440, 440, 20, 5], [B, 600, 440, 22, 5], [B, 650, 230, 22, 5], [S, 260, 250, 24, 6], [['CommandoDroid'], 380, 190, 14, 4], [S, 280, 420, 20, 5], [['Droideka'], 700, 380, 20, 3], [S, 780, 560, 24, 6], [['SuperBattleDroid', 'Droideka'], 810, 780, 20, 5], [S, 740, 740, 22, 6],
    [B, 500, 640, 24, 5], [S, 260, 780, 24, 6], [['CommandoDroid'], 430, 830, 20, 4], [B, 620, 840, 22, 5], [['CommandoDroid'], 830, 210, 12, 4], [B, 140, 660, 16, 4]],
  Ryloth: [[B, 541, 604, 8, 3], [B, 517, 610, 8, 4], [S, 535, 580, 8, 4], [S, 511, 586, 8, 4], [S, 541, 556, 8, 4], [['CommandoDroid'], 487, 598, 8, 3], [S, 508, 562, 8, 4], [['Droideka'], 538, 532, 8, 1], [['SuperBattleDroid'], 505, 538, 8, 3]],
};
// Where one is left alone: round the place one arrives at, metres (ours).
export const SAFE = 45;
