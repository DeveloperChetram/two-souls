import { useState } from 'react';
import type { PlayerRole } from '@shared/events';
import { gameEngine } from '../game/engine';

interface WaitingScreenProps {
  myRole: PlayerRole;
  roomCode: string;
  inviteUrl: string;
}

export function WaitingScreen({ myRole, roomCode, inviteUrl }: WaitingScreenProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const copyText = (text: string, which: 'code' | 'invite') => {
    const done = () => {
      if (which === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1400);
      } else {
        setCopiedInvite(true);
        setTimeout(() => setCopiedInvite(false), 1400);
      }
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, () => window.prompt('Copy this:', text));
    } else {
      window.prompt('Copy this:', text);
    }
  };

  return (
    <section id="waiting" className="screen">
      <div className="panel wait-card">
        <div className="big-heart">♥︎</div>
        <h2>Waiting for your partner…</h2>
        <p id="waitInfo">
          You are {myRole === 'male' ? 'Him' : 'Her'}. Ask your partner to open Two Souls, choose{' '}
          {myRole === 'male' ? 'Her (Female)' : 'Him (Male)'} and enter this room code:
        </p>
        <div className="code" id="waitRoom">
          {roomCode.toUpperCase()}
        </div>
        <div className="two">
          <button
            type="button"
            className="btn"
            id="copyCode"
            onClick={() => copyText(roomCode.toUpperCase(), 'code')}
          >
            {copiedCode ? 'Copied ✓' : 'Copy code'}
          </button>
          <button
            type="button"
            className="btn"
            id="copyInvite"
            onClick={() => copyText(inviteUrl, 'invite')}
          >
            {copiedInvite ? 'Copied ✓' : 'Copy invite link'}
          </button>
        </div>
        <button
          type="button"
          className="btn ghost"
          id="cancelWait"
          style={{ marginTop: '8px' }}
          onClick={() => gameEngine.leaveToMenu('')}
        >
          Cancel
        </button>
      </div>
    </section>
  );
}
