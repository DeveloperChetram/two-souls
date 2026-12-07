import { useEffect, useRef } from 'react';
import { EMOTES } from '../game/config';
import { gameEngine, type GameSnapshot } from '../game/engine';
import { ChatPanel } from './ChatPanel';

interface HudOverlayProps {
  snap: GameSnapshot;
}

export function HudOverlay({ snap }: HudOverlayProps) {
  const miniRef = useRef<HTMLCanvasElement | null>(null);
  const joyZoneRef = useRef<HTMLDivElement | null>(null);
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const joyState = useRef<{ id: number | null; ox: number; oy: number }>({
    id: null,
    ox: 0,
    oy: 0,
  });

  useEffect(() => {
    gameEngine.attachMinimap(miniRef.current);
    return () => gameEngine.attachMinimap(null);
  }, []);

  const dotClass =
    snap.myStatus === 'joined'
      ? 'on'
      : snap.myStatus === 'reconnecting' || snap.myStatus === 'connecting'
        ? 'wait'
        : 'off';

  const connLabel =
    snap.myStatus === 'joined'
      ? snap.myLatency
        ? `${snap.myLatency} ms`
        : 'online'
      : snap.myStatus === 'reconnecting'
        ? 'reconnecting'
        : snap.myStatus;

  const blurIfButton = (e: React.MouseEvent<HTMLDivElement>) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (btn) btn.blur();
  };

  const R = 50;
  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const J = joyState.current;
    if (J.id !== null || !joyZoneRef.current || !joyBaseRef.current || !joyKnobRef.current) return;
    J.id = e.pointerId;
    J.ox = e.clientX;
    J.oy = e.clientY;
    joyBaseRef.current.style.left = `${e.clientX}px`;
    joyBaseRef.current.style.top = `${e.clientY - joyZoneRef.current.getBoundingClientRect().top}px`;
    joyBaseRef.current.style.display = 'block';
    joyKnobRef.current.style.transform = '';
    joyZoneRef.current.setPointerCapture(e.pointerId);
    e.preventDefault();
  };

  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const J = joyState.current;
    if (e.pointerId !== J.id || !joyKnobRef.current) return;
    let dx = e.clientX - J.ox;
    let dy = e.clientY - J.oy;
    const len = Math.hypot(dx, dy);
    if (len > R) {
      dx = (dx / len) * R;
      dy = (dy / len) * R;
    }
    gameEngine.setJoystick(dx / R, dy / R, len > R * 1.25);
    joyKnobRef.current.style.transform = `translate(${dx}px,${dy}px)`;
  };

  const onJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const J = joyState.current;
    if (e.pointerId !== J.id || !joyBaseRef.current) return;
    J.id = null;
    gameEngine.setJoystick(0, 0, false);
    joyBaseRef.current.style.display = 'none';
  };

  return (
    <div id="hud" onClick={blurIfButton}>
      <div className="tl">
        <div className="card panel">
          <div className={`avatar ${snap.myRole}`} id="meAvatar">
            {snap.myRole === 'male' ? '♂' : '♀'}
          </div>
          <div>
            <div className="nm" id="meName">
              {snap.myName}
            </div>
            <div className="sub">
              <span id="meRole">{snap.myRole === 'male' ? 'Him' : 'Her'}</span>
              <span className={`dot ${dotClass}`} id="meDot" />
              <span id="meConn">{connLabel}</span>
            </div>
          </div>
        </div>

        <div className="tools">
          <button
            type="button"
            className="tbtn"
            id="btnMenu"
            title="Menu (Esc)"
            onClick={() => gameEngine.openMenu()}
          >
            ☰
          </button>
          <button
            type="button"
            className="tbtn"
            id="btnSound"
            title="Sound on/off"
            onClick={() => gameEngine.toggleSound()}
          >
            {snap.soundEnabled ? '🔊' : '🔇'}
          </button>
          <button
            type="button"
            className="tbtn"
            id="btnPhoto"
            title="Take a photo (P)"
            onClick={() => gameEngine.takePhoto()}
          >
            📷
          </button>
          <button
            type="button"
            className="tbtn"
            id="btnMap"
            title="Bigger map (M)"
            onClick={() => gameEngine.toggleMap()}
          >
            🗺️
          </button>
        </div>
      </div>

      <div className="tr">
        <div className="card panel">
          <div className={`avatar ${snap.partnerRole}`} id="ptAvatar">
            {snap.partnerRole === 'male' ? '♂' : '♀'}
          </div>
          <div>
            <div className="nm" id="ptName">
              {snap.partnerName}
            </div>
            <div className="sub">
              <span className={`dot ${snap.partnerOnline ? 'on' : 'off'}`} id="ptDot" />
              <span id="ptStatus">{snap.partnerOnline ? 'online' : 'offline'}</span>
            </div>
          </div>
        </div>

        <canvas
          id="minimap"
          ref={miniRef}
          width={192}
          height={128}
          className={snap.bigMap ? 'big' : ''}
          title="Map (M)"
          onClick={() => gameEngine.toggleMap()}
        />
      </div>

      {snap.zoneBanner && (
        <div id="zoneBanner" key={snap.zoneBanner.id} className="show">
          <small>{snap.zoneBanner.discovered ? '✨ discovered' : ''}</small>
          {snap.zoneBanner.name}
        </div>
      )}

      <div id="toasts" aria-live="polite">
        {snap.toasts.map((t) => (
          <div key={t.id} className={`toast${t.leaving ? ' out' : ''}`}>
            {t.text}
          </div>
        ))}
      </div>

      {snap.netBanner && <div id="netBanner">{snap.netBanner}</div>}

      <ChatPanel
        open={snap.chatOpen}
        unreadCount={snap.unreadCount}
        messages={snap.chatMessages}
        partnerName={snap.partnerName}
        partnerTyping={snap.partnerTyping}
        isTouch={snap.isTouch}
      />

      <div id="hints" className="bc">
        {snap.hints.map((part, i) => (
          <span key={`${part.kbd}-${part.text}`}>
            {i > 0 && <span className="sep">·</span>}
            {part.kbd && <kbd>{part.kbd}</kbd>}
            {part.text}
          </span>
        ))}
      </div>

      <div id="toolbar" className={`panel${snap.toolbarOpen ? ' open' : ''}`}>
        {EMOTES.map((em, i) => (
          <button
            key={em.id}
            type="button"
            title={`${em.name} (${(i + 1) % 10})`}
            onClick={() => gameEngine.doEmote(em.id)}
          >
            {em.e}
          </button>
        ))}
        <span className="sep" />
        <button
          type="button"
          title="Hold hands (H)"
          data-hands="1"
          className={snap.holding ? 'on' : ''}
          onClick={() => gameEngine.toggleHands()}
        >
          🤝
        </button>
      </div>

      <div id="mobile">
        <div
          id="joyZone"
          ref={joyZoneRef}
          onPointerDown={onJoyDown}
          onPointerMove={onJoyMove}
          onPointerUp={onJoyEnd}
          onPointerCancel={onJoyEnd}
        >
          <div id="joyBase" ref={joyBaseRef}>
            <div id="joyKnob" ref={joyKnobRef} />
          </div>
        </div>
        <div id="mBtns">
          <button
            type="button"
            className="mbtn"
            id="mEmote"
            title="Emotes"
            onClick={() => gameEngine.toggleMobileToolbar()}
          >
            😊
          </button>
          <button
            type="button"
            className={`mbtn${snap.runToggle ? ' on' : ''}`}
            id="mRun"
            title="Run"
            onClick={() => gameEngine.toggleRun()}
          >
            🏃
          </button>
          <button
            type="button"
            className="mbtn"
            id="mAct"
            title="Action"
            onClick={() => gameEngine.primaryAction()}
          >
            ♥︎
          </button>
          <button
            type="button"
            className={`mbtn${snap.nearActive ? ' on' : ''}`}
            id="mUse"
            title="Interact"
            onClick={() => gameEngine.interact()}
          >
            E
          </button>
        </div>
      </div>
    </div>
  );
}
