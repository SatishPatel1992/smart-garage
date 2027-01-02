import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import JobList from './pages/Jobs/JobList';
import JobDetail from './pages/Jobs/JobDetail';
import CreateJob from './pages/Jobs/CreateJob';
import Billing from './pages/Billing';
import CustomerList from './pages/Customers/CustomerList';
import CustomerProfile from './pages/Customers/CustomerProfile';
import AddCustomer from './pages/Customers/AddCustomer';
import Estimates from './pages/Estimates';
import Inventory from './pages/Inventory';
import Procurement from './pages/Procurement';
import Payments from './pages/Payments';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Profile from './pages/Profile';
import Users from './pages/Users';
import CreditNotes from './pages/CreditNotes';
import Communications from './pages/Communications';
import ServiceReminders from './pages/ServiceReminders';
import VehicleMakes from './pages/VehicleMakes';
import InsuranceCompanies from './pages/InsuranceCompanies';
import PublicEstimate from './pages/PublicEstimate';
import PublicInvoice from './pages/PublicInvoice';
import SignupGarage from './pages/SignupGarage';
import Subscription from './pages/Subscription';
import Landing from './pages/Landing';
import Pricing from './pages/Pricing';
import Features from './pages/Features';
import PrivacyPolicy from './pages/PrivacyPolicy';
import Branches from './pages/Branches';
import { me as meApi, subscriptions as subscriptionsApi } from './api/client';
import { getOnboardingCompleted, setOnboardingCompleted } from './utils/onboardingStatus';

/** Static hosts (Render, Vercel, etc.) do not run the Vite /api proxy; without VITE_API_URL, fetch hits the wrong origin and often returns 200 with an empty body. */
function MissingApiUrlConfig() {
  return (
    <div className="page-content" style={{ maxWidth: 560, margin: '8vh auto' }}>
      <div className="card">
        <h1 className="page-title" style={{ fontSize: '1.25rem', marginBottom: 12 }}>
          API URL not configured
        </h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.5 }}>
          This production build has no <code style={{ fontSize: '0.9em' }}>VITE_API_URL</code>. Requests were
          going to this site&apos;s <code style={{ fontSize: '0.9em' }}>/api/…</code> path, which is not your
          Express backend — you may see HTTP 200 with an empty response.
        </p>
        <p style={{ marginBottom: 12, lineHeight: 1.5 }}>
          <strong>Render (static site):</strong> Environment → add{' '}
          <code style={{ fontSize: '0.9em' }}>VITE_API_URL</code> = your <strong>Node</strong> service URL (e.g.{' '}
          <code style={{ fontSize: '0.9em' }}>https://your-api.onrender.com</code>), no trailing slash. Trigger a
          new deploy (Clear build cache if needed).
        </p>
        <p style={{ lineHeight: 1.5 }}>
          <strong>Backend:</strong> set <code style={{ fontSize: '0.9em' }}>CORS_ORIGINS</code> to include this
          frontend URL.
        </p>
      </div>
    </div>
  );
}

function RedirectKeepSearch({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={`${to}${search}${hash}`} replace />;
}

export default function App() {
  const apiUrl = import.meta.env.VITE_API_URL;
  if (import.meta.env.PROD && (!apiUrl || !String(apiUrl).trim())) {
    return <MissingApiUrlConfig />;
  }

  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/pricing" element={<Pricing />} />
      <Route path="/features" element={<Features />} />
      <Route path="/privacy-policy" element={<PrivacyPolicy />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<SignupGarage />} />
      <Route path="/public/estimate/:estimateId" element={<PublicEstimate />} />
      <Route path="/public/invoice/:invoiceId" element={<PublicInvoice />} />
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<HomeRedirect />} />
        <Route path="subscription" element={<ProtectedRoute><Subscription /></ProtectedRoute>} />
        <Route path="dashboard" element={<ProtectedRoute section="dashboard"><Dashboard /></ProtectedRoute>} />
        <Route path="jobs" element={<ProtectedRoute section="jobs"><JobList /></ProtectedRoute>} />
        <Route path="jobs/new" element={<ProtectedRoute section="jobs"><CreateJob /></ProtectedRoute>} />
        <Route path="jobs/:jobId" element={<ProtectedRoute section="jobs"><JobDetail /></ProtectedRoute>} />
        <Route path="billing" element={<ProtectedRoute section="billing"><Billing /></ProtectedRoute>} />
        <Route path="customers" element={<ProtectedRoute section="customers"><CustomerList /></ProtectedRoute>} />
        <Route path="customers/new" element={<ProtectedRoute section="customers"><AddCustomer /></ProtectedRoute>} />
        <Route path="customers/:customerId" element={<ProtectedRoute section="customers"><CustomerProfile /></ProtectedRoute>} />
        <Route path="estimates" element={<ProtectedRoute section="estimates"><Estimates /></ProtectedRoute>} />
        <Route path="inventory" element={<ProtectedRoute section="inventory"><Inventory /></ProtectedRoute>} />
        <Route path="procurement" element={<ProtectedRoute section="procurement"><Procurement /></ProtectedRoute>} />
        <Route path="payments" element={<ProtectedRoute section="payments"><Payments /></ProtectedRoute>} />
        <Route path="credit-notes" element={<ProtectedRoute section="creditNotes"><CreditNotes /></ProtectedRoute>} />
        <Route path="reports" element={<ProtectedRoute section="reports"><Reports /></ProtectedRoute>} />
        <Route path="communications" element={<ProtectedRoute section="communications"><Communications /></ProtectedRoute>} />
        <Route path="service-reminders" element={<ProtectedRoute section="serviceReminders"><ServiceReminders /></ProtectedRoute>} />
        <Route path="settings" element={<ProtectedRoute section="settings"><Settings /></ProtectedRoute>} />
        <Route path="profile" element={<ProtectedRoute section="profile"><Profile /></ProtectedRoute>} />
        <Route path="users" element={<ProtectedRoute section="users"><Users /></ProtectedRoute>} />
        <Route path="vehicle-makes" element={<ProtectedRoute section="vehicleMakes"><VehicleMakes /></ProtectedRoute>} />
        <Route path="insurance" element={<ProtectedRoute section="insurance"><InsuranceCompanies /></ProtectedRoute>} />
        <Route path="branches" element={<ProtectedRoute section="branches"><Branches /></ProtectedRoute>} />
      </Route>
      <Route path="/jobs" element={<RedirectKeepSearch to="/app/jobs" />} />
      <Route path="/jobs/new" element={<Navigate to="/app/jobs/new" replace />} />
      <Route path="/billing" element={<Navigate to="/app/billing" replace />} />
      <Route path="/customers" element={<Navigate to="/app/customers" replace />} />
      <Route path="/customers/new" element={<Navigate to="/app/customers/new" replace />} />
      <Route path="/estimates" element={<Navigate to="/app/estimates" replace />} />
      <Route path="/inventory" element={<Navigate to="/app/inventory" replace />} />
      <Route path="/procurement" element={<Navigate to="/app/procurement" replace />} />
      <Route path="/payments" element={<Navigate to="/app/payments" replace />} />
      <Route path="/credit-notes" element={<Navigate to="/app/credit-notes" replace />} />
      <Route path="/reports" element={<Navigate to="/app/reports" replace />} />
      <Route path="/communications" element={<Navigate to="/app/communications" replace />} />
      <Route path="/service-reminders" element={<Navigate to="/app/service-reminders" replace />} />
      <Route path="/settings" element={<Navigate to="/app/settings" replace />} />
      <Route path="/profile" element={<Navigate to="/app/profile" replace />} />
      <Route path="/users" element={<Navigate to="/app/users" replace />} />
      <Route path="/vehicle-makes" element={<Navigate to="/app/vehicle-makes" replace />} />
      <Route path="/insurance" element={<Navigate to="/app/insurance" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function HomeRedirect() {
  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState<'dashboard' | 'settings' | 'subscription'>('dashboard');

  useEffect(() => {
    if (getOnboardingCompleted()) {
      setTarget('dashboard');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    Promise.all([meApi.get(), subscriptionsApi.current()])
      .then(([res, access]) => {
        if (cancelled) return;
        const onboardingDone = res.organization?.settings?.onboardingCompleted === true;
        setOnboardingCompleted(onboardingDone);
        if (!onboardingDone) setTarget('settings');
        else if (!access.canUse && !access.active) setTarget('subscription');
        else setTarget('dashboard');
      })
      .catch(() => {
        if (cancelled) return;
        setTarget('dashboard');
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="loading" style={{ minHeight: '45vh' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (target === 'subscription') {
    return <Navigate to="/app/subscription" replace />;
  }
  if (target === 'settings') {
    return <Navigate to="/app/settings" replace />;
  }
  return <Navigate to="/app/dashboard" replace />;
}
