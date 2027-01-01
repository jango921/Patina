// zone, room origin, and the x/z area it covers (extents follow <zone>Areas.xml).
// Archives and Workshop have no sky file of their own: they borrow the Lounge's ambient light, without its sun.
export const ROOMS = {
  Hallway:  { sky: 'Sky_Rotunda', zone: 'JediTemple', origin: [1281, 10, 257],   area: [1230, 200, 1332, 300] },
  Archives: { sky: 'sky_lounge', zone: 'JediTemple', origin: [1724, 10, 1694],  area: [1660, 1628, 1780, 1758] },
  Workshop: { sky: 'sky_lounge', zone: 'JediTemple', origin: [-348, 10, 1784],  area: [-366, 1762, -316, 1802] },
  Lounge:   { sky: 'sky_lounge', zone: 'JediTemple', origin: [-115, 10, 1266],  area: [-147, 1240, -87, 1300] },
  Hangar:   { sky: 'Sky_Hanger', zone: 'JediTemple', origin: [193, 10, -191],   area: [40, -216, 137, -146] },
  WarRoom:  { sky: 'Sky_Warroom', zone: 'JediTemple', origin: [641, 10, 1],      area: [688, -18, 733, 22] },
  TrainingRoom: { sky: 'Sky_TrainingRoom', zone: 'JediTemple', origin: [136, 10, 380], area: [74, 320, 194, 440] },
  LightsaberConstruction: { sky: 'sky_LightSaber_Chamber', zone: 'Members', origin: [1480, 70, 906], area: [1440, 866, 1520, 946] },
  Club:     { sky: 'Sky_Officers_Club', zone: 'Members', origin: [783, 10, 680],       area: [742, 628, 842, 728] },
};
