import beachSheet from './sprites/beach.png';

/**
 * Image assets (sprite sheets) loaded at boot.
 *
 * To add art: drop a PNG in ./sprites, import it here and list its frames. Each frame
 * becomes a sprite key `<sheet>.<frame>` (e.g. `beach.palm`) that map layouts can use.
 * The anchor (ox, oy) is the pixel that sits on the object's position, usually the
 * middle of the base. Bundled by Vite, so file names are cache-busted automatically.
 */
export interface FrameDef {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Anchor, relative to the frame's top-left. */
  ox: number;
  oy: number;
}

export interface SheetDef {
  src: string;
  frames: Record<string, FrameDef>;
}

export const SPRITE_SHEETS = {
  beach: {
    src: beachSheet,
    frames: {
      palm: { x: 0, y: 0, w: 34, h: 54, ox: 15, oy: 51 },
      parasol: { x: 36, y: 0, w: 30, h: 36, ox: 15, oy: 34 },
      towel: { x: 68, y: 0, w: 24, h: 12, ox: 12, oy: 6 },
      shell: { x: 94, y: 0, w: 10, h: 8, ox: 5, oy: 6 },
      starfish: { x: 106, y: 0, w: 11, h: 11, ox: 5, oy: 8 },
      sandcastle: { x: 119, y: 0, w: 22, h: 20, ox: 11, oy: 18 },
      boat: { x: 143, y: 0, w: 44, h: 22, ox: 22, oy: 18 },
    },
  },
} as const satisfies Record<string, SheetDef>;
