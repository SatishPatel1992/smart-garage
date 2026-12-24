import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { subscriptions as subscriptionsApi } from '../api/client';
import type { SubscriptionInvoiceDto, SubscriptionPlanDto } from '../api/client';
import { useAuth } from '../context/AuthContext';

type BillingCycle = 'monthly' | 'annual';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function formatPaise(paise: number): string {
  return formatInr(paise / 100);
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load Razorpay checkout.'));
    document.body.appendChild(script);
  });
}

export default function Subscription() {
  const { user, subscription, refreshSubscription } = useAuth();
  const navigate = useNavigate();
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [invoices, setInvoices] = useState<SubscriptionInvoiceDto[]>([]);
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);
  const [manualActivation, setManualActivation] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isAdmin = user?.role === 'admin';
  const current = subscription?.subscription;
  const usage = subscription?.usage;

  useEffect(() => {
    Promise.all([subscriptionsApi.plans(), subscriptionsApi.invoices().catch(() => ({ invoices: [] }))])
      .then(([res, invoiceRes]) => {
        setPlans(res.plans);
        setRazorpayEnabled(res.razorpayEnabled);
        setManualActivation(res.manualActivation);
        setInvoices(invoiceRes.invoices);
        setSelected((value) => value || current?.plan.code || res.plans.find((plan) => plan.recommended)?.code || res.plans[0]?.code || '');
        if (current?.billingCycle === 'annual' || current?.billingCycle === 'monthly') {
          setCycle(current.billingCycle);
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load plans'))
      .finally(() => setLoading(false));
  }, [current?.plan.code, current?.billingCycle]);

  const selectedPlan = useMemo(() => plans.find((plan) => plan.code === selected) ?? null, [plans, selected]);

  const pay = async () => {
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      if (razorpayEnabled) {
        const checkout = await subscriptionsApi.checkout(selected, cycle);
        await loadRazorpay();
        await new Promise<void>((resolve, reject) => {
          const razorpay = new window.Razorpay!({
            key: checkout.keyId,
            amount: checkout.amountPaise,
            currency: checkout.currency,
            name: 'AutoCare',
            description: `${selectedPlan?.name ?? selected} ${cycle} subscription`,
            order_id: checkout.orderId,
            handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
              try {
                await subscriptionsApi.verify(response);
                resolve();
              } catch (err) {
                reject(err);
              }
            },
            modal: { ondismiss: () => reject(new Error('Payment was cancelled.')) },
          });
          razorpay.open();
        });
      } else if (manualActivation) {
        await subscriptionsApi.activate(selected, cycle);
      } else {
        throw new Error('Online payment is not configured yet.');
      }
      await refreshSubscription();
      navigate('/app/dashboard', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the subscription');
    } finally {
      setSaving(false);
    }
  };

  const cancel = async () => {
    setSaving(true);
    setError(null);
    try {
      await subscriptionsApi.cancel();
      await refreshSubscription();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not cancel the subscription');
    } finally {
      setSaving(false);
    }
  };

  const statusLabel =
    subscription?.accessMode === 'full' && current?.status === 'trialing'
      ? 'Trial active'
      : subscription?.accessMode === 'grace'
        ? 'Grace period'
        : subscription?.accessMode === 'read_only'
          ? 'Read-only'
          : current?.status === 'active'
            ? 'Active'
            : 'Choose a plan';

  return (
    <>
      <div className="page-header">
        <div className="page-header-inner">
          <div>
            <h1 className="page-title">My Subscription</h1>
            <p className="page-subtitle">India pricing in INR, excluding GST. A 14-day Professional trial starts after onboarding.</p>
          </div>
        </div>
      </div>
      <div className="page-content">
        <div className={`alert ${subscription?.canWrite ? 'alert-success' : 'alert-warning'}`}>
          <div className="alert-icon">{subscription?.canWrite ? '✅' : '🔒'}</div>
          <div className="alert-body">
            <div className="alert-title">{statusLabel}{current ? ` · ${current.plan.name}` : ''}</div>
            {subscription?.reason
              ?? (current
                ? `${current.status === 'trialing' ? 'Trial' : 'Access'} runs until ${formatDate(current.endsAt)}.`
                : 'Complete onboarding to start the trial, then choose a paid plan.')}
            {current?.cancelAtPeriodEnd ? ' Cancellation is scheduled for the end of the current period.' : ''}
          </div>
        </div>

        {error && (
          <div className="alert alert-danger">
            <div className="alert-icon">⚠️</div>
            <div className="alert-body">{error}</div>
          </div>
        )}

        {current && usage && (
          <div className="subscription-usage">
            <div>
              <div className="subscription-kicker">Current plan</div>
              <div className="subscription-plan-name">{current.plan.name}</div>
              <div className="subscription-plan-price">
                {formatInr(current.billingCycle === 'annual' ? current.plan.annualPriceInr : current.plan.monthlyPriceInr)}
                <span> / {current.billingCycle === 'annual' ? 'year' : 'month'}</span>
              </div>
            </div>
            <div className="usage-grid">
              <div><span>Users</span><strong>{usage.users} / {usage.maxUsers ?? 'Unlimited'}</strong></div>
              <div><span>Branches</span><strong>{usage.branches} / {usage.maxBranches}</strong></div>
              <div><span>Customers</span><strong>Unlimited</strong></div>
              <div><span>Vehicles</span><strong>Unlimited</strong></div>
            </div>
          </div>
        )}

        <div className="cycle-toggle">
          <button type="button" className={cycle === 'monthly' ? 'on' : ''} onClick={() => setCycle('monthly')}>Monthly</button>
          <button type="button" className={cycle === 'annual' ? 'on' : ''} onClick={() => setCycle('annual')}>Annual · 1 month free</button>
        </div>

        {loading ? (
          <div className="loading"><div className="spinner" /></div>
        ) : (
          <>
            <div className="plan-grid">
              {plans.map((plan) => {
                const on = selected === plan.code;
                const price = cycle === 'annual' ? plan.annualPriceInr : plan.monthlyPriceInr;
                return (
                  <button
                    key={plan.code}
                    type="button"
                    className={`plan-card ${on ? 'on' : ''} ${plan.recommended ? 'recommended' : ''}`}
                    onClick={() => setSelected(plan.code)}
                    disabled={!isAdmin}
                  >
                    {plan.recommended ? <div className="plan-badge">Recommended</div> : null}
                    <div className="plan-name">{plan.name}</div>
                    <div className="plan-price">{formatInr(price)}<span> / {cycle === 'annual' ? 'year' : 'month'}</span></div>
                    {cycle === 'annual' ? <div className="plan-save">Save {formatInr(plan.annualSavingsInr)}</div> : null}
                    <p className="plan-desc">{plan.description}</p>
                    <ul className="plan-highlights">
                      {(plan.highlights ?? []).slice(0, 6).map((item) => <li key={item}>{item}</li>)}
                    </ul>
                    <div className="plan-meta">{plan.maxUsers == null ? 'Unlimited users' : `Up to ${plan.maxUsers} users`} · {plan.maxBranches} branch{plan.maxBranches === 1 ? '' : 'es'}</div>
                    {current?.plan.code === plan.code ? <div className="plan-current">Current plan</div> : null}
                  </button>
                );
              })}
            </div>
            <p className="plan-gst-note">All prices are before applicable GST. Enterprise pricing is available for up to 10 branches.</p>
            {isAdmin ? (
              <div className="subscription-actions">
                <button type="button" className="btn btn-primary" onClick={pay} disabled={saving || !selected}>
                  {saving ? 'Processing…' : razorpayEnabled ? 'Pay and activate plan' : 'Activate selected plan'}
                </button>
                {current && current.status === 'active' && !current.cancelAtPeriodEnd ? (
                  <button type="button" className="btn btn-secondary" onClick={cancel} disabled={saving}>
                    Cancel at period end
                  </button>
                ) : null}
              </div>
            ) : (
              <p style={{ color: 'var(--text-muted)' }}>Ask a garage admin to choose a plan. Staff cannot change the subscription.</p>
            )}
          </>
        )}

        {invoices.length > 0 && (
          <div className="subscription-invoices">
            <h2>Billing history</h2>
            <table>
              <thead>
                <tr><th>Invoice</th><th>Date</th><th>Taxable</th><th>GST</th><th>Total</th></tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>{invoice.invoiceNumber}</td>
                    <td>{formatDate(invoice.issuedAt)}</td>
                    <td>{formatPaise(invoice.taxablePaise)}</td>
                    <td>{formatPaise(invoice.cgstPaise + invoice.sgstPaise + invoice.igstPaise)}</td>
                    <td>{formatPaise(invoice.totalPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
