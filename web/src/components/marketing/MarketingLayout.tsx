import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import '../../pages/Landing.css';

const ANDROID_APP_URL =
  import.meta.env.VITE_ANDROID_APP_URL || 'https://expo.dev/accounts/satishpatel1992/projects/smart-garage/builds';

export default function MarketingLayout({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="landing-page">
      <header className="site-header">
        <Link to="/" className="site-logo" onClick={() => setMenuOpen(false)}>
          <img src="/logo-full.png" alt="AutoCare" />
        </Link>
        <nav className={`site-nav ${menuOpen ? 'open' : ''}`}>
          <NavLink to="/features" onClick={() => setMenuOpen(false)}>Features</NavLink>
          <NavLink to="/pricing" onClick={() => setMenuOpen(false)}>Pricing</NavLink>
          <a href="/#why-autocare" onClick={() => setMenuOpen(false)}>Why AutoCare</a>
          <a href="/#faq" onClick={() => setMenuOpen(false)}>FAQ</a>
        </nav>
        <div className="site-header-actions">
          <Link to="/login" className="site-login">Log in</Link>
          <Link to="/signup" className="site-cta">Start free trial</Link>
          <button
            type="button"
            className="site-menu-btn"
            aria-label="Open menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>
      {children}
      <footer className="site-footer">
        <div className="site-footer-grid">
          <div>
            <Link to="/" className="site-logo">
              <img src="/logo-full.png" alt="AutoCare" />
            </Link>
            <p>Garage management software for Indian workshops. Job cards, GST billing, inventory, and reports in one place.</p>
          </div>
          <div>
            <h3>Product</h3>
            <Link to="/features">Features</Link>
            <Link to="/pricing">Pricing</Link>
            <Link to="/signup">14-day free trial</Link>
            <a href={ANDROID_APP_URL} target="_blank" rel="noreferrer">Android and iOS apps</a>
          </div>
          <div>
            <h3>Plans</h3>
            <Link to="/pricing">Starter · ₹999/month</Link>
            <Link to="/pricing">Professional · ₹1,499/month</Link>
            <Link to="/pricing">Business · ₹2,999/month</Link>
            <Link to="/pricing">Enterprise</Link>
          </div>
          <div>
            <h3>Account</h3>
            <Link to="/login">Log in</Link>
            <Link to="/signup">Create garage account</Link>
            <a href="mailto:support@sptechsolution.com">support@sptechsolution.com</a>
          </div>
        </div>
        <div className="site-footer-bottom">
          <span>© 2026 AutoCare by SPTechSolution. All rights reserved.</span>
          <span>
            <Link to="/privacy-policy">Privacy Policy</Link>
            Prices in INR, excluding GST.
          </span>
        </div>
      </footer>
    </div>
  );
}
