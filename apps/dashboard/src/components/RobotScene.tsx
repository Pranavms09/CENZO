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

    app.load('https://prod.spline.design/V5Z9ozqK-x6Fi-ZF/scene.splinecode')
      .then(() => {
        if (!isMounted) return;
        setIsLoaded(true);
        onLoaded?.();

        try {
          const targetUuid = 'c2b396a3-c060-49fa-8347-87747c94391a';
          const hideDetachedPiece = (o: any) => {
            o.visible = false;
            if (o.scale?.set) o.scale.set(0, 0, 0);
            o.traverse?.((child: any) => {
              child.visible = false;
              if (child.scale?.set) child.scale.set(0, 0, 0);
            });
          };

          const obj = (app as any)._scene?.getObjectByProperty?.('uuid', targetUuid);
          if (obj) {
            hideDetachedPiece(obj);
          }

          (app as any)._scene?.traverse?.((o: any) => {
            if (
              o.uuid === targetUuid ||
              (o.parent && o.parent.name === 'elbow' && o.name === 'Group' && (o.position?.z > 50 || o.position?.y > 30))
            ) {
              hideDetachedPiece(o);
            }
          });
        } catch (e) {
          console.warn('Spline scene piece adjustment:', e);
        }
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
    }, 6000);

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
