import { Link } from 'react-router-dom';
import './Landing.css';

const ANDROID_APP_URL =
  import.meta.env.VITE_ANDROID_APP_URL || 'https://expo.dev/accounts/satishpatel1992/projects/smart-garage/builds';
const IOS_APP_URL = import.meta.env.VITE_IOS_APP_URL || 'https://apps.apple.com/';

export default function Landing() {
  return (
    <div className="landing-page">
      <nav>
        <a className="nav-logo" href="#top">
          <img src="/logo-full.png" alt="AutoCare" className="brand-wordmark" />
        </a>
        <ul className="nav-links">
          <li><a href="#features">Features</a></li>
          <li><a href="#how-it-works">How It Works</a></li>
          <li><a href="#pricing">Pricing</a></li>
        </ul>
        <div className="nav-actions">
          <Link to="/login" className="btn-ghost">Log in</Link>
          <Link to="/signup" className="btn-primary">Sign up free →</Link>
        </div>
      </nav>

      <section className="hero" id="top">
        <div className="hero-bg">
          <div className="hero-glow" />
          <div className="hero-grid" />
        </div>

        <div className="hero-badge">
          <div className="hero-badge-dot" />
          Now with GST-ready invoices and estimates
        </div>

        <h1 className="hero-title">
          Run your garage
          <br />
          <span>smarter, faster.</span>
        </h1>

        <p className="hero-sub">
          Complete garage management — job cards, estimates, billing, customers, inventory, and
          reports in one unified platform.
        </p>

        <div className="hero-cta">
          <Link to="/signup" className="btn-hero">Start for free →</Link>
          <Link to="/login" className="btn-hero-outline">Sign in to dashboard</Link>
        </div>

        <div className="hero-cta" style={{ marginTop: 14 }}>
          <a href={ANDROID_APP_URL} target="_blank" rel="noreferrer" className="btn-hero">
            Download Android App
          </a>
          <a href={IOS_APP_URL} target="_blank" rel="noreferrer" className="btn-hero-outline">
            Download iOS App
          </a>
        </div>

        <div className="hero-stats">
          <div className="hero-stat"><div className="hero-stat-num">100%</div><div className="hero-stat-label">GST Ready</div></div>
          <div className="hero-stat"><div className="hero-stat-num">∞</div><div className="hero-stat-label">Job Cards</div></div>
          <div className="hero-stat"><div className="hero-stat-num">Multi</div><div className="hero-stat-label">User Roles</div></div>
          <div className="hero-stat"><div className="hero-stat-num">Real-time</div><div className="hero-stat-label">Dashboard</div></div>
        </div>
      </section>

      <section className="mockup-section">
        <div className="mockup-wrapper">
          <div className="mockup-glow" />
          <div className="mockup-frame">
            <div className="mockup-bar">
              <div className="mockup-dot" style={{ background: '#ff5f57' }} />
              <div className="mockup-dot" style={{ background: '#febc2e' }} />
              <div className="mockup-dot" style={{ background: '#28c840' }} />
              <div className="mockup-url">app.autocare.io/app/dashboard</div>
            </div>
            <div className="mockup-dash">
              <div className="mockup-sidebar">
                <div className="mockup-nav-item active"><span>📊</span> Dashboard</div>
                <div className="mockup-nav-item"><span>🔧</span> Jobs</div>
                <div className="mockup-nav-item"><span>👥</span> Customers</div>
                <div className="mockup-nav-item"><span>💰</span> Billing</div>
                <div className="mockup-nav-item"><span>📦</span> Inventory</div>
                <div className="mockup-nav-item"><span>📋</span> Estimates</div>
              </div>
              <div className="mockup-main">
                <div className="mockup-header-row">
                  <div>
                    <div className="mockup-page-title">Good morning 👋</div>
                    <div className="mockup-page-sub">Here&apos;s what&apos;s happening at your garage today.</div>
                  </div>
                  <div className="mockup-add-btn">+ New Job</div>
                </div>
                <div className="mockup-stats-grid">
                  <div className="mockup-stat-card"><div className="label">Today&apos;s Jobs</div><div className="val blue">12</div></div>
                  <div className="mockup-stat-card"><div className="label">In Progress</div><div className="val amber">5</div></div>
                  <div className="mockup-stat-card"><div className="label">Awaiting Approval</div><div className="val red">3</div></div>
                  <div className="mockup-stat-card"><div className="label">Ready for Delivery</div><div className="val green">4</div></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <hr className="divider-line" />

      <section className="section" id="features">
        <div className="section-label">Features</div>
        <h2 className="section-title">Everything your garage needs</h2>
        <p className="section-sub">From job intake to final invoice — AutoCare handles every step of your workflow.</p>
      </section>

      <section className="section" id="how-it-works" style={{ paddingTop: 0 }}>
        <div className="section-label">How it works</div>
        <h2 className="section-title">Up and running in minutes</h2>
        <div className="steps-grid">
          <div className="step"><div className="step-num">1</div><div className="step-title">Create your garage</div></div>
          <div className="step"><div className="step-num">2</div><div className="step-title">Add customers and vehicles</div></div>
          <div className="step"><div className="step-num">3</div><div className="step-title">Manage jobs and billing</div></div>
        </div>
      </section>

      <div className="plans-wrapper" id="pricing">
        <div className="plans-inner">
          <div className="plans-header">
            <div className="section-label" style={{ textAlign: 'center' }}>Pricing</div>
            <h2 className="section-title" style={{ textAlign: 'center' }}>Simple, transparent pricing</h2>
            <p className="plans-sub">India · INR · prices exclude GST · 14-day Professional trial</p>
          </div>
          <div className="pricing-grid">
            <article className="pricing-card">
              <div className="pricing-kicker">Small garages</div>
              <h3>Starter</h3>
              <div className="pricing-amount">₹799<span>/month</span></div>
              <p>₹7,990/year · Save ₹1,598</p>
              <ul>
                <li>1 branch · 3 users</li>
                <li>Unlimited customers and vehicles</li>
                <li>Job cards, estimates, GST invoices</li>
                <li>Basic inventory and reports</li>
              </ul>
              <Link to="/signup" className="btn-hero-outline">Start free trial</Link>
            </article>
            <article className="pricing-card featured">
              <div className="pricing-kicker">Recommended</div>
              <h3>Professional</h3>
              <div className="pricing-amount">₹1,499<span>/month</span></div>
              <p>₹14,990/year · Save ₹2,998</p>
              <ul>
                <li>1 branch · 10 users</li>
                <li>Everything in Starter</li>
                <li>Advanced inventory, reminders, reports</li>
                <li>Purchase orders, insurance, mechanics</li>
              </ul>
              <Link to="/signup" className="btn-hero">Start 14-day trial</Link>
            </article>
            <article className="pricing-card">
              <div className="pricing-kicker">Medium workshops</div>
              <h3>Business</h3>
              <div className="pricing-amount">₹2,999<span>/month</span></div>
              <p>₹29,990/year · Save ₹5,998</p>
              <ul>
                <li>Up to 3 branches · 25 users</li>
                <li>Everything in Professional</li>
                <li>Multi-branch dashboard</li>
                <li>Priority onboarding and support</li>
              </ul>
              <Link to="/signup" className="btn-hero-outline">Start free trial</Link>
            </article>
          </div>
          <p className="plans-note">Enterprise is custom priced for 5+ branches, garage chains, and integrations. All prices are before applicable GST.</p>
        </div>
      </div>

      <section className="cta-strip">
        <div className="cta-glow" />
        <h2 className="cta-title">Ready to modernise your garage?</h2>
        <p className="cta-sub">Join workshops across India using AutoCare to run faster, smarter operations every day.</p>
        <div className="cta-actions">
          <Link to="/signup" className="btn-hero">Create free account →</Link>
          <Link to="/login" className="btn-hero-outline">Sign in →</Link>
        </div>
      </section>

      <footer>
        <div className="footer-inner">
          <div>
            <a className="footer-brand" href="#top">
              <img src="/logo-full.png" alt="AutoCare" className="brand-wordmark" />
            </a>
            <p className="footer-tagline">Modern garage management software built for Indian workshops.</p>
          </div>
          <div className="footer-bottom">
            <span>© 2026 AutoCare. All rights reserved.</span>
            <span>Built for modern garages</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
