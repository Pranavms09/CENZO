import React, { useState, useEffect, useRef } from 'react';
import Spline from '@splinetool/react-spline';
import gsap from 'gsap';
import { ArrowRight, Sun, Moon, Sparkles } from 'lucide-react';

interface WelcomePageProps {
  onStartProject: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export const WelcomePage: React.FC<WelcomePageProps> = ({
  onStartProject,
  theme,
  onToggleTheme,
}) => {
  const [isSplineLoaded, setIsSplineLoaded] = useState(false);
  const splineAppRef = useRef<any>(null);
  const heroContentRef = useRef<HTMLDivElement>(null);
  const navbarRef = useRef<HTMLDivElement>(null);

  // Handle Spline model loading event - preserve original scene materials and reflections
  const handleSplineLoad = (splineApp: any) => {
    splineAppRef.current = splineApp;
    setIsSplineLoaded(true);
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

      // Hide target piece by UUID
      const obj = splineApp._scene?.getObjectByProperty?.('uuid', targetUuid);
      if (obj) {
        hideDetachedPiece(obj);
      }

      // Fallback search in case scene UUID varies across loads
      splineApp._scene?.traverse?.((o: any) => {
        if (
          o.uuid === targetUuid ||
          (o.parent && o.parent.name === 'elbow' && o.name === 'Group' && (o.position?.z > 50 || o.position?.y > 30))
        ) {
          hideDetachedPiece(o);
        }
      });
    } catch (e) {
      console.warn('Error handling Spline scene objects:', e);
    }
  };

  // Safety timer fallback to dismiss loader
  useEffect(() => {
    const safetyTimeout = setTimeout(() => {
      setIsSplineLoaded(true);
    }, 4500);
    return () => clearTimeout(safetyTimeout);
  }, []);

  // GSAP entrance animations
  useEffect(() => {
    if (!isSplineLoaded) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      // Navbar entrance
      gsap.fromTo(
        '.welcome-navbar-container',
        { y: -25, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out' }
      );

      // Hero content staggered entrance
      const heroTimeline = gsap.timeline({ defaults: { ease: 'power3.out' } });

      heroTimeline
        .fromTo(
          '.welcome-hero-label',
          { y: 15, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.6 },
          '+=0.1'
        )
        .fromTo(
          '.welcome-hero-heading-line',
          { y: 28, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.8, stagger: 0.12 },
          '-=0.3'
        )
        .fromTo(
          '.welcome-hero-supporting',
          { y: 16, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.6 },
          '-=0.4'
        )
        .fromTo(
          '.welcome-hero-actions > *',
          { y: 16, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.6, stagger: 0.1 },
          '-=0.3'
        );
    });

    return () => ctx.revert();
  }, [isSplineLoaded]);

  return (
    <>
      {/* Loading Fallback Screen */}
      <div 
        className={`welcome-loading-screen ${isSplineLoaded ? 'loaded' : ''}`} 
        aria-hidden={isSplineLoaded}
      >
        <div className="loader-orb">
          <div className="loader-ring"></div>
          <div className="loader-ring-inner"></div>
          <div className="loader-core"></div>
        </div>
        <span className="loader-text">INITIALIZING 3D ENVIRONMENT</span>
        <div className="loader-bar-track">
          <div className="loader-bar-fill"></div>
        </div>
      </div>

      {/* Layer 0: Base Background */}
      <div className="hero-base-bg" />

      {/* Layer 1: Ambient Glow strictly behind the 3D robot */}
      <div className="ambient-glow" />

      {/* Layer 2: Spline 3D Robot */}
      <aside className="spline-robot-layer" aria-label="Interactive 3D Robot Background">
        <div className="spline-canvas-wrapper">
          <Spline
            scene="https://prod.spline.design/V5Z9ozqK-x6Fi-ZF/scene.splinecode"
            onLoad={handleSplineLoad}
          />
        </div>
      </aside>

      {/* Layer 10: Navigation Bar */}
      <header className="welcome-navbar-wrapper">
        <nav className="welcome-navbar-container" ref={navbarRef} aria-label="Welcome Navigation">
          <div className="nav-brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <span className="brand-dot"></span>
            CENZO <span className="brand-slash">/</span> <span className="brand-sub">ROBOTICS &amp; AGENTS</span>
          </div>

          <ul className="nav-menu">
            <li>
              <button 
                type="button"
                className="nav-link active" 
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              >
                Home
              </button>
            </li>
            <li>
              <button 
                type="button"
                className="nav-link" 
                onClick={onStartProject}
              >
                Agent Workspace
              </button>
            </li>
            <li>
              <button 
                type="button"
                className="nav-link" 
                onClick={onStartProject}
              >
                Ledger Telemetry
              </button>
            </li>
          </ul>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              onClick={onToggleTheme}
              className="btn2"
              style={{ minHeight: '36px', width: '36px', padding: 0, borderRadius: '50%' }}
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={16} color="#FBBF24" /> : <Moon size={16} />}
            </button>

            <button
              type="button"
              className="welcome-nav-cta"
              onClick={onStartProject}
              aria-label="Launch Cenzo Agent Application"
            >
              <span>Explore</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </nav>
      </header>

      {/* Layer 3: Hero Content Overlay */}
      <div className="welcome-content-layer">
        <main>
          <section className="welcome-hero-section" ref={heroContentRef}>
            <div className="welcome-hero-grid">
              {/* Left Column: Hero Text & Start Project Action */}
              <div className="welcome-hero-left">
                <span className="welcome-hero-label">
                  <span className="pulse-dot"></span>
                  NEXT-GENERATION TECHNOLOGY
                </span>

                <h1 className="welcome-hero-heading">
                  <span className="welcome-hero-heading-line">The Future</span>
                  <span className="welcome-hero-heading-line">
                    <span className="welcome-cyan-text">Starts</span>{' '}
                    <span className="welcome-gradient-text">Here.</span>
                  </span>
                </h1>

                <p className="welcome-hero-supporting">
                  Explore your workspace, discover your tools, and bring your ideas to life.
                </p>

                <div className="welcome-hero-actions">
                  <button
                    type="button"
                    className="btn-start-project"
                    onClick={onStartProject}
                    id="btn-start-project"
                    aria-label="Start Project and Enter Cenzo Application"
                  >
                    <span>Start Project</span>
                    <ArrowRight size={18} />
                  </button>

                  <div className="welcome-status-pill" aria-label="System status">
                    <span className="status-dot-pulse"></span>
                    <span>Your workspace is ready</span>
                  </div>
                </div>
              </div>

              {/* Right Column Spacer reserved for the 3D Robot */}
              <div className="welcome-hero-right" aria-hidden="true" />
            </div>
          </section>
        </main>
      </div>
    </>
  );
};
