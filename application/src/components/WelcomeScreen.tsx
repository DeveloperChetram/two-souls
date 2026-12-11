import { useEffect, useRef, useState } from 'react';
import type { PlayerRole } from '@shared/events';
import { CONFIG, ROOM_RE } from '../game/config';
import { gameEngine } from '../game/engine';
import { drawRolePreview } from '../game/renderer';
import { cleanText } from '../game/utils';

interface WelcomeScreenProps {
  welcomeMsg: string;
  welcomeMsgOk: boolean;
  nudgeRole: PlayerRole | null;
  connectBusy: boolean;
}

/** Letters that cannot be mistaken for one another (no I, L, O). */
const CODE_LETTERS = 'abcdefghjkmnpqrstuvwxyz';

/** A new six-letter room code (shown in capitals, e.g. "ROSEKX"). */
const randomRoom = (): string => {
  const bytes = new Uint8Array(6);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join('');
};

function RolePreviewCard({
  role,
  idx,
  title,
  sub,
  selected,
  nudged,
  onSelect,
}: {
  role: PlayerRole;
  idx: number;
  title: string;
  sub: string;
  selected: boolean;
  nudged: boolean;
  onSelect: () => void;
}) {
  const cvRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const render = (tn: number) => {
      raf = requestAnimationFrame(render);
      if (cvRef.current) {
        drawRolePreview(cvRef.current, role, selected, tn, idx);
      }
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [role, selected, idx]);

  return (
    <button
      type="button"
      className={`role-card${selected ? ' sel' : ''}${nudged ? ' nudge' : ''}`}
      data-role={role}
      onClick={onSelect}
    >
      <canvas ref={cvRef} width={72} height={84} />
      <b>{title}</b>
      <small>{sub}</small>
    </button>
  );
}

export function WelcomeScreen({
  welcomeMsg,
  welcomeMsgOk,
  nudgeRole,
  connectBusy,
}: WelcomeScreenProps) {
  const [name, setName] = useState(() => localStorage.getItem('ts_name') || '');
  const [role, setRole] = useState<PlayerRole | null>(() => {
    const saved = localStorage.getItem('ts_role');
    return saved === 'male' || saved === 'female' ? saved : null;
  });
  const [room, setRoom] = useState(() => {
    const qs = new URLSearchParams(window.location.search);
    const hashRoom = new URLSearchParams(window.location.hash.slice(1)).get('room');
    const savedRoom = localStorage.getItem('ts_room') || '';
    const candidate = (qs.get('room') || hashRoom || (ROOM_RE.test(savedRoom) ? savedRoom : '') || randomRoom())
      .toLowerCase()
      .slice(0, 32);
    return candidate;
  });
  const [wsUrl, setWsUrl] = useState(() => {
    const qs = new URLSearchParams(window.location.search);
    const served = /^https?:$/.test(window.location.protocol);
    return qs.get('ws') || (served ? '' : localStorage.getItem('ts_ws')) || CONFIG.DEFAULT_WS_URL;
  });

  const cleanNameVal = cleanText(name, 16);
  const cleanRoomVal = room.trim().toLowerCase();
  const canConnect = Boolean(cleanNameVal && role && ROOM_RE.test(cleanRoomVal)) && !connectBusy;

  const handleConnect = () => {
    if (!canConnect || !role) return;
    void gameEngine.connect(cleanNameVal, role, cleanRoomVal, wsUrl);
  };

  return (
    <section id="welcome" className="screen">
      <div className="panel welcome-card">
        <h1 className="title">
          Two <span className="beat">♥︎</span> Souls
        </h1>
        <p className="subtitle">a tiny world, just for the two of you</p>

        <label className="field">
          <span>Your name</span>
          <input
            id="nameInput"
            maxLength={16}
            autoComplete="off"
            spellCheck={false}
            placeholder="What should they call you?"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              gameEngine.setWelcomeMessage('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canConnect) handleConnect();
            }}
          />
        </label>

        <div className="field">
          <span>Choose your soul</span>
          <div className="roles">
            <RolePreviewCard
              role="male"
              idx={0}
              title="Him"
              sub="Male"
              selected={role === 'male'}
              nudged={nudgeRole === 'male'}
              onSelect={() => {
                setRole('male');
                gameEngine.setWelcomeMessage('');
              }}
            />
            <RolePreviewCard
              role="female"
              idx={1}
              title="Her"
              sub="Female"
              selected={role === 'female'}
              nudged={nudgeRole === 'female'}
              onSelect={() => {
                setRole('female');
                gameEngine.setWelcomeMessage('');
              }}
            />
          </div>
        </div>

        <label className="field">
          <span>Room code</span>
          <div className="row">
            <input
              id="roomInput"
              maxLength={32}
              autoComplete="off"
              spellCheck={false}
              placeholder="e.g. ROSEKX"
              className="room-code"
              value={room.toUpperCase()}
              onChange={(e) => {
                setRoom(e.target.value.toLowerCase());
                gameEngine.setWelcomeMessage('');
              }}
              onBlur={() => {
                setRoom((prev) => prev.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-'));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && canConnect) handleConnect();
              }}
            />
            <button
              type="button"
              id="rollRoom"
              className="icon-btn"
              title="New random room"
              onClick={() => setRoom(randomRoom())}
            >
              🎲
            </button>
          </div>
        </label>

        <details className="server">
          <summary>Server settings</summary>
          <label className="field">
            <span>WebSocket relay URL</span>
            <input
              id="wsInput"
              autoComplete="off"
              spellCheck={false}
              placeholder="ws://localhost:8080"
              value={wsUrl}
              onChange={(e) => setWsUrl(e.target.value)}
            />
          </label>
        </details>

        <p id="welcomeMsg" className={`msg${welcomeMsgOk ? ' ok' : ''}`} role="alert">
          {welcomeMsg}
        </p>

        <button
          type="button"
          id="connectBtn"
          className="btn primary"
          disabled={!canConnect}
          onClick={handleConnect}
        >
          {connectBusy ? 'Connecting…' : 'Connect'}
        </button>

        <p className="fine">
          Share the room code with your partner: one of you plays Him, the other Her.
        </p>
      </div>
    </section>
  );
}
