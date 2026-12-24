import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { organizations } from '../api/client';
import { setOnboardingCompleted } from '../utils/onboardingStatus';

type FormState = {
  garageName: string;
  ownerName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
};

const INITIAL_FORM: FormState = {
  garageName: '',
  ownerName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
};

export default function SignupGarage() {
  const { registerGarage, refreshSubscription } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [onboarding, setOnboarding] = useState({
    garageName: '',
    phone: '',
    gstin: '',
    address: '',
  });
  const [step, setStep] = useState<'signup' | 'onboarding'>('signup');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = useMemo(() => {
    return Object.values(form).every((v) => v.trim().length > 0);
  }, [form]);

  const updateField = (key: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const garageName = form.garageName.trim();
    const ownerName = form.ownerName.trim();
    const email = form.email.trim();
    const phone = form.phone.trim();

    if (garageName.length < 2) {
      setError('Please enter a valid garage name.');
      return;
    }
    if (ownerName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (phone.length < 6) {
      setError('Please enter a valid phone number.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await registerGarage({
        garageName,
        ownerName,
        email,
        phone,
        password: form.password,
      });
      setOnboarding({
        garageName,
        phone,
        gstin: '',
        address: '',
      });
      setStep('onboarding');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleFinishOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await organizations.updateSettings({
        name: onboarding.garageName.trim() || undefined,
        phone: onboarding.phone.trim() || null,
        gstin: onboarding.gstin.trim() || null,
        address: onboarding.address.trim() || null,
        settings: { onboardingCompleted: true },
      });
      setOnboardingCompleted(true);
      await refreshSubscription();
      navigate('/app/dashboard', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save garage details. You can still update these in Settings.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-left">
        <div className="login-left-bg" />
        <div className="login-left-content">
          <div className="login-left-badge">
            <span>🚀</span>
            Start AutoCare
          </div>
          <h2 className="login-left-heading">
            Launch your garage
            <br />
            <span>in a few minutes.</span>
          </h2>
          <p className="login-left-desc">
            Create your garage workspace, invite your team, and manage jobs,
            estimates, billing, and inventory from day one.
          </p>
          <div className="login-left-features">
            {[
              'Create your garage account instantly',
              'Secure admin access for your owner profile',
              'Set up customers, jobs, and billing in one place',
              'Built for modern multi-user service workshops',
            ].map((f) => (
              <div key={f} className="login-left-feature">
                <div className="login-left-feature-dot" />
                {f}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="login-right">
        <div className="login-card">
          <div className="login-header">
            <div className="login-brand">
              <img src="/logo-full.png" alt="AutoCare" className="brand-wordmark" />
            </div>
            <h1 className="login-title">
              {step === 'signup' ? 'Create your garage account' : 'Welcome to AutoCare'}
            </h1>
            <p className="login-subtitle">
              {step === 'signup'
                ? 'Set up your workspace and start today'
                : 'Add your garage details, then choose a subscription to open the portal'}
            </p>
          </div>

          {step === 'signup' ? (
            <form onSubmit={handleSubmit} className="login-form">
              <div className="form-group" style={{ marginBottom: 14 }}>
                <label htmlFor="garageName">Garage name</label>
                <input
                  id="garageName"
                  type="text"
                  className="form-control"
                  placeholder="A-One Auto Service"
                  value={form.garageName}
                  onChange={(e) => updateField('garageName', e.target.value)}
                  disabled={loading}
                  autoFocus
                />
              </div>

              <div className="form-group" style={{ marginBottom: 14 }}>
                <label htmlFor="ownerName">Owner / admin name</label>
                <input
                  id="ownerName"
                  type="text"
                  className="form-control"
                  placeholder="Ravi Kumar"
                  value={form.ownerName}
                  onChange={(e) => updateField('ownerName', e.target.value)}
                  disabled={loading}
                />
              </div>

              <div className="form-group" style={{ marginBottom: 14 }}>
                <label htmlFor="email">Email address</label>
                <input
                  id="email"
                  type="email"
                  className="form-control"
                  placeholder="owner@garage.com"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  disabled={loading}
                  autoComplete="email"
                />
              </div>

              <div className="form-group" style={{ marginBottom: 14 }}>
                <label htmlFor="phone">Phone number</label>
                <input
                  id="phone"
                  type="tel"
                  className="form-control"
                  placeholder="+91 98765 43210"
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  disabled={loading}
                  autoComplete="tel"
                />
              </div>

              <div className="form-group" style={{ marginBottom: 14 }}>
                <label htmlFor="password">Password</label>
                <input
                  id="password"
                  type="password"
                  className="form-control"
                  placeholder="Minimum 8 characters"
                  value={form.password}
                  onChange={(e) => updateField('password', e.target.value)}
                  disabled={loading}
                  autoComplete="new-password"
                />
              </div>

              <div className="form-group" style={{ marginBottom: 20 }}>
                <label htmlFor="confirmPassword">Confirm password</label>
                <input
                  id="confirmPassword"
                  type="password"
                  className="form-control"
                  placeholder="Re-enter password"
                  value={form.confirmPassword}
                  onChange={(e) => updateField('confirmPassword', e.target.value)}
                  disabled={loading}
                  autoComplete="new-password"
                />
              </div>

              {error && <div className="login-error">{error}</div>}

              <button type="submit" className="login-btn" disabled={loading || !canSubmit}>
                {loading ? 'Creating workspace…' : 'Create garage account →'}
              </button>

              <p className="auth-switch-text">
                Already have an account? <Link to="/login">Sign in</Link>
              </p>
            </form>
          ) : (
            <form onSubmit={handleFinishOnboarding} className="login-form">
              <div className="onboarding-success-badge">Account created successfully</div>
              <div className="form-group" style={{ marginBottom: 12 }}>
                <label htmlFor="onboardingGarageName">Garage name</label>
                <input
                  id="onboardingGarageName"
                  type="text"
                  className="form-control"
                  value={onboarding.garageName}
                  onChange={(e) =>
                    setOnboarding((prev) => ({ ...prev, garageName: e.target.value }))
                  }
                  disabled={loading}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 12 }}>
                <label htmlFor="onboardingPhone">Garage phone</label>
                <input
                  id="onboardingPhone"
                  type="tel"
                  className="form-control"
                  value={onboarding.phone}
                  onChange={(e) =>
                    setOnboarding((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  disabled={loading}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 12 }}>
                <label htmlFor="onboardingGstin">GSTIN (optional)</label>
                <input
                  id="onboardingGstin"
                  type="text"
                  className="form-control"
                  placeholder="22AAAAA0000A1Z5"
                  value={onboarding.gstin}
                  onChange={(e) =>
                    setOnboarding((prev) => ({ ...prev, gstin: e.target.value.toUpperCase() }))
                  }
                  disabled={loading}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 18 }}>
                <label htmlFor="onboardingAddress">Garage address (optional)</label>
                <textarea
                  id="onboardingAddress"
                  className="form-control"
                  rows={3}
                  placeholder="Workshop address"
                  value={onboarding.address}
                  onChange={(e) =>
                    setOnboarding((prev) => ({ ...prev, address: e.target.value }))
                  }
                  disabled={loading}
                />
              </div>
              {error && <div className="login-error">{error}</div>}
              <button type="submit" className="login-btn" disabled={loading}>
                {loading ? 'Saving details…' : 'Save details and choose a plan →'}
              </button>
              <button
                type="button"
                className="login-btn login-btn-secondary"
                onClick={() => navigate('/app/subscription', { replace: true })}
                disabled={loading}
              >
                Skip for now
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
