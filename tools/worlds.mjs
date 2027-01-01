// The four planets one could walk about on and fight on, reached from the Galaxy Map (web/src/worlds.js).
// zone: the game's own files. poi: the number the Galaxy Map sends for it (GalaxyMapWindow.swf). map: its picture in the Area Map with its scale (MapTable in ScriptsBase.lua).
// arrive: [x, y, z, looks x, looks z], table: the star map there; opens: where a starfighter stands that opens the Galaxy Map, too; more: [model, place, size] of another one. All after the open server project Oxide.
export const WORLDS = {
  Umbara: { zone: 'Combat_Umbara_South_01', poi: 19, sky: 'Sky_Umbara', map: ['Umbara', 0.483, 0.487], arrive: [69, 1.93, 38, 0.5, 0.85], table: [74.23, 1.93, 36.31], opens: [[87, 3, 101]], more: [['Ship_LAATGunship', [156.5, 1, 91], 0.55]] },
  Carlac: { zone: 'Combat_Carlac_01', poi: 34, sky: 'Sky_Carlac', map: ['Carlac', 0.483, 0.483], arrive: [37, 0.95, 29, 0.5, 0.85], table: [42.08, 0.95, 25.37], opens: [[70.5, 2, 89]] },
  Felucia: { zone: 'Combat_Felucia_01', poi: 36, sky: 'Sky_Felucia_Combat', map: ['Felucia', 0.483, 0.487], arrive: [488, 0.95, 278, 0, 1], table: [495, 0.95, 278.29], opens: [] },
  Ryloth: { zone: 'Combat_Ryloth_StartingZone_01', poi: 15, sky: 'Sky_Ryloth', map: ['Ryloth', 0.645, 0.65], arrive: [598, 9, 669, -0.7, -0.7], table: [593.9, 10, 672.5], opens: [[555.7, 11, 649.8]] },
};
// Pictures of the planets on the Galaxy Map, as GalaxyMapWindow.swf numbers them: Ryloth, Dathomir, Iceberg Three, Carlac, Felucia, Umbara.
export const PLANETS = [4277, 4276, 4654, 6085, 6877, 5440];
