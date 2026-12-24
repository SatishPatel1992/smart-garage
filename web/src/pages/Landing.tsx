import { useState } from 'react';
import { Link } from 'react-router-dom';
import MarketingLayout from '../components/marketing/MarketingLayout';

const PROBLEMS = [
  { title: 'Keep every job on track', text: 'Replace paper job cards with a live workshop board for pending, in-progress, and delivered vehicles.' },
  { title: 'Bill faster with GST invoices', text: 'Turn estimates into tax invoices, track payments, and keep customer history ready for the next visit.' },
  { title: 'Stop spare-part leakage', text: 'See stock, issue parts to jobs, and raise purchase orders before the shelf runs empty.' },
  { title: 'Bring customers back', text: 'Service reminders and complete vehicle history help advisors follow up at the right time.' },
  { title: 'Give every role a clear view', text: 'Admins, advisors, mechanics, and accounts staff work from the same garage records.' },
  { title: 'Grow beyond one branch', text: 'Professional supports up to 3 branches. Business supports 5, and Enterprise supports up to 10.' },
];

const FEATURES = [
  { title: 'Smart job cards', text: 'Capture the vehicle, complaints, parts, labour, and status from intake to delivery.' },
  { title: 'Estimates and approvals', text: 'Share GST-ready estimates and keep a clear record of what the customer approved.' },
  { title: 'Inventory and procurement', text: 'Track parts, vendors, purchase orders, and low-stock alerts from one catalogue.' },
  { title: 'Reports that owners can use', text: 'See jobs, billing, collections, and workshop load without exporting spreadsheets.' },
  { title: 'Works on web and mobile apps', text: 'Run the front desk on the web and keep the workshop moving from the Android and iOS apps.' },
  { title: 'Secure garage workspace', text: 'Each garage gets its own organisation, users, and subscription-controlled access.' },
];

const FAQS = [
  { q: 'What is AutoCare?', a: 'AutoCare is garage management software for Indian workshops. It covers job cards, customers, vehicles, estimates, GST invoices, payments, inventory, and reports.' },
  { q: 'How does the 14-day trial work?', a: 'After you create your garage and complete onboarding, AutoCare starts a 14-day Professional trial. No payment method is required upfront.' },
  { q: 'What happens if the trial ends?', a: 'You get a 7-day grace period, then the garage stays in read-only mode. Customer, vehicle, job card, and invoice data is preserved so you can subscribe and continue.' },
  { q: 'Are the listed prices inclusive of GST?', a: 'No. Starter, Professional, and Business prices are in INR and exclude GST. Annual billing gives 1 month free compared with paying monthly.' },
  { q: 'Can I use AutoCare on mobile apps?', a: 'Yes. AutoCare works on the web and on the Android and iOS apps. Existing subscribers can sign in on the mobile apps. New subscriptions are purchased on the AutoCare website.' },
  { q: 'Which plan should a small garage choose?', a: 'Starter is for small garages with 1 branch and 3 users. Professional is the recommended plan and supports up to 3 branches. Business supports 5 branches, and Enterprise supports up to 10.' },
];

export default function Landing() {
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <MarketingLayout>
      <section className="hero-split">
        <div className="hero-copy">
          <p className="hero-kicker">Built for Indian garages and workshops</p>
          <h1>Smart garage management software</h1>
          <p className="hero-lead">for modern workshops</p>
          <p className="hero-text">
            Run job cards, estimates, GST invoices, inventory, and customer history from one AutoCare workspace.
            Start with a 14-day Professional trial.
          </p>
          <div className="hero-actions">
            <Link to="/signup" className="site-cta large">Start 14-day trial</Link>
            <Link to="/pricing" className="site-cta-outline">View pricing</Link>
          </div>
          <div className="hero-pills">
            <span>GST-ready billing</span>
            <span>Web + Android + iOS</span>
            <span>Unlimited job cards</span>
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-photo">
            <div className="hero-dash">
              <div className="hero-dash-top">
                <strong>Today’s workshop</strong>
                <span>AutoCare dashboard</span>
              </div>
              <div className="hero-dash-stats">
                <div><b>12</b><span>Open jobs</span></div>
                <div><b>5</b><span>In progress</span></div>
                <div><b>4</b><span>Ready</span></div>
              </div>
              <div className="hero-dash-list">
                <div><em>JC-2041</em> Swift · Periodic service</div>
                <div><em>JC-2042</em> Creta · Brake inspection</div>
                <div><em>JC-2043</em> Innova · Insurance job</div>
              </div>
            </div>
          </div>
          <div className="float-card card-a">Smart job cards</div>
          <div className="float-card card-b">GST invoices</div>
          <div className="float-card card-c">Workshop reports</div>
        </div>
      </section>

      <section className="stats-band">
        <div>
          <h2>One workshop system for the full repair journey</h2>
          <p>From vehicle intake to invoice, AutoCare keeps the front desk, workshop floor, and accounts team on the same record.</p>
        </div>
        <div className="stats-grid">
          <div><strong>14 days</strong><span>Professional trial</span></div>
          <div><strong>GST</strong><span>Estimates and invoices</span></div>
          <div><strong>Unlimited</strong><span>Customers and vehicles</span></div>
          <div><strong>3 plans</strong><span>Starter to Business</span></div>
        </div>
      </section>

      <section className="section-block" id="problems">
        <div className="section-head">
          <h2>Key problems we solve</h2>
          <p>Garages lose time when job cards, parts, billing, and follow-ups live in different notebooks. AutoCare brings those daily jobs into one system built for Indian workshops.</p>
        </div>
        <div className="problem-grid">
          {PROBLEMS.map((item) => (
            <article key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section-block muted" id="why-autocare">
        <div className="section-head">
          <h2>Why workshops choose AutoCare</h2>
          <p>The product is designed around the way Indian garages already work: job cards, GST billing, parts, and customer history.</p>
        </div>
        <div className="feature-grid">
          {FEATURES.map((item) => (
            <article key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section-block">
        <div className="section-head">
          <h2>Simple pricing for growing workshops</h2>
          <p>Start on Professional for 14 days, then choose Starter, Professional, or Business. All prices exclude GST.</p>
        </div>
        <div className="home-price-row">
          <article>
            <span>Starter</span>
            <strong>₹999</strong>
            <p>/month · 1 branch · 3 users</p>
          </article>
          <article className="featured">
            <span>Professional</span>
            <strong>₹1,499</strong>
            <p>/month · 3 branches · 10 users</p>
          </article>
          <article>
            <span>Business</span>
            <strong>₹2,999</strong>
            <p>/month · 5 branches · 25 users</p>
          </article>
        </div>
        <div className="center-actions">
          <Link to="/pricing" className="site-cta">See full pricing</Link>
        </div>
      </section>

      <section className="section-block muted" id="faq">
        <div className="section-head">
          <h2>Frequently asked questions</h2>
        </div>
        <div className="faq-list">
          {FAQS.map((item, index) => (
            <div key={item.q} className={`faq-item ${openFaq === index ? 'open' : ''}`}>
              <button type="button" onClick={() => setOpenFaq(openFaq === index ? -1 : index)}>
                {item.q}
              </button>
              {openFaq === index ? <p>{item.a}</p> : null}
            </div>
          ))}
        </div>
      </section>

      <section className="trial-band">
        <h2>Manage your workshop with AutoCare</h2>
        <p>Create your garage, complete onboarding, and use the Professional plan free for 14 days.</p>
        <Link to="/signup" className="site-cta large">Create free account</Link>
      </section>
    </MarketingLayout>
  );
}
