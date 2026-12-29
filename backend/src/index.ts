import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import meRoutes from './routes/me.js';
import customerRoutes from './routes/customers.js';
import jobRoutes from './routes/jobs.js';
import organizationRoutes from './routes/organizations.js';
import userRoutes from './routes/users.js';
import serviceItemRoutes from './routes/serviceItems.js';
import insuranceRoutes from './routes/insurance.js';
import estimateRoutes from './routes/estimates.js';
import invoiceRoutes from './routes/invoices.js';
import paymentRoutes from './routes/payments.js';
import dashboardRoutes from './routes/dashboard.js';
import creditNoteRoutes from './routes/creditNotes.js';
import supplierRoutes from './routes/suppliers.js';
import partRoutes from './routes/parts.js';
import purchaseOrderRoutes from './routes/purchaseOrders.js';
import vehicleMakeRoutes from './routes/vehicleMakes.js';
import stockMovementRoutes from './routes/stockMovements.js';
import recurringContractRoutes from './routes/recurringContracts.js';
import reminderRoutes from './routes/reminders.js';
import subscriptionRoutes from './routes/subscriptions.js';
import branchRoutes from './routes/branches.js';
import reportRoutes from './routes/reports.js';
import webhookRoutes from './routes/webhooks.js';
import whatsappRoutes from './routes/whatsapp.js';
import { requireAuth } from './middleware/auth.js';
import { isSubscriptionExempt, requireActiveSubscription } from './middleware/subscription.js';
import { ensurePlanCatalog } from './lib/planCatalogStore.js';

const app = express();
const PORT = process.env.PORT ?? 3000;

/** Comma-separated frontend origins (e.g. https://app.onrender.com). If unset, reflect request Origin. */
function corsOriginOption(): boolean | string[] {
  const raw = process.env.CORS_ORIGINS;
  if (!raw?.trim()) return true;
  const list = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length ? list : true;
}

app.use(
  cors({
    origin: corsOriginOption(),
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Branch-Id'],
  })
);
app.use('/webhooks/razorpay', express.raw({ type: 'application/json' }));
app.use('/webhooks/whatsapp', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '25mb' }));

app.use((req, res, next) => {
  if (isSubscriptionExempt(req.path) || (req.method === 'GET' && (req.path === '/branches' || req.path.startsWith('/branches/')))) {
    next();
    return;
  }
  void requireAuth(req, res, () => {
    void requireActiveSubscription(req, res, next);
  });
});

app.use('/auth', authRoutes);
app.use('/me', meRoutes);
app.use('/customers', customerRoutes);
app.use('/jobs', jobRoutes);
app.use('/organizations', organizationRoutes);
app.use('/users', userRoutes);
app.use('/service-items', serviceItemRoutes);
app.use('/insurance-companies', insuranceRoutes);
app.use('/estimates', estimateRoutes);
app.use('/invoices', invoiceRoutes);
app.use('/payments', paymentRoutes);
app.use('/dashboard', dashboardRoutes);
app.use('/credit-notes', creditNoteRoutes);
app.use('/suppliers', supplierRoutes);
app.use('/parts', partRoutes);
app.use('/purchase-orders', purchaseOrderRoutes);
app.use('/vehicle-makes', vehicleMakeRoutes);
app.use('/stock-movements', stockMovementRoutes);
app.use('/recurring-contracts', recurringContractRoutes);
app.use('/reminders', reminderRoutes);
app.use('/subscriptions', subscriptionRoutes);
app.use('/branches', branchRoutes);
app.use('/reports', reportRoutes);
app.use('/webhooks', webhookRoutes);
app.use('/whatsapp', whatsappRoutes);

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  if (res.headersSent) return;
  res.status(500).json({ error: 'Server error', message: 'The request failed. Check the API logs.' });
});

void ensurePlanCatalog()
  .catch((error) => {
    console.error('Could not seed subscription plans', error);
  })
  .finally(() => {
    app.listen(PORT, () => {
      console.log(`Server listening on http://localhost:${PORT}`);
    });
  });
