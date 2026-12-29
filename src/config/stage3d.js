/**
 * The place the squishy sits: a wooden tray on a gingham tablecloth, in a kitchen corner with a garden
 * window up on the left (render3d/room.js). The same for every squishy.
 *
 * Lengths are in "stage units": one unit is Renderer.radius pixels at the tray's center, so the
 * table stays the same size while the squishies on it differ. y = 0 is the floor of the tray.
 */
export const CAMERA = {
  pitch: 27 * (Math.PI / 180),   // looking down
  distance: 6.4,                 // closer than the old 9, so nearer things look nearer
  aim: 0.62,                     // height above the tray that sits at the middle of the free space
  orbit: [0.13, 0.05],           // how far the view drifts with the mouse: around, up and down (radians)
};

export const TRAY = { x: 1.46, z: 1.16, corner: 0.34, lip: 0.075, wall: 0.055, thick: 0.07 };

/** Where the wall starts, behind the tray. */
export const WALL_Z = -2.7;

/** Direction toward the window. Shadows fall the other way: to the right and a little forward. */
export const WINDOW = [-0.66, 1, -0.16];

export const COLORS = {
  cloth: '#fff8ec', check: '#eeb3b4', tray: '#d9a874', shade: '#a8745a',
};

/** What the whole table is multiplied by once the lamps are on. */
export const EVENING_LIGHT = '#fbe6cd';

/** How many stage units wide a recorded clip is: the widest squishy with a little air. */
export const CLIP_REACH = 2.95;
