import { useEffect, useRef } from 'react';
import { gameEngine } from '../game/engine';

interface GameCanvasProps {
  fadeOn: boolean;
  flashKey: number;
}

export function GameCanvas({ fadeOn, flashKey }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    gameEngine.attachCanvas(cv);
    const onResize = () => gameEngine.handleResize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      gameEngine.attachCanvas(null);
    };
  }, []);

  return (
    <>
      <canvas id="game" ref={canvasRef} aria-label="Two Souls game world" />
      <div id="fade" className={fadeOn ? 'on' : ''} />
      <div id="flash" key={flashKey} className={flashKey > 0 ? 'go' : ''} />
    </>
  );
}
