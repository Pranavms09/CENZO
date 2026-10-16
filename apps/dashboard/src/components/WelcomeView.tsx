import React, { useState, useEffect } from 'react';
import { RobotScene } from './RobotScene';
import { ArrowRight, Layers, Database, Shield, Play, ExternalLink, Sparkles, CheckCircle2 } from 'lucide-react';

interface WelcomeViewProps {
  onStartProject: () => void;
  onNavigateTab?: (tab: 'ledger' | 'registry' | 'reputation' | 'tasks' | 'tester') => void;
}

export const WelcomeView: React.FC<WelcomeViewProps> = ({ onStartProject, onNavigateTab }) => {
  const [isSplineLoaded, setIsSplineLoaded] = useState(false);

  // Safety timer to prevent loader hanging if Spline takes longer to initialize
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsSplineLoaded(true);
    }, 9000);
    return () => clearTimeout(timer);
  }, []);

  const handleTabClick = (e: React.MouseEvent, tab: 'ledger' | 'registry' | 'reputation' | 'tasks' | 'tester') => {
    e.preventDefault();
    if (onNavigateTab) {
      onNavigateTab(tab);
    } else {
      onStartProject();
    }
  };

  return (
    <div className="welcome-page-root">
      {/* Loading Fallback Screen */}
      <div className={`loading-screen ${isSplineLoaded ? 'loaded' : ''}`} aria-hidden={isSplineLoaded}>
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

      {/* Layer 0: Fixed Base Background */}
      <div className="hero-base-bg" />

      {/* Layer 1: Ambient Glow strictly behind the 3D robot */}
      <div className="ambient-glow-robot" />

      {/* Layer 2: 3D Robot Model */}
      <aside className="spline-robot-layer" aria-label="Interactive 3D Robot Background">
        <RobotScene onLoaded={() => setIsSplineLoaded(true)} />
      </aside>

      {/* Layer 10: Minimal Top Navigation Bar */}
      <header className="navbar-wrapper">
        <nav className="navbar-container" aria-label="Main Navigation">
          <div className="nav-brand" onClick={onStartProject} role="button" tabIndex={0}>
            <span className="brand-dot"></span>
            CENZO <span className="brand-slash">/</span> <span className="brand-sub">STUDIO</span>
          </div>

          <ul className="nav-menu">
            <li>
              <a href="#welcome" className="nav-link active">
                Home
              </a>
            </li>
            <li>
              <a
                href="#ledger"
                className="nav-link"
                onClick={(e) => handleTabClick(e, 'ledger')}
              >
                Ledger
              </a>
            </li>
            <li>
              <a
                href="#registry"
                className="nav-link"
                onClick={(e) => handleTabClick(e, 'registry')}
              >
                Services
              </a>
            </li>
            <li>
              <a
                href="#reputation"
                className="nav-link"
                onClick={(e) => handleTabClick(e, 'reputation')}
              >
                Reputation
              </a>
            </li>
            <li>
              <a
                href="#tester"
                className="nav-link"
                onClick={(e) => handleTabClick(e, 'tester')}
              >
                Testbench
              </a>
            </li>
          </ul>

          <button
            type="button"
            className="nav-cta"
            onClick={onStartProject}
            aria-label="Open main application workspace"
          >
            Explore ↗
          </button>
        </nav>
      </header>

      {/* Layer 3: Hero Content Overlay */}
      <div className="content-layer">
        <main>
          <section id="hero" className="hero-section">
            <div className="hero-grid">
              {/* Left Column: Hero Text & Actions */}
              <div className="hero-left-col">
                <div className="hero-eyebrow-container">
                  <span className="hero-label">NEXT-GENERATION TECHNOLOGY</span>
                  <span className="hero-status-pill">
                    <span className="status-indicator-dot"></span>
                    Your workspace is ready
                  </span>
                </div>

                <h1 className="hero-heading">
                  <span className="hero-heading-line">The Future</span>
                  <span className="hero-heading-line">
                    <span className="hero-gradient-text">Starts Here.</span>
                  </span>
                </h1>

                <p className="hero-supporting-text">
                  Explore your workspace, discover your tools, and bring your ideas to life.
                  Unified autonomous x402 payment infrastructure and verification ledger on Base Sepolia.
                </p>

                <div className="hero-actions-group">
                  <button
                    type="button"
                    id="welcome-start-project-btn"
                    className="btn btn-primary"
                    onClick={onStartProject}
                    aria-label="Start Project and enter Cenzo dashboard"
                  >
                    <span>Start Project</span>
                    <ArrowRight size={17} />
                  </button>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={(e) => handleTabClick(e, 'ledger')}
                    aria-label="View payment ledger directly"
                  >
                    <span>Payment Ledger</span>
                  </button>
                </div>

                {/* Subtle Value Props Footer in Hero */}
                <div className="hero-feature-tags">
                  <div className="hero-tag-item">
                    <CheckCircle2 size={13} className="hero-tag-icon" />
                    <span>x402 Protocol</span>
                  </div>
                  <div className="hero-tag-item">
                    <CheckCircle2 size={13} className="hero-tag-icon" />
                    <span>EIP-3009 Verified</span>
                  </div>
                  <div className="hero-tag-item">
                    <CheckCircle2 size={13} className="hero-tag-icon" />
                    <span>Base Sepolia</span>
                  </div>
                </div>
              </div>

              {/* Right Column Spacer for the 3D Robot */}
              <div className="hero-right-col" aria-hidden="true" />
            </div>
          </section>
        </main>
      </div>
    </div>
  );
};

export default WelcomeView;
