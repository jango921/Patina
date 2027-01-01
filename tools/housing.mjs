// The lots a house can stand on. zone: the original's zone; icon: its picture (Images.txt); sky: its light, clouds and horizon, paired by name (several skies are named for housing).
// name: "Orto Plutonia Open Lot" is what the game shows in a recording (youtube ZRyoJp7qJtY); the others are made the same way from the names of the pictures.
// The ship to leave with stands in most zones, and one arrives beside it. area: where furniture may go, x and z from, x and z to. The game server knew it. That of Mustafar,
// 128 x 64 m on the zone's tiles, and the place of arrival there are those of the open server project Oxide (github.com/soir20/oxide). Seen from above, the fences and cliffs of Ryloth, Felucia,
// Geonosis, Umbara, Maridun and Iceberg III enclose just such a rectangle, Kamino's platform has that size, Carlac's fence is twice as deep and those of Orto Plutonia and of the
// starter lot are read off in the same way. The others have no edge: Ryloth Deluxe, the holiday lot, the asteroid, Dantooine, Tatooine and the mining crater are ours, on their open ground.
export const LOTS = {
  Mustafar: { zone: 'Housing_EmptyLot_Mustafar', name: 'Mustafar Open Lot', icon: 5143, sky: 'Sky_EmptyLot_Mustafar', area: [384, 448, 512, 512], arrive: [515, 0.04, 481.5] },
  FeluciaStarter: { zone: 'Housing_StarterLot_Felucia', name: 'Felucia Starter Lot', icon: 5931, sky: 'Sky_Felucia', area: [186, 195, 326, 254] },
  Felucia: { zone: 'Housing_EmptyLot_Felucia', name: 'Felucia Open Lot', icon: 5605, sky: 'Sky_Felucia', area: [192, 192, 320, 256] },
  Ryloth: { zone: 'Housing_EmptyLot_Ryloth', name: 'Ryloth Open Lot', icon: 5144, sky: 'Sky_EmptyLot_Ryloth', area: [384, 448, 512, 512] },
  RylothDeluxe: { zone: 'Housing_EmptyLot_Ryloth_Delux', name: 'Ryloth Deluxe Lot', icon: 6969, sky: 'Sky_Ryloth_Housing', area: [576, 256, 704, 384] },
  Iceberg: { zone: 'Housing_EmptyLot_Iceberg', name: 'Iceberg III Open Lot', icon: 5140, sky: 'Sky_Iceberg_Planet', area: [512, 448, 640, 512] },
  OrtoPlutonia: { zone: 'Housing_EmptyLot_OrtoPlutonia', name: 'Orto Plutonia Open Lot', icon: 5889, sky: 'Sky_OrtoPlutonia', area: [384, 512, 640, 576] },
  OrtoPlutoniaHoliday: { zone: 'Housing_EmptyLot_LifeDay', name: 'Orto Plutonia Holiday Lot', icon: 7058, sky: 'Sky_OrtoPlutonia', area: [544, 512, 704, 608] },
  Kamino: { zone: 'Housing_EmptyLot_Kamino', name: 'Kamino Open Lot', icon: 5141, sky: 'Sky_Kamino_Storm_Housing', area: [580, 359, 708, 423], arrive: [577, 9.55, 395.8] },
  Geonosis: { zone: 'Housing_EmptyLot_Geonosis', name: 'Geonosis Open Lot', icon: 5765, sky: 'Sky_Geonosis_Housing', area: [192, 192, 320, 256] },
  Maridun: { zone: 'Housing_EmptyLot_Maridun', name: 'Maridun Open Lot', icon: 5142, sky: 'Sky_Maridun_Housing', area: [448, 384, 576, 448] },
  Carlac: { zone: 'Housing_EmptyLot_Carlac', name: 'Carlac Open Lot', icon: 6105, sky: 'Sky_Carlac', area: [128, 128, 256, 256] },
  Umbara: { zone: 'Housing_EmptyLot_Umbara', name: 'Umbaran Lot', icon: 5363, sky: 'Sky_Umbara', area: [320, 320, 448, 384] },
  Asteroid: { zone: 'Housing_EmptyLot_Asteriod', name: 'Asteroid Lot', icon: 5285, sky: 'Sky_BC_Asteroid', area: [458, 486, 574, 586] },
  Dantooine: { zone: 'Housing_EmptyLot_Dantooine', name: 'Dantooine Open Lot', icon: 7034, sky: 'Sky_Dantooine_Housing', area: [448, 384, 576, 512] },
  Tatooine: { zone: 'Housing_Environment_Tatooine', name: 'Tatooine Open Lot', icon: 6423, sky: 'Sky_Tatooine_Housing', area: [318, 330, 388, 410], arrive: [352, 0, 392] },
  HiddenMiningCrater: { zone: 'Housing_EmptyLot_Excis5-1', name: 'Hidden Mining Crater Lot', icon: 7066, sky: 'sky_Excis', area: [226, 210, 306, 296], arrive: [266, 13, 286] },
};
// The edit window's categories, with their original pictures (image sets). Their order follows a recording (youtube IygDhOt1QvE) as far as it can be made out there; which
// piece belongs to which came from the server, so that is read from the pieces' names, and so are the categories' names from the pictures'.
export const CATEGORIES = [
  ['Building Materials', 2174, /BuildingSet|_Walls?_|StairSet|Platforms|Floor|Ceiling|Pillar|Bulkhead|Beam|Bars|Ramp|Panels|WindowPanel|Divider|_Door\d|Gate|Elevator|Fence|Bridge/i],
  ['Computer Terminals', 2175, /Terminal|Console|Computer|Workstation|SecuritySystem|Monitor|Screen|Holoprojector|HoloTable|Control/i],
  ['Decorations', 2176, null],
  ['Games', 2177, /ArcadeMachine|Game(board|_Terminals)|Dejarik|Sabacc|Pinball/i],
  ['Lights', 2178, /Lamp|Light(?!saber)|Lantern|Torch|Chandelier|Candle|Sconce/i],
  ['Chairs', 786, /Chair|Stool|Seat|Throne|Bench/i],
  ['Tables', 787, /Table|Desk|Counter|_Bar\d/i],
  ['Sofas', 788, /Sofa|Couch|LoveSeat|Pillow/i],
  ['Beds', 789, /Bed\d|_Bed|Bunk|Hammock|Bacta/i],
  ['Seasonal', 2179, /Halloween|LifeDay|Valentine|Holiday/i],
  ['Turrets', 2180, /Turret|Cannon|Mortar/i],
  ['Trophies', 2362, /Troph|MinigameLogo|Medal/i],
  ['Guests', 2381, /Guest|MiniFigures|Critter/i],
];
