import { useEffect, useRef } from 'react';
import { EMOTES } from '@shared/content';
import { CAFE_MENU } from '../game/features/cafe';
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
            title="Map explorer (M)"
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
          title="Map explorer (M)"
          onClick={() => gameEngine.toggleMap()}
        />

        {snap.worldEvents.length > 0 && (
          <div id="worldEvents" aria-live="polite">
            {snap.worldEvents.map((e) => (
              <div key={e.id} className="evChip panel" title={`${e.name} ${e.until}`}>
                <span className="evIcon">{e.icon}</span>
                <span className="evName">{e.name}</span>
                <span className="evUntil">{e.until}</span>
              </div>
            ))}
          </div>
        )}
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

      <div id="moment" className={snap.couple.momentFade ? 'on' : ''} aria-hidden="true" />

      <div
        id="sceneFade"
        className={snap.couple.scene ? `on ${snap.couple.scene.fade}` : ''}
        aria-live="polite"
      >
        {snap.couple.scene?.text && (
          <p key={snap.couple.scene.key} className="scene-text">
            {snap.couple.scene.text}
          </p>
        )}
        {snap.couple.scene && (
          <button type="button" className="scene-stop" onClick={() => gameEngine.cancelCouple()}>
            Stop
          </button>
        )}
      </div>

      {snap.snowFight && (
        <div id="snowScore" className="panel" aria-live="polite">
          <span>❄️ You {snap.snowFight.me}</span>
          <span className="sep">·</span>
          <span>
            {snap.snowFight.partner} {snap.partnerName}
          </span>
        </div>
      )}

      {snap.place && !snap.couple.active && !snap.couple.outgoing && (
        <div id="placeBar" className="panel">
          <div className="place-title">{snap.place.title}</div>
          <div className="place-acts">
            {snap.place.actions.map((a) => (
              <button
                key={a.id}
                type="button"
                data-couple={a.id}
                title={`${a.name} (asks ${snap.partnerName})`}
                onClick={() => gameEngine.requestCouple(a.id)}
              >
                <span className="pa-icon">{a.icon}</span>
                {a.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {snap.cafeOpen && (
        <div id="cafeMenu" className="panel" role="dialog" aria-label="Café menu">
          <div className="cafe-head">
            <span>☕ Cushion Café</span>
            <button type="button" title="Close" onClick={() => gameEngine.closeCafe()}>
              ✕
            </button>
          </div>
          <div className="cafe-items">
            {CAFE_MENU.map((m) => (
              <button key={m.id} type="button" data-item={m.id} onClick={() => gameEngine.orderCafe(m.id)}>
                <span className="ci-icon">{m.icon}</span>
                <span className="ci-name">{m.name}</span>
                <small>{m.blurb}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      {snap.couple.incoming && (
        <div id="coupleAsk" className="panel" key={snap.couple.incoming.id} role="dialog">
          <div className="ask-text">
            <span className="ask-icon">{snap.couple.incoming.icon}</span>
            {snap.couple.incoming.text}
          </div>
          <div className="ask-btns">
            <button type="button" className="btn primary" onClick={() => gameEngine.respondCouple(true)}>
              Yes {!snap.isTouch && <kbd>Y</kbd>}
            </button>
            <button type="button" className="btn" onClick={() => gameEngine.respondCouple(false)}>
              Not now {!snap.isTouch && <kbd>N</kbd>}
            </button>
          </div>
          <div
            className="ask-timer"
            style={{
              animationDuration: `${Math.max(0, snap.couple.incoming.expiresAt - Date.now())}ms`,
            }}
          />
        </div>
      )}

      {(snap.couple.outgoing || snap.couple.active) && (
        <div id="coupleStatus" className="panel">
          {snap.couple.active ? (
            <span>
              {snap.couple.active.icon} {snap.couple.active.name}
              <small> · {snap.couple.active.carrying ? 'walk anywhere, ✕ to put down' : 'move to stop'}</small>
            </span>
          ) : (
            <span>
              {snap.couple.outgoing!.icon} Waiting for {snap.partnerName}…
            </span>
          )}
          <button type="button" title="Stop" onClick={() => gameEngine.cancelCouple()}>
            ✕
          </button>
        </div>
      )}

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
            {em.icon}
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
        <span className="tb-break" />
        {snap.coupleBar.map((a) => (
          <button
            key={a.id}
            type="button"
            title={a.consent ? `${a.name} (asks ${snap.partnerName})` : a.name}
            data-couple={a.id}
            className={snap.couple.active?.action === a.id ? 'on' : ''}
            onClick={() => gameEngine.requestCouple(a.id)}
          >
            {a.icon}
          </button>
        ))}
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
