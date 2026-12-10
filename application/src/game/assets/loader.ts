import { mk } from '../utils';
import { SPRITE_SHEETS, type SheetDef } from './manifest';

/**
 * Sprite registry: one place to look up any sprite by key, whether it was drawn in
 * code (procedural sprites registered at boot) or loaded from a PNG sheet (manifest.ts).
 * A missing or broken image never crashes the game: a visible placeholder is used and
 * a warning is logged once.
 */
export interface SpriteRef {
  spr: HTMLCanvasElement;
  /** Anchor inside the sprite (the pixel placed on the object's position). */
  ox: number;
  oy: number;
}

const registry = new Map<string, SpriteRef>();
const warned = new Set<string>();

export function registerSprite(key: string, ref: SpriteRef): void {
  registry.set(key, ref);
}

export function hasSprite(key: string): boolean {
  return registry.has(key);
}

/** Looks up a sprite; unknown keys get a placeholder (and one console warning). */
export function sprite(key: string): SpriteRef {
  const ref = registry.get(key);
  if (ref) return ref;
  if (!warned.has(key)) {
    warned.add(key);
    console.warn(`[assets] unknown sprite "${key}", using a placeholder`);
  }
  return placeholder(12, 12);
}

/** Loads every sheet in the manifest and registers its frames. Never rejects. */
export async function loadSpriteSheets(
  sheets: Record<string, SheetDef> = SPRITE_SHEETS,
): Promise<void> {
  await Promise.all(
    Object.entries(sheets).map(async ([name, sheet]) => {
      const img = await loadImage(sheet.src).catch((err: unknown) => {
        console.warn(`[assets] could not load sheet "${name}" (${sheet.src})`, err);
        return null;
      });
      for (const [frameName, f] of Object.entries(sheet.frames)) {
        const spr = img
          ? mk(f.w, f.h, (c) => c.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h))
          : placeholder(f.w, f.h).spr;
        registerSprite(`${name}.${frameName}`, { spr, ox: f.ox, oy: f.oy });
      }
    }),
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image failed to load'));
    img.src = src;
  });
}

function placeholder(w: number, h: number): SpriteRef {
  const spr = mk(w, h, (c) => {
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        c.fillStyle = (x + y) % 4 ? '#ff5c8a' : '#4a2c4a';
        c.fillRect(x, y, 2, 2);
      }
    }
  });
  return { spr, ox: Math.floor(w / 2), oy: h - 1 };
}
