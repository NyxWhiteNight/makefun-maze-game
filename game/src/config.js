// Lantern Labyrinth — tuning, palette and level table.
// Everything visual or numeric that more than one module needs lives here,
// so the renderer and the simulation never disagree about sizes or colours.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The maze occupies the left of the canvas; a fixed HUD panel sits on the
// right so the minimap and lantern gauge are always readable in screenshots.
export const PANEL_X = 972;
export const PANEL_W = VIEW_W - PANEL_X;
export const HEADER_H = 78;
export const MAZE_RECT = { x: 26, y: HEADER_H + 14, w: PANEL_X - 52, h: VIEW_H - HEADER_H - 40 };

export const PLAYER_RADIUS = 0.27; // in cell units
export const PLAYER_SPEED = 4.6; // cells per second
export const WARDEN_SPEED = 1.55;
export const EXPLORE_RADIUS = 2.1; // cells revealed on the minimap around the keeper

export const SCORE_CRYSTAL = 150;
export const SCORE_KEY = 50;
export const SCORE_DOOR = 100;
export const SCORE_FLASK = 40;
export const OIL_PER_CRYSTAL = 4;
export const OIL_PER_FLASK = 18;
export const OIL_TRAP_PENALTY = 6;
export const OIL_WARDEN_PENALTY = 12;
export const LOW_OIL_AT = 20;

export const LEVELS = [
  {
    name: 'Level 1 · The Ember Gate',
    objective: 'Find the brass key, open the door, reach the green gate.',
    cols: 15, rows: 11, oil: 95, doors: 1,
    crystals: 6, flasks: 2, traps: 3, wardens: 0, pads: false,
  },
  {
    name: "Level 2 · Warden's Watch",
    objective: 'Two locked doors — and a warden is patrolling.',
    cols: 19, rows: 13, oil: 125, doors: 2,
    crystals: 8, flasks: 2, traps: 5, wardens: 1, pads: false,
  },
  {
    name: 'Level 3 · The Deep Lantern',
    objective: 'Three doors, two wardens, rune pads. Keep the light alive.',
    cols: 23, rows: 15, oil: 160, doors: 3,
    crystals: 10, flasks: 3, traps: 7, wardens: 2, pads: true,
  },
];

export const PALETTE = {
  bg: '#0a1024',
  bgDeep: '#060a1a',
  floorA: '#16204a',
  floorB: '#131c40',
  floorSeen: '#1c2a5e',
  wall: '#33509e',
  wallTop: '#6f97e8',
  wallShadow: '#0c1430',
  panel: '#101a3c',
  panelEdge: '#2c417e',
  ink: '#f4f0e2',
  inkDim: '#a9b6dd',
  gold: '#ffc94d',
  goldDeep: '#e09a1f',
  exit: '#2fe08a',
  exitDeep: '#0f9d63',
  cloak: '#e84a6f',
  cloakDeep: '#b02a4c',
  skin: '#ffd9b0',
  warden: '#8b5cf6',
  wardenDeep: '#5b34b8',
  crystal: '#4de3ff',
  door: '#8a5a33',
  doorDeep: '#5f3c20',
  trap: '#ff5252',
  oil: '#ff9a3d',
  pad: '#c084fc',
  danger: '#ff5a5a',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
