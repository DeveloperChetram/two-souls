import { useEffect, useState } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { HudOverlay } from './components/HudOverlay';
import { MapExplorer } from './components/MapExplorer';
import { PauseMenu } from './components/PauseMenu';
import { SuccessOverlay } from './components/SuccessOverlay';
import { WaitingScreen } from './components/WaitingScreen';
import { WelcomeScreen } from './components/WelcomeScreen';
import { gameEngine, type GameSnapshot } from './game/engine';

export function App() {
  const [snap, setSnap] = useState<GameSnapshot>(() => gameEngine.getSnapshot());

  useEffect(() => {
    gameEngine.boot();
    // Reloaded while in a room: straight back in, no Connect button.
    gameEngine.autoJoin();
    const unsub = gameEngine.subscribe(setSnap);
    setSnap(gameEngine.getSnapshot());
    return () => {
      unsub();
    };
  }, []);

  return (
    <>
      <GameCanvas fadeOn={snap.fadeOn} flashKey={snap.flashKey} />

      {(snap.phase === 'menu' || snap.phase === 'connecting') && (
        <WelcomeScreen
          welcomeMsg={snap.welcomeMsg}
          welcomeMsgOk={snap.welcomeMsgOk}
          nudgeRole={snap.nudgeRole}
          connectBusy={snap.connectBusy}
        />
      )}

      {snap.phase === 'waiting' && (
        <WaitingScreen
          myRole={snap.myRole}
          roomCode={snap.roomCode}
          inviteUrl={snap.inviteUrl}
        />
      )}

      {snap.phase === 'success' && (
        <SuccessOverlay
          myRole={snap.myRole}
          myName={snap.myName}
          partnerName={snap.partnerName}
        />
      )}

      {snap.phase === 'play' && <HudOverlay snap={snap} />}

      {snap.phase === 'play' && snap.menuOpen && <PauseMenu snap={snap} />}
      {snap.phase === 'play' && snap.mapOpen && <MapExplorer />}
    </>
  );
}

export default App;
