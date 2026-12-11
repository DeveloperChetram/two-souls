import { AMB, drawSwans } from './ambient';
import { cam, VIEW } from './camera';
import type { FloatingEmoji } from './effects';
import { drawFxWorld } from './effects';
import { drawGround, prefetchGround } from './ground';
import { drawChar, PAL, Player } from './player';
import { ell, lerp, hash2, pxHeart, roundRect, wrapLines } from './utils';
import {
  DEFAULT_MAP_ID,
  MAP_BY_ID,
  mapIdAt,
  type QuiltTheme,
  sameSpace,
  type SnowmanSiteId,
  type SnowmanState,
  type WorldFxId,
} from '@shared/content';
import type { CoupleRender } from './features/couple';
import { bedOf } from './features/couple-spots';
import { drawSnowman } from './features/snow-play';
import {
  drawBedQuilt,
  drawCarry,
  drawFunScene,
  drawHeld,
  drawSharedBlanket,
  drawTableCups,
  QUILT_SORT_DY,
} from './systems/couple-scene';
import { IS_ADULT_ACTIVATED } from './config';
import { drawEventFx } from './systems/event-fx';
import { drawSnowTrail } from './systems/snow-trail';
import { minimapBase, minimapPosition, minimapViewFor, spaceRects } from './maps/runtime';
import {
  FLOWER_KINDS,
  type Interactable,
  lightsNear,
  objectsNear,
  roomOf,
  type SpritesBank,
  T,
  TS,
  World,
  tAt,
  WH,
} from './world';

export interface RenderContextState {
  phase: string;
  me: Player | null;
  partner: Player | null;
  holding: boolean;
  carved: { a: string; b: string } | null;
  near: Interactable | null;
  fadeFlash: number;
  skyNow: { r: number; g: number; b: number; night: number };
  isTouch: boolean;
  emo: FloatingEmoji[];
  spr: SpritesBank;
  /** Effects of the world events running on the player's map. */
  eventFx: readonly WorldFxId[];
  /** Destination chosen on the map explorer ("Show the way"). */
  nav: { x: number; y: number; name: string } | null;
  /** The running couple action's overlay / carry, if any. */
  couple: CoupleRender | null;
  quilt: QuiltTheme;
  snowman(id: SnowmanSiteId): SnowmanState;
  /**
   * The scene without the two players, their tags or prompts: the background of the
   * selfie photo (features/selfie.ts).
   */
  portrait?: boolean;
}

const toScreen = (x: number, y: number, rx: number, ry: number): [number, number] => [
  x * VIEW.s - rx,
  y * VIEW.s - ry,
];

function drawHands(ctx: CanvasRenderingContext2D, tn: number, a: Player, b: Player): void {
  if (!sameSpace(a.mapId, b.mapId)) return;
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  if (d > 110) return;
  const L = a.x <= b.x ? a : b;
  const Rr = L === a ? b : a;
  // From hand to hand (the detailed characters' hands, see char-hd.ts).
  const hx1 = L.x + (L.dir === 'up' || L.dir === 'down' ? 5.75 : 1.5);
  const hy1 = L.y - 7.5 - L.z + (L.pose === 'sit' ? 2 : 0);
  const hx2 = Rr.x - (Rr.dir === 'up' || Rr.dir === 'down' ? 5.75 : 1.5);
  const hy2 = Rr.y - 7.5 - Rr.z + (Rr.pose === 'sit' ? 2 : 0);
  // A fine thread in half pixels, sagging a little, swaying gently.
  const len = Math.hypot(hx2 - hx1, hy2 - hy1);
  const n = Math.max(2, Math.ceil(len * 2));
  const sway = Math.sin(tn / 600) * 0.6;
  ctx.fillStyle = '#ff7aa2';
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const sag = Math.sin(Math.PI * k) * (Math.min(6, len * 0.08) + sway);
    ctx.fillRect(Math.round(lerp(hx1, hx2, k) * 2) / 2, Math.round((lerp(hy1, hy2, k) + sag) * 2) / 2, 0.5, 0.5);
  }
  pxHeart(
    ctx,
    Math.round((hx1 + hx2) / 2),
    Math.round((hy1 + hy2) / 2 - 7 + Math.sin(tn / 250) * 1.5),
    '#ff5c8a',
  );
}

/**
 * The guide to a destination chosen on the map explorer: a bobbing pin over it when
 * it is on screen, otherwise an arrow at the screen edge pointing the way.
 */
function drawGuide(
  ctx: CanvasRenderingContext2D,
  tn: number,
  rx: number,
  ry: number,
  me: Player,
  nav: { x: number; y: number; name: string },
): void {
  if (!sameSpace(mapIdAt(nav.x, nav.y), me.mapId)) return;
  const d = VIEW.dpr;
  const [tx, ty] = toScreen(nav.x, nav.y, rx, ry);
  const m = 34 * d;
  const W = VIEW.w;
  const H = VIEW.h;
  const meters = Math.round(Math.hypot(nav.x - me.x, nav.y - me.y) / TS);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(11 * d)}px ui-rounded, "Segoe UI", system-ui, sans-serif`;
  if (tx > m && tx < W - m && ty > m && ty < H - m) {
    const bob = Math.sin(tn / 220) * 3 * d;
    const py = ty - 30 * d + bob;
    ctx.fillStyle = '#ff7aa2';
    ctx.beginPath();
    ctx.arc(tx, py, 7 * d, Math.PI, 0);
    ctx.lineTo(tx, py + 12 * d);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(tx, py, 3 * d, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const [mx, my] = toScreen(me.x, me.y - 14, rx, ry);
    const a = Math.atan2(ty - my, tx - mx);
    // where the ray from the player leaves the screen (inset)
    const cx = W / 2;
    const cy = H / 2;
    const k = Math.min(Math.abs((W / 2 - m) / Math.cos(a) || Infinity), Math.abs((H / 2 - m) / Math.sin(a) || Infinity));
    const ax = cx + Math.cos(a) * k;
    const ay = cy + Math.sin(a) * k;
    const pulse = 1 + Math.sin(tn / 260) * 0.08;
    ctx.translate(ax, ay);
    ctx.fillStyle = 'rgba(74,44,74,.85)';
    ctx.beginPath();
    ctx.arc(0, 0, 17 * d * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(a);
    ctx.fillStyle = '#ff7aa2';
    ctx.beginPath();
    ctx.moveTo(11 * d, 0);
    ctx.lineTo(-6 * d, -8 * d);
    ctx.lineTo(-2 * d, 0);
    ctx.lineTo(-6 * d, 8 * d);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(-a);
    const label = `${nav.name} · ${meters} m`;
    const ly = ay > H / 2 ? -30 * d : 30 * d;
    const lw = ctx.measureText(label).width + 16 * d;
    ctx.fillStyle = 'rgba(255,250,243,.95)';
    ctx.fillRect(Math.max(-ax + 6 * d, Math.min(W - ax - lw - 6 * d, -lw / 2)), ly - 10 * d, lw, 20 * d);
    ctx.fillStyle = '#4a2c4a';
    ctx.fillText(label, Math.max(-ax + 6 * d + lw / 2, Math.min(W - ax - lw / 2 - 6 * d, 0)), ly);
  }
  ctx.restore();
}

function drawOverlays(
  ctx: CanvasRenderingContext2D,
  tn: number,
  rx: number,
  ry: number,
  state: RenderContextState,
): void {
  const me = state.me;
  if (!me) return;
  const d = VIEW.dpr;
  const s = VIEW.s;
  const c = ctx;
  const players: Player[] = [me];
  if (
    state.partner &&
    state.partner.online &&
    state.partner.hasPos &&
    sameSpace(state.partner.mapId, me.mapId)
  ) {
    players.push(state.partner);
  }

  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `800 ${Math.round(11 * d)}px ui-rounded, "Segoe UI", system-ui, sans-serif`;

  const tags = players.map((p) => {
    const [px, py] = toScreen(p.x, p.y - p.z, rx, ry);
    // In bed only the head shows on the pillow: keep the tag just above it.
    return { p, px, top: py - (bedOf(p) ? 10 : 25) * s, w: c.measureText(p.name).width + 18 * d };
  });
  if (tags.length === 2 && Math.abs(tags[0].top - tags[1].top) < 20 * d) {
    const [L, R] = tags[0].px <= tags[1].px ? tags : [tags[1], tags[0]];
    const need = (L.w + R.w) / 2 + 4 * d - (R.px - L.px);
    if (need > 0) {
      L.px -= need / 2;
      R.px += need / 2;
    }
  }

  for (const { p, px, top, w } of tags) {
    c.font = `800 ${Math.round(11 * d)}px ui-rounded, "Segoe UI", system-ui, sans-serif`;
    const label = p.name;
    const h = 17 * d;
    c.fillStyle = 'rgba(43,31,46,.62)';
    roundRect(c, px - w / 2, top - h - 4 * d, w, h, h / 2);
    c.fill();
    c.fillStyle = p.role === 'male' ? '#9cc7ee' : '#ffb3cf';
    c.beginPath();
    c.arc(px - w / 2 + 8 * d, top - h / 2 - 4 * d, 3 * d, 0, 6.29);
    c.fill();
    c.fillStyle = '#fff';
    c.fillText(label, px + 3 * d, top - h / 2 - 4 * d + 0.5);

    if (p.bubble && tn < p.bubble.until) {
      c.font = `600 ${Math.round(12 * d)}px ui-rounded, "Segoe UI", system-ui, sans-serif`;
      if (!p.bubble.lines) p.bubble.lines = wrapLines(c, p.bubble.text, 170 * d, 3);
      const lh = 15 * d;
      const bw = Math.max(...p.bubble.lines.map((l) => c.measureText(l).width)) + 20 * d;
      const bh = p.bubble.lines.length * lh + 12 * d;
      const by = top - h - 10 * d - bh;
      const fadeA = Math.min(1, Math.max(0, (p.bubble.until - tn) / 400));
      c.globalAlpha = fadeA;
      c.fillStyle = '#fff7ee';
      c.strokeStyle = '#4a2c4a';
      c.lineWidth = 2 * d;
      roundRect(c, px - bw / 2, by, bw, bh, 8 * d);
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(px - 5 * d, by + bh - 1);
      c.lineTo(px, by + bh + 6 * d);
      c.lineTo(px + 5 * d, by + bh - 1);
      c.fill();
      c.stroke();
      c.fillRect(px - 4 * d, by + bh - 3 * d, 8 * d, 3 * d);
      c.fillStyle = '#4a2c4a';
      p.bubble.lines.forEach((l, i) => c.fillText(l, px, by + 6 * d + lh * (i + 0.5)));
      c.globalAlpha = 1;
    }
  }

  for (const e of state.emo) {
    if (!e.p.hasPos || !sameSpace(e.p.mapId, me.mapId) || (!e.p.local && !e.p.online)) continue;
    const k = (tn - e.t0) / 2200;
    const [px, py] = toScreen(e.p.x, e.p.y - e.p.z, rx, ry);
    const a = k < 0.08 ? k / 0.08 : 1 - Math.max(0, (k - 0.6) / 0.4);
    const sc = k < 0.1 ? 0.6 + k * 4 : 1;
    c.globalAlpha = Math.min(1, Math.max(0, a));
    c.font = `${Math.round(22 * d * sc)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    c.fillText(
      e.e,
      px + e.dx * d + Math.sin(k * 12) * 3 * d,
      py - 34 * s - k * 30 * s,
    );
    c.globalAlpha = 1;
  }

  if (state.carved && me.mapId === 'valley' && World.loveTree) {
    const t = World.loveTree;
    if (Math.hypot(me.x - t.x, me.y - t.y) < 70) {
      const [px, py] = toScreen(t.x, t.y - 24, rx, ry);
      c.font = `800 ${Math.round(12 * d)}px ui-rounded, "Segoe UI", system-ui, sans-serif`;
      c.fillStyle = 'rgba(122,79,69,.85)';
      const txt = `${state.carved.a} ♥ ${state.carved.b}`;
      const w = c.measureText(txt).width + 14 * d;
      roundRect(c, px - w / 2, py - 10 * d, w, 20 * d, 6 * d);
      c.fill();
      c.fillStyle = '#fde3ec';
      c.fillText(txt, px, py);
    }
  }

  if (state.near && state.phase === 'play') {
    // Big things (a bed) show the prompt beside the player, wherever they stand round it.
    const self = Boolean(state.near.zone) || (Math.abs(state.near.x - me.x) < 16 && Math.abs(state.near.y - me.y) < 24);
    const [px, py] = self
      ? toScreen(me.x + 16, me.y - me.z - 12, rx, ry)
      : toScreen(state.near.x, state.near.y - (state.near.h || 26), rx, ry);
    const bob = Math.sin(tn / 220) * 2 * d;
    const sz = 18 * d;
    c.fillStyle = '#fff7ee';
    c.strokeStyle = '#4a2c4a';
    c.lineWidth = 2 * d;
    roundRect(c, px - sz / 2, py - sz + bob, sz, sz, 4 * d);
    c.fill();
    c.stroke();
    c.fillStyle = '#4a2c4a';
    c.font = `800 ${Math.round(11 * d)}px ui-rounded, "Segoe UI", system-ui, sans-serif`;
    c.fillText(state.isTouch ? '•' : 'E', px, py - sz / 2 + bob + 0.5);
  }

  const P = state.partner;
  if (P && P.online && P.hasPos && sameSpace(P.mapId, me.mapId)) {
    const [px, py] = toScreen(P.x, P.y - 12, rx, ry);
    const m = 34 * d;
    if (px < 0 || py < 0 || px > VIEW.w || py > VIEW.h) {
      const cx2 = VIEW.w / 2;
      const cy2 = VIEW.h / 2;
      const ang = Math.atan2(py - cy2, px - cx2);
      const kx = (VIEW.w / 2 - m) / Math.abs(Math.cos(ang) || 1e-6);
      const ky = (VIEW.h / 2 - m) / Math.abs(Math.sin(ang) || 1e-6);
      const kk = Math.min(kx, ky);
      const ix = cx2 + Math.cos(ang) * kk;
      const iy = cy2 + Math.sin(ang) * kk;
      c.save();
      c.translate(ix, iy);
      c.rotate(ang);
      c.fillStyle = '#fff7ee';
      c.strokeStyle = '#4a2c4a';
      c.lineWidth = 2 * d;
      c.beginPath();
      c.arc(0, 0, 13 * d, 0, 6.29);
      c.fill();
      c.stroke();
      c.fillStyle = '#4a2c4a';
      c.beginPath();
      c.moveTo(18 * d, 0);
      c.lineTo(12 * d, -5 * d);
      c.lineTo(12 * d, 5 * d);
      c.fill();
      c.restore();
      c.fillStyle = PAL[P.role].top;
      c.font = `${Math.round(13 * d)}px sans-serif`;
      c.fillText('♥', ix, iy + 1);
    }
  }

  if (state.fadeFlash > tn) {
    c.fillStyle = `rgba(255,255,255,${(state.fadeFlash - tn) / 400})`;
    c.fillRect(0, 0, VIEW.w, VIEW.h);
  }
}

export function renderWorld(
  ctx: CanvasRenderingContext2D,
  tn: number,
  state: RenderContextState,
): void {
  const s = VIEW.s;
  const vw = VIEW.w / s;
  const vh = VIEW.h / s;
  const rx = Math.round(cam.x * s);
  const ry = Math.round(cam.y * s);
  const cx = rx / s;
  const cy = ry / s;
  const showPlayers = Boolean(state.me && (state.phase === 'play' || state.phase === 'success'));
  const mapId = showPlayers && state.me ? state.me.mapId : DEFAULT_MAP_ID;
  const map = MAP_BY_ID[mapId];
  const outdoors = map.kind === 'outdoor';
  // Summer life (butterflies, petals, fireflies) stays out of winter maps.
  const summer = outdoors && map.weather !== 'snow';
  const room = roomOf(mapId);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#2b1f2e';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.setTransform(s, 0, 0, s, -rx, -ry);
  ctx.imageSmoothingEnabled = false;
  ctx.save();

  // Only the current space is visible: the room, or the maps joined by land to this one
  // (the valley and Himachal are one open world; the houses and other places are not).
  ctx.beginPath();
  if (room) ctx.rect(room.rx * TS, room.ry * TS, room.w * TS, room.h * TS);
  else for (const r of spaceRects(mapId)) ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();

  // The ground, painted in chunks as they come into view (ground.ts); the next ones while idle.
  drawGround(ctx, cx, cy, vw, vh);
  prefetchGround(cx, cy, vw, vh);

  const tx0 = Math.floor(cx / TS);
  const ty0 = Math.floor(cy / TS);
  const tx1 = Math.ceil((cx + vw) / TS);
  const ty1 = Math.min(WH, Math.ceil((cy + vh) / TS));
  const tsec = tn / 1000;
  ctx.fillStyle = 'rgba(235,250,255,.75)';
  for (let ty = ty0; ty < ty1; ty++) {
    for (let tx = tx0; tx < tx1; tx++) {
      const t = tAt(tx, ty);
      if (t !== T.WATER && t !== T.RIVER) continue;
      const h = hash2(tx, ty);
      if (h > (t === T.RIVER ? 0.5 : 0.32)) continue;
      const ph = Math.sin(tsec * 1.6 + h * 40);
      if (ph < 0) continue;
      // Rivers flow: their glints drift much faster than the lake's.
      const drift = t === T.RIVER ? 14 : 3;
      ctx.fillRect(
        tx * TS + Math.floor((h * 97 + tsec * drift) % 12),
        ty * TS + (Math.floor(h * 300) % 14),
        1 + Math.round(ph * 3),
        1,
      );
    }
  }
  if (mapId === 'valley') drawSwans(ctx, tn);
  if (map.weather === 'snow') drawSnowTrail(ctx, tn);

  for (const f of World.flowers) {
    if (f.picked || f.x < cx - 10 || f.x > cx + vw + 10 || f.y < cy - 10 || f.y > cy + vh + 14) continue;
    const F = FLOWER_KINDS[f.kind];
    const sw2 = Math.round(Math.sin(tsec * 2 + f.id) * 0.8);
    const x = f.x + sw2;
    const y = f.y;
    ell(ctx, f.x, f.y, 3, 1, 'rgba(40,60,40,.2)');
    ctx.fillStyle = '#4f9a5a';
    ctx.fillRect(f.x, y - 6, 1, 6);
    ctx.fillRect(f.x + 1, y - 3, 2, 1);
    ctx.fillRect(f.x - 2, y - 2, 2, 1);
    if (f.kind === 'lavender') {
      ctx.fillStyle = F.color;
      for (let i = 0; i < 4; i++) ctx.fillRect(x - (i % 2), y - 7 - i * 2, 2, 2);
      ctx.fillStyle = F.shade;
      ctx.fillRect(x, y - 13, 1, 2);
    } else {
      ctx.fillStyle = F.color;
      ctx.fillRect(x - 2, y - 9, 5, 3);
      ctx.fillRect(x - 1, y - 10, 3, 5);
      ctx.fillStyle = F.shade;
      ctx.fillRect(x, y - 8, 1, 1);
      if (f.kind === 'tulip') {
        ctx.fillStyle = F.color;
        ctx.fillRect(x - 2, y - 11, 1, 2);
        ctx.fillRect(x + 2, y - 11, 1, 2);
      }
    }
    if ((tsec + f.id * 0.37) % 3 < 0.25) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(x + 3, y - 12, 1, 1);
    }
  }

  if (showPlayers && state.me) {
    for (const h of World.hearts) {
      if (h.found || !sameSpace(mapIdAt(h.x, h.y), mapId)) continue;
      const d = Math.hypot(h.x - state.me.x, h.y - state.me.y);
      const a = Math.min(1, Math.max(0.1, 1 - (d - 30) / 80));
      ctx.globalAlpha = a * (0.75 + Math.sin(tsec * 4 + h.id) * 0.25);
      pxHeart(ctx, Math.round(h.x), Math.round(h.y - 6 + Math.sin(tsec * 3 + h.id) * 1.5), '#ff5c8a', 1, true);
      if (Math.floor(tsec * 2 + h.id) % 4 === 0) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(Math.round(h.x) + 4, Math.round(h.y) - 12, 1, 1);
      }
      ctx.globalAlpha = 1;
    }
  }

  /** Drawn in depth order with players and objects: quilts, blankets, snowmen... */
  interface SceneDraw {
    y: number;
    draw: () => void;
  }
  type SceneEntry = Player | (typeof World.objects)[number] | SceneDraw;
  const list: SceneEntry[] = [];
  for (const o of objectsNear(cx, cy, vw, vh)) {
    if (o.bx < cx + vw && o.bx + o.bw > cx && o.by < cy + vh && o.by + o.bh > cy) list.push(o);
  }
  const inView = (x: number, y: number, m = 40) => x > cx - m && x < cx + vw + m && y > cy - m && y < cy + vh + m;
  const players: Player[] = [];
  if (showPlayers && state.me && !state.portrait) {
    players.push(state.me);
    if (state.partner && state.partner.online && state.partner.hasPos && sameSpace(state.partner.mapId, mapId)) {
      players.push(state.partner);
    }
  }
  const byRole = (role: string) => players.find((p) => p.role === role) ?? null;
  const carry = state.couple?.carry ?? null;
  const carrier = carry ? byRole(carry.carrier) : null;
  const rider = carry ? byRole(carry.rider) : null;
  // 'Fun' positions 2-4: the two are drawn together with their bed's quilt (below).
  const funPos = state.couple?.funPos ?? 0;
  const funBed = funPos > 1 && players.length === 2 && players.every((p) => p.pose === 'bedfun') ? bedOf(players[0]) : null;
  for (const p of players) {
    if (p === rider && carrier) continue;
    if (funBed && bedOf(p) === funBed) continue;
    if (p === carrier && rider && carry) {
      list.push({ y: p.y, draw: () => drawCarry(ctx, p, rider, carry.kind, tn) });
      continue;
    }
    list.push(p);
  }
  // Every bed's quilt, over whoever is lying in it.
  for (const sp of World.spots) {
    if (sp.kind !== 'bed' || !inView(sp.x, sp.y)) continue;
    const under = players.filter((p) => bedOf(p) === sp);
    if (funBed === sp && under.length === 2) {
      const pos = funPos as 2 | 3 | 4;
      list.push({ y: sp.y + QUILT_SORT_DY, draw: () => drawFunScene(ctx, sp, state.quilt, under, pos, tn, IS_ADULT_ACTIVATED) });
      continue;
    }
    list.push({ y: sp.y + QUILT_SORT_DY, draw: () => drawBedQuilt(ctx, sp, state.quilt, under, tn) });
  }
  const ov = state.couple?.overlay;
  if (ov && players.length === 2) {
    if (ov.kind === 'blanket') {
      const [a, b] = players;
      list.push({ y: Math.max(a.y, b.y) + 3.5, draw: () => drawSharedBlanket(ctx, a, b) });
    } else if (ov.kind === 'cups' && ov.spot) {
      const spot = ov.spot;
      list.push({ y: spot.y + 0.5, draw: () => drawTableCups(ctx, spot, players, tn) });
    }
  }
  if (showPlayers && map.weather === 'snow') {
    for (const site of World.snowmanSites) {
      if (!inView(site.x, site.y) || !sameSpace(mapIdAt(site.x, site.y), mapId)) continue;
      const st = state.snowman(site.id);
      list.push({ y: site.y, draw: () => drawSnowman(ctx, site.x, site.y, st.stage, st.scarf, tn) });
    }
  }
  // Ground-layer objects (towels...) first, then everything by depth.
  const sortKey = (e: SceneEntry) =>
    e instanceof Player ? e.sortY() : 'draw' in e ? e.y : e.layer === 'ground' ? -Infinity : e.y;
  list.sort((a, b) => sortKey(a) - sortKey(b));
  for (const o of list) {
    if ('draw' in o) {
      o.draw();
    } else if (o instanceof Player) {
      drawChar(ctx, o.x, o.y, o.role, o.charState(tn));
      if (o.held) drawHeld(ctx, o, tn);
    } else {
      ctx.drawImage(o.spr, Math.round(o.bx), Math.round(o.by));
      if (o.k === 'lovetree' && state.carved) {
        pxHeart(ctx, o.x, o.y - 14, '#c85b73');
      }
    }
  }

  if (showPlayers && !state.portrait && state.holding && state.me && state.partner && state.partner.online) {
    drawHands(ctx, tn, state.me, state.partner);
  }
  drawFxWorld(ctx);

  if (summer) {
    const night = state.skyNow.night;
    if (night < 0.6) {
      for (const b of AMB.butterflies) {
        const open = Math.sin(tn / 50 + b.ph) > 0;
        const x = Math.round(b.x);
        const y = Math.round(b.y);
        ctx.fillStyle = b.col;
        if (open) {
          ctx.fillRect(x - 2, y - 1, 2, 2);
          ctx.fillRect(x + 1, y - 1, 2, 2);
        } else {
          ctx.fillRect(x - 1, y - 1, 1, 2);
          ctx.fillRect(x + 1, y - 1, 1, 2);
        }
        ctx.fillStyle = '#4a2c4a';
        ctx.fillRect(x, y - 1, 1, 2);
      }
    }
    for (const p of AMB.petals) {
      ctx.fillStyle = p.col;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.floor(tn / 300 + p.ph) % 2 ? 2 : 1, 1);
    }
  }

  if (outdoors) {
    const S = state.skyNow;
    if (S.night > 0.01 || S.r < 255) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgb(${S.r},${S.g},${S.b})`;
      ctx.fillRect(cx - 2, cy - 2, vw + 4, vh + 4);
      ctx.globalCompositeOperation = 'lighter';
      if (S.night > 0.05) {
        ctx.globalAlpha = S.night * 0.85;
        for (const l of lightsNear(cx, cy, vw, vh)) {
          const r = 48 * l.s;
          if (l.x + r < cx || l.x - r > cx + vw || l.y + r < cy || l.y - r > cy + vh) continue;
          ctx.drawImage(state.spr.glow, l.x - r, l.y - r, r * 2, r * 2);
        }
        for (const f of summer ? AMB.fireflies : []) {
          ctx.globalAlpha = S.night * (0.5 + 0.5 * Math.sin(tn / 400 + f.ph));
          ctx.drawImage(state.spr.glowS, Math.round(f.x) - 4, Math.round(f.y) - 4, 8, 8);
        }
        if (showPlayers) {
          ctx.globalAlpha = S.night * 0.3;
          for (const p of [state.me, state.partner]) {
            if (p && p.online && p.hasPos) {
              ctx.drawImage(state.spr.glow, p.x - 30, p.y - 44, 60, 60);
            }
          }
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  } else if (!room) {
    // Layout-built interiors (the café, the homestay): firelight and lamps always glow.
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lightsNear(cx, cy, vw, vh)) {
      const r = 46 * l.s;
      if (l.x + r < cx || l.x - r > cx + vw || l.y + r < cy || l.y - r > cy + vh) continue;
      ctx.globalAlpha = 0.3 + Math.sin(tn / 90 + l.x) * 0.04 + Math.sin(tn / 37 + l.y) * 0.03;
      ctx.drawImage(state.spr.glow, l.x - r, l.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  } else if (room) {
    const R = room;
    const fp = R.furn.find((f) => f.k === 'fireplace');
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.18 + Math.sin(tn / 90) * 0.03 + Math.sin(tn / 37) * 0.02;
    ctx.drawImage(state.spr.glow, (R.rx + 7) * TS - 90, (R.ry + 4) * TS - 70, 180, 140);
    if (fp) {
      ctx.globalAlpha = 0.35 + Math.sin(tn / 70) * 0.06;
      ctx.drawImage(state.spr.glow, (R.rx + fp.x + 1) * TS - 36, (R.ry + fp.y) * TS - 30, 72, 72);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  if (showPlayers) drawEventFx(ctx, state.eventFx, { tn, night: state.skyNow.night, spr: state.spr });
  ctx.restore();

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (VIEW.vignette) ctx.drawImage(VIEW.vignette, 0, 0);
  if (showPlayers && !state.portrait) drawOverlays(ctx, tn, rx, ry, state);
  if (showPlayers && !state.portrait && state.me && state.nav) drawGuide(ctx, tn, rx, ry, state.me, state.nav);
}

/**
 * Draws the minimap of the map the player is on (for an interior: the map its door
 * is on). The map image is scaled to fit the canvas; players on another map show at
 * the way in to where they are (e.g. the house door), when there is one.
 */
export function drawMinimap(
  canvas: HTMLCanvasElement,
  tn: number,
  me: Player | null,
  partner: Player | null,
): void {
  const c = canvas.getContext('2d');
  if (!c || !me) return;
  const view = minimapViewFor(me.mapId);
  const base = minimapBase(view);
  const origin = { x: view.tiles.x * TS, y: view.tiles.y * TS };
  // Long regions (Himachal) fill the width and scroll with the player; others fit whole.
  const tall = base.height / base.width > (canvas.height / canvas.width) * 1.3;
  let f = Math.min(canvas.width / base.width, canvas.height / base.height);
  let offX = Math.round((canvas.width - base.width * f) / 2);
  let offY = Math.round((canvas.height - base.height * f) / 2);
  if (tall) {
    f = canvas.width / base.width;
    offX = 0;
    const focus = minimapPosition(me, view) ?? me;
    const fy = ((focus.y - origin.y) / 8) * f;
    offY = Math.round(Math.min(0, Math.max(canvas.height - base.height * f, canvas.height / 2 - fy)));
  }
  // 2 minimap px per 16 world px = 1/8, then scaled to the canvas.
  const toMini = (x: number, y: number): [number, number] => [
    Math.round(((x - origin.x) / 8) * f + offX),
    Math.round(((y - origin.y) / 8) * f + offY),
  ];
  c.imageSmoothingEnabled = false;
  if (offX || offY) {
    c.fillStyle = '#2b1f2e';
    c.fillRect(0, 0, canvas.width, canvas.height);
  }
  c.drawImage(base, offX, offY, Math.round(base.width * f), Math.round(base.height * f));
  const vw = VIEW.w / VIEW.s;
  const vh = VIEW.h / VIEW.s;
  const inside = !sameSpace(me.mapId, view.mapId);
  if (!inside) {
    const [x, y] = toMini(cam.x, cam.y);
    c.strokeStyle = 'rgba(74,44,74,.55)';
    c.lineWidth = 1;
    c.strokeRect(x + 0.5, y + 0.5, Math.round((vw / 8) * f), Math.round((vh / 8) * f));
  }
  const dot = (p: Player, col: string) => {
    const pos = minimapPosition(p, view);
    if (!pos) return;
    const [x, y] = toMini(pos.x, pos.y);
    c.fillStyle = '#4a2c4a';
    c.fillRect(x - 3, y - 3, 6, 6);
    c.fillStyle = col;
    c.fillRect(x - 2, y - 2, 4, 4);
  };
  if (partner && partner.online && partner.hasPos) dot(partner, PAL[partner.role].top);
  if (Math.floor(tn / 400) % 2 || !inside) dot(me, PAL[me.role].top);
  for (const h of World.hearts) {
    if (h.found && sameSpace(mapIdAt(h.x, h.y), view.mapId)) {
      const [x, y] = toMini(h.x, h.y);
      c.fillStyle = '#ff5c8a';
      c.fillRect(x - 1, y - 1, 2, 2);
    }
  }
}

export function drawRolePreview(
  canvas: HTMLCanvasElement,
  role: 'male' | 'female',
  selected: boolean,
  tn: number,
  idx: number,
): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.imageSmoothingEnabled = false;
  c.setTransform(3, 0, 0, 3, 0, 0);
  ell(c, 12, 26, 9, 2, role === 'male' ? '#d8e9fb' : '#fde0ec');
  const dirs = ['down', 'left', 'up', 'right'] as const;
  const t = tn / 1000;
  drawChar(
    c,
    12,
    26,
    role,
    selected
      ? { dir: 'down', pose: 'dance', poseT: t, t }
      : { dir: dirs[Math.floor(t / 1.4 + idx * 2) % 4], moving: true, t, blink: tn % 3800 < 120 },
  );
  if (selected) pxHeart(c, 20, 4 + Math.sin(t * 3) * 1.5, '#ff7aa2');
}
