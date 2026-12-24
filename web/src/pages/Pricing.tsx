import { useState } from 'react';
import { Link } from 'react-router-dom';
import MarketingLayout from '../components/marketing/MarketingLayout';

type Cycle = 'monthly' | 'annual';

const PLANS = [
  {
    code: 'starter',
    name: 'Starter',
    audience: 'Best for small garages going digital',
    monthly: 999,
    annual: 10989,
    save: 999,
    featured: false,
    features: [
      '1 branch and 3 users',
      'Unlimited customers and vehicles',
      'Job cards and service history',
      'Estimates and GST invoices',
      'Payment tracking',
      'Basic inventory',
      'Basic reports',
      'Web and mobile apps',
      'Standard support',
    ],
  },
  {
    code: 'professional',
    name: 'Professional',
    audience: 'Best for growing garages and workshops',
    monthly: 1499,
    annual: 16489,
    save: 1499,
    featured: true,
    features: [
      'Up to 3 branches and 10 users',
      'Everything in Starter',
      'Advanced inventory',
      'Purchase orders and vendors',
      'Mechanic and insurance jobs',
      'Expense management',
      'Advanced reports',
      'Service reminders',
      'Priority support',
    ],
  },
  {
    code: 'business',
    name: 'Business',
    audience: 'Best for medium workshops with more than one branch',
    monthly: 2999,
    annual: 32989,
    save: 2999,
    featured: false,
    features: [
      'Up to 5 branches',
      '25 users across branches',
      'Everything in Professional',
      'Multi-branch dashboard',
      'Branch-wise inventory',
      'Consolidated reports',
      'Advanced roles and permissions',
      'Priority onboarding and support',
    ],
  },
];

const COMPARE = [
  ['Branches', '1', '3', '5'],
  ['Users', '3', '10', '25'],
  ['Customers, vehicles, job cards', 'Unlimited', 'Unlimited', 'Unlimited'],
  ['Estimates and GST invoices', 'Yes', 'Yes', 'Yes'],
  ['Inventory', 'Basic', 'Advanced', 'Advanced'],
  ['Purchase orders and vendors', 'Basic', 'Advanced', 'Advanced'],
  ['Service reminders', 'Basic', 'Advanced', 'Advanced'],
  ['Reports', 'Basic', 'Advanced', 'Advanced'],
  ['Multi-branch dashboard', 'No', 'Yes', 'Yes'],
  ['Web and mobile apps', 'Yes', 'Yes', 'Yes'],
];

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export default function Pricing() {
  const [cycle, setCycle] = useState<Cycle>('monthly');

  return (
    <MarketingLayout>
      <section className="pricing-hero">
        <h1>Find the right package for your garage</h1>
        <p>India pricing in INR. All amounts exclude GST. Every new garage starts with a 14-day Professional trial.</p>
        <div className="cycle-switch">
          <button type="button" className={cycle === 'monthly' ? 'on' : ''} onClick={() => setCycle('monthly')}>Monthly</button>
          <button type="button" className={cycle === 'annual' ? 'on' : ''} onClick={() => setCycle('annual')}>Annual · 1 month free</button>
        </div>
      </section>

      <section className="pricing-cards">
        {PLANS.map((plan) => (
          <article key={plan.code} className={plan.featured ? 'featured' : ''}>
            {plan.featured ? <div className="recommended">Recommended</div> : null}
            <h2>{plan.name}</h2>
            <p className="audience">{plan.audience}</p>
            <div className="price">
              {formatInr(cycle === 'annual' ? plan.annual : plan.monthly)}
              <span>/{cycle === 'annual' ? 'year' : 'month'}</span>
            </div>
            <p className="save-line">
              {cycle === 'annual'
                ? `${formatInr(plan.monthly)}/month billed annually · Save ${formatInr(plan.save)}`
                : `${formatInr(plan.annual)}/year · Save ${formatInr(plan.save)}`}
            </p>
            <ul>
              {plan.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
            <Link to="/signup" className={plan.featured ? 'site-cta' : 'site-cta-outline'}>
              Start 14-day trial
            </Link>
          </article>
        ))}
      </section>

      <section className="section-block">
        <div className="enterprise-card">
          <div>
            <h2>Enterprise</h2>
            <p>Custom pricing for up to 10 branches, larger garage chains, and customised integrations.</p>
          </div>
          <a href="mailto:support@sptechsolution.com" className="site-cta">Talk to us</a>
        </div>
      </section>

      <section className="section-block muted">
        <div className="section-head">
          <h2>Compare plans</h2>
          <p>Essential garage records stay unlimited. Plans differ by users, branches, and advanced workshop tools.</p>
        </div>
        <div className="compare-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th>Feature</th>
                <th>Starter</th>
                <th>Professional</th>
                <th>Business</th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map((row) => (
                <tr key={row[0]}>
                  {row.map((cell) => <td key={cell}>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="gst-note">All prices are before applicable GST. WhatsApp and SMS usage, extra branches, and data migration are billed separately.</p>
      </section>
    </MarketingLayout>
  );
}
