/**
 * The Cushion Café menu (orders: PLAYER_ACTION `order`). An order is carried in
 * hand (Player.held) and put on the table during a café date.
 */
export const CAFE_MENU = [
  { id: 'chai', name: 'Masala chai', icon: '☕', blurb: 'Ginger, cardamom, a lot of love' },
  { id: 'coffee', name: 'Hot coffee', icon: '☕', blurb: 'Strong, with a heart in the foam' },
  { id: 'cocoa', name: 'Hot chocolate', icon: '🍫', blurb: 'With a marshmallow on top' },
  { id: 'maggi', name: 'Cheese Maggi', icon: '🍜', blurb: 'The taste of every mountain trip' },
  { id: 'siddu', name: 'Siddu with ghee', icon: '🥟', blurb: 'Steamed Himachali bread, walnut filling' },
  { id: 'pie', name: 'Apple pie', icon: '🥧', blurb: 'From the orchard next door' },
] as const;

export type CafeItemId = (typeof CAFE_MENU)[number]['id'];

export function isCafeItem(v: unknown): v is CafeItemId {
  return typeof v === 'string' && CAFE_MENU.some((m) => m.id === v);
}

export function cafeItem(id: CafeItemId): (typeof CAFE_MENU)[number] {
  return CAFE_MENU.find((m) => m.id === id)!;
}

/** Draws an order, small, with its base at (x, y): a cup, a plate of noodles... */
export function drawCafeItem(c: CanvasRenderingContext2D, id: string, x: number, y: number, tn: number): void {
  const F = (col: string, dx: number, dy: number, w: number, h: number) => {
    c.fillStyle = col;
    c.fillRect(Math.round(x + dx), Math.round(y + dy), w, h);
  };
  const steam = () => {
    const k = Math.floor(tn / 260) % 3;
    c.globalAlpha = 0.55;
    F('#ffffff', -1 + (k === 1 ? 1 : 0), -7 - k, 1, 2);
    F('#ffffff', 1 - (k === 2 ? 1 : 0), -9 - ((k + 1) % 3), 1, 2);
    c.globalAlpha = 1;
  };
  switch (id) {
    case 'chai':
      // a little glass of chai
      F('#e9dccb', -2, -4, 4, 4);
      F('#c48a5c', -2, -4, 4, 2);
      F('#ffffff', -2, -4, 1, 3);
      steam();
      break;
    case 'coffee':
    case 'cocoa':
      F('#fff7ee', -2, -4, 5, 4);
      F('#ddd0bf', -2, -1, 5, 1);
      F(id === 'coffee' ? '#7a4b2e' : '#5a3424', -1, -4, 3, 1);
      F('#fff7ee', 3, -3, 1, 2);
      if (id === 'cocoa') F('#ffffff', 0, -5, 2, 1);
      steam();
      break;
    case 'maggi':
      F('#ffffff', -4, -2, 8, 2);
      F('#f5c542', -3, -4, 6, 2);
      F('#e8b04a', -2, -4, 1, 1);
      F('#e8622e', 1, -4, 1, 1);
      steam();
      break;
    case 'siddu':
      F('#ffffff', -4, -1, 8, 1);
      F('#efe0c2', -3, -4, 3, 3);
      F('#efe0c2', 1, -4, 3, 3);
      F('#f5c542', -2, -4, 1, 1);
      steam();
      break;
    case 'pie':
      F('#ffffff', -4, -1, 8, 1);
      F('#d9a95a', -3, -4, 6, 3);
      F('#b8643c', -3, -4, 6, 1);
      break;
  }
}
