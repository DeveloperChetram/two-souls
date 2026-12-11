import { type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { EMOTES } from '@shared/content';
import { gameEngine, type GameSnapshot } from '../game/engine';
import { Icon } from './icons';

/**
 * The action wheel (Q or Tab, the actions button, or the mobile button): a three-quarter
 * ring open at the bottom. A few basic actions are on the inner ring; the centre opens an
 * outer ring with everything else. Point at an action (mouse direction is enough) and
 * click, tap it, or hold Q / Tab, point and let go, as in console games.
 */

type Kind = 'emote' | 'hands' | 'couple';
interface Item {
  id: string;
  name: string;
  kind: Kind;
  hint: string;
  on: boolean;
}
interface Placed extends Item {
  ring: 0 | 1;
  /** Arc offsets (degrees from the start of the ring, clockwise). */
  u0: number;
  u1: number;
}

/** Short names under the icons (the full name shows in the centre when pointed at). */
const SHORT: Record<string, string> = {
  forehead_kiss: 'Forehead',
  tender_moment: 'Tender',
  carry_arms: 'Sweep',
  piggyback: 'Piggyback',
  couple_selfie: 'Selfie',
  slow_dance: 'Slow dance',
  snow_angels: 'Snow angels',
  rose: 'Rose',
  hands: 'Hands',
};

/** The basic actions on the inner ring, in order round it. */
const BASIC = ['hug', 'kiss', 'hands', 'cuddle', 'heart'];

// Geometry (px). The ring runs clockwise from bottom-left round the top to bottom-right.
const CENTRE = 54;
const IN0 = 60;
const IN1 = 122;
const OUT0 = 128;
const OUT1 = 194;
const BOX = 2 * (OUT1 + 6);
const MID = BOX / 2;
const ARC = 270;
/** Maths angle (degrees, counter-clockwise from +x) where the ring starts: bottom-left. */
const START = 225;
/** Spacing between neighbours, and between groups on the outer ring (degrees). */
const GAP = 1.6;
const GROUP_GAP = 7;
/** Holding Q / Tab longer than this, then letting go, picks the action pointed at. */
const HOLD_MS = 260;

const rad = (deg: number) => (deg * Math.PI) / 180;
const at = (r: number, u: number): [number, number] => {
  const a = rad(START - u);
  return [MID + r * Math.cos(a), MID - r * Math.sin(a)];
};

/** Annular sector from arc offset u0 to u1 (clockwise on screen). */
function sector(r0: number, r1: number, u0: number, u1: number): string {
  const [ax, ay] = at(r1, u0);
  const [bx, by] = at(r1, u1);
  const [cx, cy] = at(r0, u1);
  const [dx, dy] = at(r0, u0);
  const large = u1 - u0 > 180 ? 1 : 0;
  const f = (v: number) => v.toFixed(2);
  return `M${f(ax)} ${f(ay)}A${r1} ${r1} 0 ${large} 1 ${f(bx)} ${f(by)}L${f(cx)} ${f(cy)}A${r0} ${r0} 0 ${large} 0 ${f(dx)} ${f(dy)}Z`;
}

/** Lays items round a ring; `groups` are runs of items with a wider gap between them. */
function layout(groups: Item[][], ring: 0 | 1): Placed[] {
  const all = groups.filter((g) => g.length);
  const n = all.reduce((s, g) => s + g.length, 0);
  if (!n) return [];
  const step = (ARC - GROUP_GAP * (all.length - 1)) / n;
  const out: Placed[] = [];
  let u = 0;
  all.forEach((g, gi) => {
    if (gi) u += GROUP_GAP;
    for (const it of g) {
      out.push({ ...it, ring, u0: u + GAP / 2, u1: u + step - GAP / 2 });
      u += step;
    }
  });
  return out;
}

export function ActionWheel({ snap }: { snap: GameSnapshot }) {
  // Every action shows straight away; the centre folds the outer ring away (and back).
  const [expanded, setExpanded] = useState(true);
  const [hover, setHover] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const openedAt = useRef(performance.now());
  const hoverRef = useRef<string | null>(null);
  hoverRef.current = hover;

  const partner = snap.partnerName || 'your partner';
  const { inner, outer } = useMemo(() => {
    const emoteItem = (id: string): Item | null => {
      const i = EMOTES.findIndex((e) => e.id === id);
      if (i < 0) return null;
      return { id, name: EMOTES[i].name, kind: 'emote', hint: `key ${(i + 1) % 10}`, on: false };
    };
    const coupleItem = (id: string): Item | null => {
      const a = snap.coupleBar.find((c) => c.id === id);
      if (!a) return null;
      const on = snap.couple.active?.action === id || snap.couple.outgoingId === id;
      return { id, name: a.name, kind: 'couple', hint: on ? 'pick again to stop' : a.consent ? `asks ${partner}` : 'together', on };
    };
    const hands: Item = {
      id: 'hands',
      name: snap.holding ? 'Let go' : 'Hold hands',
      kind: 'hands',
      hint: 'key H',
      on: snap.holding,
    };
    const basic = BASIC.map((id) => (id === 'hands' ? hands : (emoteItem(id) ?? coupleItem(id)))).filter(
      (x): x is Item => Boolean(x),
    );
    const couples = snap.coupleBar
      .filter((c) => !BASIC.includes(c.id))
      .map((c) => coupleItem(c.id))
      .filter((x): x is Item => Boolean(x));
    const emotes = EMOTES.filter((e) => !BASIC.includes(e.id))
      .map((e) => emoteItem(e.id))
      .filter((x): x is Item => Boolean(x));
    return { inner: layout([basic], 0), outer: layout([couples, emotes], 1) };
  }, [snap.coupleBar, snap.couple.active, snap.couple.outgoingId, snap.holding, partner]);

  const placed = expanded ? [...inner, ...outer] : inner;
  const key = (p: Placed) => `${p.ring}:${p.id}`;
  const hovered = placed.find((p) => key(p) === hover) ?? null;

  // Fit small screens.
  useEffect(() => {
    const fit = () => setScale(Math.min(1, (Math.min(window.innerWidth, window.innerHeight) - 16) / BOX));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const choose = (p: Placed) => {
    if (p.kind === 'emote') gameEngine.doEmote(p.id);
    else if (p.kind === 'hands') gameEngine.toggleHands();
    // Picking a moment that is playing (or waiting for an answer) again stops it.
    else if (p.on) gameEngine.cancelCouple();
    else gameEngine.requestCouple(p.id);
    gameEngine.closeWheel();
  };

  /** What is under (clientX, clientY): an action, the centre, or nothing. */
  const hit = (cx: number, cy: number): Placed | 'centre' | null => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box) return null;
    const x = (cx - (box.left + box.width / 2)) / scale;
    const y = (cy - (box.top + box.height / 2)) / scale;
    const d = Math.hypot(x, y);
    if (d < CENTRE + 2) return 'centre';
    const deg = (Math.atan2(-y, x) * 180) / Math.PI;
    const u = (((START - deg) % 360) + 360) % 360;
    if (u > ARC) return null; // the open quarter at the bottom
    // Pointing is enough: anywhere out in that direction counts (inner ring until the
    // outer ring starts, when it is open).
    const ring = expanded && d >= (IN1 + OUT0) / 2 ? 1 : 0;
    return placed.find((p) => p.ring === ring && u >= p.u0 - GAP / 2 && u <= p.u1 + GAP / 2) ?? null;
  };

  const onMove = (e: ReactPointerEvent) => {
    const h = hit(e.clientX, e.clientY);
    setHover(h && h !== 'centre' ? key(h) : null);
  };
  const onUp = (e: ReactPointerEvent) => {
    const h = hit(e.clientX, e.clientY);
    if (h === 'centre') {
      setExpanded((v) => !v);
      setHover(null);
    } else if (h) {
      choose(h);
    } else {
      const box = boxRef.current?.getBoundingClientRect();
      const far = box ? Math.hypot(e.clientX - (box.left + box.width / 2), e.clientY - (box.top + box.height / 2)) / scale : 0;
      if (far > (expanded ? OUT1 : IN1) + 30) gameEngine.closeWheel();
    }
  };

  // Hold Q / Tab, point, let go: pick what is pointed at (a quick tap keeps it open).
  useEffect(() => {
    const up = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' && e.key.toLowerCase() !== 'q') return;
      if (performance.now() - openedAt.current < HOLD_MS) return;
      const k = hoverRef.current;
      const p = k ? [...inner, ...outer].find((x) => `${x.ring}:${x.id}` === k) : null;
      if (p) choose(p);
      else gameEngine.closeWheel();
    };
    window.addEventListener('keyup', up);
    return () => window.removeEventListener('keyup', up);
  }, [inner, outer]);

  const title = hovered ? hovered.name : expanded ? 'All actions' : 'Actions';
  const sub = hovered ? hovered.hint : expanded ? 'Tap the centre for fewer' : 'Tap the centre for all';

  return (
    <div
      id="wheel"
      className="wheel-overlay"
      role="dialog"
      aria-label="Actions"
      onPointerMove={onMove}
      onPointerUp={onUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="wheel" ref={boxRef} style={{ width: BOX, height: BOX, transform: `scale(${scale})` }}>
        <svg width={BOX} height={BOX} viewBox={`0 0 ${BOX} ${BOX}`} className="wheel-svg">
          {placed.map((p) => {
            const k = key(p);
            const [r0, r1] = p.ring ? [OUT0, OUT1] : [IN0, IN1];
            const [ix, iy] = at((r0 + r1) / 2, (p.u0 + p.u1) / 2);
            const sz = p.ring ? 30 : 36;
            const label = SHORT[p.id] ?? p.name;
            return (
              <g key={k} className={`seg${hover === k ? ' hot' : ''}${p.on ? ' on' : ''}`} data-action={p.id}>
                <path d={sector(r0, r1, p.u0, p.u1)} />
                <g transform={`translate(${(ix - sz / 2).toFixed(1)} ${(iy - sz / 2 - 6).toFixed(1)})`}>
                  <Icon name={p.id} size={sz} stroke={2.7} />
                </g>
                <text x={ix.toFixed(1)} y={(iy + sz / 2 + 4).toFixed(1)} className={p.ring ? 'lbl sm' : 'lbl'}>
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
        <div className={`wheel-centre${expanded ? ' open' : ''}`} data-centre="1">
          <div className="wc-title">{title}</div>
          <div className="wc-sub">{sub}</div>
          <Icon name={expanded ? 'less' : 'more'} size={18} className="wc-more" />
        </div>
        <div className="wheel-help">
          {snap.isTouch ? 'Tap an action · tap outside to close' : 'Point and click · or hold Q / Tab, point, let go · Esc closes'}
        </div>
      </div>
    </div>
  );
}
