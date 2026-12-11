import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { gameEngine } from '../game/engine';
import {
  atlasBounds,
  clampView,
  drawExplorer,
  type ExplorerLayers,
  type ExplorerMarker,
  explorerLabels,
  explorerMarkers,
  explorerRoutes,
  type ExplorerSpace,
  type ExplorerView,
  fitZoom,
  MARKER_ICONS,
  markerAt,
  playerOnAtlas,
  sameLand,
  spaceAtAtlas,
  spaceAtWorld,
  toWorld,
  zoomLimits,
} from '../game/features/map-explorer';
import type { MarkerIcon } from '../game/world';

/** Short moves glide; long ones (to another place) pull back, travel, then settle in. */
const FLY_MS = 380;
const FAR_FLY_MS = 820;

/**
 * Map explorer (M): every place on one canvas, the valley in the middle and the others
 * around it. Drag or swipe to move anywhere, wheel or pinch to zoom; the tabs glide to a
 * place. Picking a marker shows its name and distance, and can point a guide arrow at
 * it; it never moves the player.
 */
export function MapExplorer() {
  const data = useMemo(() => gameEngine.explorerData(), []);
  const spaces = useMemo(() => data?.spaces ?? [], [data]);
  const bounds = useMemo(() => (spaces.length ? atlasBounds(spaces) : null), [spaces]);
  const [focus, setFocus] = useState<string | null>(data?.current.key ?? null);
  const [layers, setLayers] = useState<ExplorerLayers>({ labels: true, markers: true, fog: true });
  const [selected, setSelected] = useState<ExplorerMarker | null>(null);
  const [query, setQuery] = useState('');
  const [legendOpen, setLegendOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<ExplorerView | null>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; pinch?: { d: number; z: number } }>({ moved: 0 });
  const anim = useRef<{ from: ExplorerView; to: ExplorerView; t0: number; ms: number; zOut: number | null } | null>(
    null,
  );
  const focusRef = useRef(focus);

  const markers = useMemo(() => spaces.flatMap(explorerMarkers), [spaces]);
  const labels = useMemo(() => spaces.flatMap(explorerLabels), [spaces]);
  const routes = useMemo(() => explorerRoutes(spaces), [spaces]);

  const setView = useCallback(
    (v: ExplorerView) => {
      if (!bounds) return;
      const { w, h } = sizeRef.current;
      viewRef.current = clampView(v, bounds, w, h);
    },
    [bounds],
  );

  const flyTo = useCallback(
    (x: number, y: number, z?: number) => {
      const from = viewRef.current;
      if (!from || !bounds) return;
      const { w, h } = sizeRef.current;
      const to = clampView({ cx: x, cy: y, z: z ?? from.z }, bounds, w, h);
      // Further than a screen away: zoom out on the way so the journey reads as one move.
      const far = Math.hypot(to.cx - from.cx, to.cy - from.cy) * Math.min(from.z, to.z) > Math.max(w, h);
      const zOut = far ? Math.max(zoomLimits(bounds, w, h)[0], Math.min(from.z, to.z) * 0.4) : null;
      anim.current = { from, to, t0: performance.now(), ms: far ? FAR_FLY_MS : FLY_MS, zOut };
    },
    [bounds],
  );

  const showSpace = useCallback(
    (s: ExplorerSpace) => {
      const { w, h } = sizeRef.current;
      flyTo(s.ax + s.w / 2, s.ay + s.h / 2, fitZoom(s, w, h));
    },
    [flyTo],
  );

  /** Centre on the player (or on the place they are in). */
  const recenter = useCallback(() => {
    const { me } = gameEngine.explorerLive();
    const at = me ? playerOnAtlas(spaces, me) : null;
    if (at) flyTo(at[0], at[1], Math.max(viewRef.current?.z ?? 0, 0.9));
    else if (data) showSpace(data.current);
  }, [data, flyTo, showSpace, spaces]);

  // Canvas size follows its frame (and the device pixel ratio).
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas || !data) return;
    const fit = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sizeRef.current = { w: r.width, h: r.height };
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      canvas.style.width = `${r.width}px`;
      canvas.style.height = `${r.height}px`;
      if (!viewRef.current) {
        const { me } = gameEngine.explorerLive();
        const at = me ? playerOnAtlas(spaces, me) : null;
        const s = data.current;
        if (at) setView({ cx: at[0], cy: at[1], z: Math.max(fitZoom(s, r.width, r.height), 0.9) });
        else setView({ cx: s.ax + s.w / 2, cy: s.ay + s.h / 2, z: fitZoom(s, r.width, r.height) });
      } else {
        setView(viewRef.current);
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [data, spaces, setView]);

  // Draw loop (only while open).
  useEffect(() => {
    if (!data) return;
    let raf = 0;
    const tick = (tn: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx && viewRef.current) {
        if (anim.current) {
          const { from, to, t0, ms, zOut } = anim.current;
          const k = Math.min(1, (tn - t0) / ms);
          const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          let z = from.z + (to.z - from.z) * e;
          if (zOut !== null) {
            // dip towards zOut in the middle of the journey
            const dip = Math.sin(Math.PI * e);
            z = z * (1 - dip) + Math.min(z, zOut) * dip;
          }
          viewRef.current = { cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e, z };
          if (k >= 1) anim.current = null;
        }
        const v = viewRef.current;
        const key = spaceAtAtlas(spaces, v.cx, v.cy).key;
        if (key !== focusRef.current) {
          focusRef.current = key;
          setFocus(key);
        }
        const { w, h } = sizeRef.current;
        const dpr = canvas.width / Math.max(1, w);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawExplorer(ctx, w, h, v, spaces, markers, labels, routes, layers, {
          ...gameEngine.explorerLive(),
          selected,
        }, tn);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [data, spaces, markers, labels, routes, layers, selected]);

  // Close with Escape (the game's own key handling is paused while the map is open).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        e.stopImmediatePropagation();
        gameEngine.closeMap();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  if (!data || !bounds) return null;
  const space = spaces.find((s) => s.key === focus) ?? data.current;

  const local = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = canvasRef.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const zoomAt = (factor: number, sx?: number, sy?: number) => {
    const v = viewRef.current;
    if (!v) return;
    anim.current = null;
    const { w, h } = sizeRef.current;
    const px = sx ?? w / 2;
    const py = sy ?? h / 2;
    const [wx, wy] = toWorld(v, w, h, px, py);
    const [zMin, zMax] = zoomLimits(bounds, w, h);
    const z = Math.min(zMax, Math.max(zMin, v.z * factor));
    // keep the point under the cursor fixed
    setView({ z, cx: wx - (px - w / 2) / z, cy: wy - (py - h / 2) / z });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    anim.current = null;
    gesture.current = { moved: 0 };
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: viewRef.current?.z ?? 1 };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !viewRef.current) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    const v = viewRef.current;
    if (pointers.current.size === 2 && gesture.current.pinch) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const [mx, my] = local({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      zoomAt((gesture.current.pinch.z * (d / gesture.current.pinch.d)) / v.z, mx, my);
      gesture.current.moved += 10;
      return;
    }
    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;
    gesture.current.moved += Math.abs(dx) + Math.abs(dy);
    setView({ ...v, cx: v.cx - dx / v.z, cy: v.cy - dy / v.z });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const wasTap = pointers.current.size === 1 && gesture.current.moved < 6;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) gesture.current.pinch = undefined;
    if (wasTap && viewRef.current) {
      const [sx, sy] = local(e);
      const { w, h } = sizeRef.current;
      const hit = layers.markers ? markerAt(markers, viewRef.current, w, h, sx, sy) : null;
      setSelected(hit);
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    const [sx, sy] = local(e);
    // A trackpad's two-finger scroll moves the map; pinching (ctrl + wheel) and mouse wheels zoom.
    if (!e.ctrlKey && e.deltaMode === 0 && Math.abs(e.deltaX) > 0) {
      const v = viewRef.current;
      if (!v) return;
      anim.current = null;
      setView({ ...v, cx: v.cx + e.deltaX / v.z, cy: v.cy + e.deltaY / v.z });
      return;
    }
    zoomAt(Math.exp(-e.deltaY * 0.0015), sx, sy);
  };

  const live = gameEngine.explorerLive();
  const distance = (m: ExplorerMarker) => {
    const me = live.me;
    if (!me) return null;
    const mine = spaceAtWorld(spaces, me.x, me.y);
    return mine && sameLand(spaces, mine.key, m.space) ? Math.round(Math.hypot(m.x - me.x, m.y - me.y) / 16) : null;
  };

  const results = query.trim()
    ? markers.filter((m) => m.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8)
    : [];

  const pick = (m: ExplorerMarker) => {
    setQuery('');
    flyTo(m.ax, m.ay, Math.max(viewRef.current?.z ?? 1, 1.2));
    setSelected(m);
  };

  const usedIcons = Array.from(new Set(markers.filter((m) => m.space === space.key).map((m) => m.icon))) as MarkerIcon[];
  const navOn = Boolean(live.nav && selected && live.nav.x === selected.x && live.nav.y === selected.y);
  const dist = selected ? distance(selected) : null;

  return (
    <div
      id="mapExplorer"
      onClick={(e) => {
        if ((e.target as HTMLElement).id === 'mapExplorer') gameEngine.closeMap();
      }}
    >
      <div className="panel mx-card" role="dialog" aria-label="Map explorer">
        <header className="mx-head">
          <div className="mx-title">
            <h2>{space.name}</h2>
            <div className="mx-sub">
              📍 {data.place} <span className="mx-coords">· {data.coords}</span>
            </div>
          </div>
          <button type="button" className="tbtn mx-close" title="Close (Esc)" onClick={() => gameEngine.closeMap()}>
            ✕
          </button>
        </header>

        <div className="mx-bar">
          {spaces.length > 1 && (
            <div className="mx-tabs" role="tablist">
              {spaces.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  role="tab"
                  aria-selected={s.key === space.key}
                  className={s.key === space.key ? 'on' : ''}
                  onClick={() => showSpace(s)}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
          <div className="mx-search">
            <input
              type="search"
              placeholder="Search places…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') {
                  setQuery('');
                  (e.target as HTMLInputElement).blur();
                } else if (e.key === 'Enter' && results[0]) {
                  pick(results[0]);
                  (e.target as HTMLInputElement).blur();
                }
              }}
            />
            {results.length > 0 && (
              <ul className="mx-results">
                {results.map((m) => (
                  <li key={`${m.space}-${m.id}`}>
                    <button type="button" onClick={() => pick(m)}>
                      <span>{MARKER_ICONS[m.icon].emoji}</span> {m.name}
                      {m.space !== space.key && <small> · {spaces.find((s) => s.key === m.space)?.name}</small>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div
          className="mx-canvas"
          ref={wrapRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
        >
          <canvas ref={canvasRef} />

          <div className="mx-zoom">
            <button type="button" className="tbtn" title="Zoom in" onClick={() => zoomAt(1.4)}>
              +
            </button>
            <button type="button" className="tbtn" title="Zoom out" onClick={() => zoomAt(1 / 1.4)}>
              −
            </button>
            <button type="button" className="tbtn" title="Back to me" onClick={recenter}>
              ⌖
            </button>
            <button
              type="button"
              className={`tbtn${layersOpen ? ' on' : ''}`}
              title="Map layers"
              onClick={() => setLayersOpen((o) => !o)}
            >
              ☰
            </button>
          </div>

          {layersOpen && (
            <div className="mx-layers panel">
              {(
                [
                  ['labels', 'Place names'],
                  ['markers', 'Markers'],
                  ['fog', 'Unexplored fog'],
                ] as const
              ).map(([k, label]) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={layers[k]}
                    onChange={(e) => setLayers((l) => ({ ...l, [k]: e.target.checked }))}
                  />
                  {label}
                </label>
              ))}
            </div>
          )}

          <div className={`mx-legend panel${legendOpen ? ' open' : ''}`}>
            <button type="button" className="mx-legend-toggle" onClick={() => setLegendOpen((o) => !o)}>
              Legend {legendOpen ? '▾' : '▸'}
            </button>
            {legendOpen && (
              <ul>
                {usedIcons.map((icon) => (
                  <li key={icon}>
                    <span>{MARKER_ICONS[icon].emoji}</span> {MARKER_ICONS[icon].meaning}
                  </li>
                ))}
                <li>
                  <span className="mx-dot you" /> You
                </li>
                <li>
                  <span className="mx-dot partner" /> Your partner
                </li>
                <li>
                  <span className="mx-fog" /> Not explored yet
                </li>
              </ul>
            )}
          </div>

          {selected && (
            <div className="mx-info panel">
              <div className="mx-info-name">
                <span>{MARKER_ICONS[selected.icon].emoji}</span> {selected.name}
              </div>
              <div className="mx-info-sub">
                {live.visited.has(selected.placeId) ? 'Explored' : 'Not explored yet'}
                {dist !== null && <> · about {dist} m away</>}
              </div>
              <div className="mx-info-actions">
                {dist !== null && (
                  <button
                    type="button"
                    className={`mx-btn${navOn ? ' on' : ''}`}
                    onClick={() =>
                      gameEngine.setNavTarget(navOn ? null : { x: selected.x, y: selected.y, name: selected.name })
                    }
                  >
                    {navOn ? 'Stop guiding' : '🧭 Show the way'}
                  </button>
                )}
                <button type="button" className="mx-btn ghost" onClick={() => setSelected(null)}>
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
        <p className="mx-hint">Drag to move between places · scroll or pinch to zoom · tap a marker for details</p>
      </div>
    </div>
  );
}
