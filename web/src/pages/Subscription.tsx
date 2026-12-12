import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { subscriptions as subscriptionsApi } from '../api/client';
import type { SubscriptionPlanDto } from '../api/client';
import { useAuth } from '../context/AuthContext';

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Subscription() {
  const { user, subscription, refreshSubscription } = useAuth();
  const navigate = useNavigate();
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    subscriptionsApi.plans()
      .then((res) => {
        setPlans(res.plans);
        setSelected((current) => current || subscription?.subscription?.plan.code || res.plans[1]?.code || res.plans[0]?.code || '');
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load plans'))
      .finally(() => setLoading(false));
  }, [subscription?.subscription?.plan.code]);

  const activate = async () => {
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      await subscriptionsApi.activate(selected);
      await refreshSubscription();
      navigate('/app/dashboard', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the subscription');
    } finally {
      setSaving(false);
    }
  };

  const current = subscription?.subscription;

  return (
    <>
      <div className="page-header">
        <div className="page-header-inner">
          <div>
            <h1 className="page-title">Subscription</h1>
            <p className="page-subtitle">A valid plan is required before this garage can use the portal.</p>
          </div>
        </div>
      </div>
      <div className="page-content">
        {current?.active ? (
          <div className="alert alert-success">
            <div className="alert-icon">✅</div>
            <div className="alert-body">
              <div className="alert-title">{current.plan.name} is active</div>
              Access runs until {formatDate(current.endsAt)}.
            </div>
          </div>
        ) : (
          <div className="alert alert-warning">
            <div className="alert-icon">🔒</div>
            <div className="alert-body">
              <div className="alert-title">Portal locked</div>
              {subscription?.reason ?? 'Choose a plan to open jobs, billing, and the rest of the workshop.'}
            </div>
          </div>
        )}

        {error && (
          <div className="alert alert-danger">
            <div className="alert-icon">⚠️</div>
            <div className="alert-body">{error}</div>
          </div>
        )}

        {loading ? (
          <div className="loading"><div className="spinner" /></div>
        ) : (
          <>
            <div className="plan-grid">
              {plans.map((plan) => {
                const on = selected === plan.code;
                return (
                  <button
                    key={plan.code}
                    type="button"
                    className={`plan-card ${on ? 'on' : ''}`}
                    onClick={() => setSelected(plan.code)}
                    disabled={!isAdmin}
                  >
                    <div className="plan-name">{plan.name}</div>
                    <div className="plan-price">{formatInr(plan.priceInr)}<span> / {plan.durationDays} days</span></div>
                    <p className="plan-desc">{plan.description}</p>
                    <div className="plan-meta">{plan.maxUsers == null ? 'Unlimited users' : `Up to ${plan.maxUsers} users`}</div>
                    {current?.plan.code === plan.code && current.active ? <div className="plan-current">Current plan</div> : null}
                  </button>
                );
              })}
            </div>
            {isAdmin ? (
              <button type="button" className="btn btn-primary" onClick={activate} disabled={saving || !selected}>
                {saving ? 'Opening portal…' : current?.active ? 'Switch plan and renew access' : 'Confirm plan and open portal'}
              </button>
            ) : (
              <p style={{ color: 'var(--text-muted)' }}>Ask a garage admin to choose a plan. Staff cannot change the subscription.</p>
            )}
          </>
        )}
      </div>
    </>
  );
}
