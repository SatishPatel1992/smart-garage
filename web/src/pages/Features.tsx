import { Link } from 'react-router-dom';
import MarketingLayout from '../components/marketing/MarketingLayout';

const MODULES = [
  { title: 'Job cards and service history', text: 'Open a job, assign work, track status, and keep a complete vehicle history for the next visit.', plan: 'All plans' },
  { title: 'Estimates and GST invoices', text: 'Prepare estimates, convert approved work into tax invoices, and record payments against the job.', plan: 'All plans' },
  { title: 'Customers and vehicles', text: 'Store unlimited customers and vehicles with contact details, GSTIN, and past visits.', plan: 'All plans' },
  { title: 'Inventory', text: 'Starter includes basic parts tracking. Professional and Business add advanced inventory controls.', plan: 'Basic on Starter' },
  { title: 'Purchase orders and vendors', text: 'Raise purchase orders, receive parts, and keep supplier records tied to workshop demand.', plan: 'Professional and Business' },
  { title: 'Service reminders', text: 'Follow up on due services so advisors can bring vehicles back without relying on memory.', plan: 'Professional and Business' },
  { title: 'Insurance jobs', text: 'Track insurer details and keep insurance repair jobs separate from regular customer work.', plan: 'Professional and Business' },
  { title: 'Reports', text: 'Starter includes basic reports. Professional and Business unlock advanced workshop reporting.', plan: 'Advanced on Professional' },
  { title: 'Multi-branch monitoring', text: 'Professional supports up to 3 branches, Business up to 5, and Enterprise up to 10. Jobs and stock stay with the selected workshop.', plan: 'Professional and above' },
  { title: 'Web and mobile apps', text: 'Run AutoCare on the web and on the Android and iOS apps so the front desk and workshop stay on the same records.', plan: 'All plans' },
];

export default function Features() {
  return (
    <MarketingLayout>
      <section className="page-hero">
        <p className="hero-kicker">Repair solutions</p>
        <h1>Everything a workshop needs after the vehicle arrives</h1>
        <p>AutoCare covers the daily garage workflow: intake, estimate, repair, parts, invoice, and follow-up.</p>
      </section>
      <section className="section-block">
        <div className="feature-grid">
          {MODULES.map((item) => (
            <article key={item.title}>
              <span className="plan-chip">{item.plan}</span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
        <div className="center-actions">
          <Link to="/pricing" className="site-cta-outline">Compare plans</Link>
          <Link to="/signup" className="site-cta">Start 14-day trial</Link>
        </div>
      </section>
    </MarketingLayout>
  );
}
