import React, { useState, useEffect, useRef } from 'react';
import { Application } from '@splinetool/runtime';

interface RobotSceneProps {
  onLoaded?: () => void;
}

export const RobotScene: React.FC<RobotSceneProps> = ({ onLoaded }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const app = new Application(canvas);
    appRef.current = app;

    app.load('https://prod.spline.design/xcH1Gk2GY7HY3yA1/scene.splinecode')
      .then(() => {
        if (!isMounted) return;
        setIsLoaded(true);
        onLoaded?.();
      })
      .catch((err) => {
        if (!isMounted) return;
        console.warn('Spline 3D load notice:', err);
        setLoadError(true);
        setIsLoaded(true);
        onLoaded?.();
      });

    // Safety fallback
    const safetyTimer = setTimeout(() => {
      if (isMounted && !isLoaded) {
        setIsLoaded(true);
        onLoaded?.();
      }
    }, 5000);

    return () => {
      isMounted = false;
      clearTimeout(safetyTimer);
      try {
        app.dispose();
      } catch (e) {
        // ignore
      }
    };
  }, []);

  return (
    <div className="spline-canvas-wrapper">
      <canvas 
        ref={canvasRef} 
        style={{ 
          width: '100%', 
          height: '100%', 
          display: 'block',
          outline: 'none',
          pointerEvents: 'auto'
        }} 
      />
      {loadError && (
        <div className="robot-fallback-container">
          <div className="robot-fallback-badge">🤖</div>
          <p>3D Robot Model Offline</p>
        </div>
      )}
    </div>
  );
};

export default RobotScene;
