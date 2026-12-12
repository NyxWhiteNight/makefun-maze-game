// Lantern Labyrinth: palette, level table and tuning in one place.
export const VIEW = { width: 1280, height: 720 };

export const PALETTE = {
  void: '#0b1020',
  floor: '#1c2745',
  floorAlt: '#212e52',
  wall: '#3d5a80',
  wallTop: '#5b84b8',
  wallEdge: '#101a30',
  lantern: '#ffd166',
  player: '#ffe9a8',
  playerCloak: '#ef476f',
  exit: '#06d6a0',
  crystal: '#4cc9f0',
  key: '#ffd60a',
  door: '#b08968',
  trap: '#e63946',
  oil: '#f4a261',
  warden: '#9d4edd',
  ink: '#eef2ff',
  dim: '#93a4c8',
  panel: 'rgba(10, 16, 34, 0.88)',
};

export const LEVELS = [
  { name: 'The Sunken Gate', cols: 15, rows: 11, keys: 1, crystals: 4, traps: 4, oilFlasks: 2, wardens: 0, pads: 0, oilSeconds: 95, braid: 0.10 },
  { name: 'Hall of Echoes', cols: 19, rows: 13, keys: 2, crystals: 6, traps: 7, oilFlasks: 3, wardens: 1, pads: 0, oilSeconds: 125, braid: 0.08 },
  { name: 'The Warden Deep', cols: 23, rows: 15, keys: 3, crystals: 8, traps: 10, oilFlasks: 4, wardens: 2, pads: 1, oilSeconds: 160, braid: 0.06 },
];

export const TUNING = {
  playerSpeed: 4.6,        // cells per second
  playerRadius: 0.30,
  wardenSpeed: 2.1,
  trapOilCost: 6,
  wardenOilCost: 12,
  crystalOilGain: 4,
  flaskOilGain: 18,
  crystalScore: 150,
  levelClearScore: 1000,
  oilBonusPerSecond: 5,
};
