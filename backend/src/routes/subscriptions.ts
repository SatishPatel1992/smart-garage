import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';
import {
  activatePaidPlan,
  cancelAtPeriodEnd,
  loadEntitlements,
  priceForCycle,
  publicPlan,
  recordPaidInvoice,
  startTrial,
} from '../lib/entitlements.js';
import { gstBreakdown, type BillingCycle } from '../lib/planCatalog.js';
import { ensurePlanCatalog } from '../lib/planCatalogStore.js';
import {
  allowManualActivation,
  createRazorpayOrder,
  razorpayConfigured,
  verifyPaymentSignature,
} from '../lib/razorpay.js';

const router = Router();

const cycleSchema = z.enum(['monthly', 'annual']);
const planBody = z.object({
  planCode: z.string().min(2).max(40),
  billingCycle: cycleSchema.default('monthly'),
});

function orgId(req: Request): string | null {
  return (req as Request & { user: { organizationId: string | null } }).user.organizationId;
}

/** GET /subscriptions/plans – public catalogue */
router.get('/plans', async (_req: Request, res: Response): Promise<void> => {
  await ensurePlanCatalog();
  const plans = await prisma.subscriptionPlan.findMany({
    where: { isActive: true, code: { not: 'enterprise' } },
    include: { features: true },
    orderBy: { sortOrder: 'asc' },
  });
  res.json({
    plans: plans.map(publicPlan),
    trialDays: 14,
    gstExclusive: true,
    currency: 'INR',
    razorpayEnabled: razorpayConfigured(),
    manualActivation: allowManualActivation(),
  });
});

router.use(requireAuth);

/** GET /subscriptions/current – entitlement, usage, and access mode */
router.get('/current', async (req: Request, res: Response): Promise<void> => {
  const entitlements = await loadEntitlements(orgId(req));
  res.json(entitlements);
});

/** POST /subscriptions/trial – start the 14-day Professional trial */
router.post('/trial', requireRole('admin'), async (req: Request, res: Response): Promise<void> => {
  const organizationId = orgId(req);
  if (!organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }
  await ensurePlanCatalog();
  const entitlements = await startTrial(organizationId);
  res.status(201).json(entitlements);
});

async function createCheckout(req: Request, res: Response): Promise<void> {
  const organizationId = orgId(req);
  if (!organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }
  const parsed = planBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  await ensurePlanCatalog();
  const plan = await prisma.subscriptionPlan.findFirst({ where: { code: parsed.data.planCode, isActive: true } });
  if (!plan || plan.code === 'enterprise') {
    res.status(404).json({ error: 'Not found', message: 'That plan is not available for online checkout. Contact AutoCare for Enterprise.' });
    return;
  }

  const billingCycle = parsed.data.billingCycle as BillingCycle;
  const taxablePaise = priceForCycle(plan, billingCycle);
  const tax = gstBreakdown(taxablePaise);

  if (!razorpayConfigured()) {
    res.status(503).json({
      error: 'Payment unavailable',
      code: 'RAZORPAY_NOT_CONFIGURED',
      message: allowManualActivation()
        ? 'Razorpay is not configured. Local activation is available for this environment.'
        : 'Online payment is not configured yet. Contact AutoCare support.',
      manualActivation: allowManualActivation(),
      amountPaise: tax.totalPaise,
      taxablePaise,
      taxAmountPaise: tax.taxPaise,
    });
    return;
  }

  const payment = await prisma.subscriptionPayment.create({
    data: {
      organizationId,
      amountPaise: tax.totalPaise,
      taxAmountPaise: tax.taxPaise,
      currency: 'INR',
      status: 'created',
      billingCycle,
      planCode: plan.code,
    },
  });

  try {
    const order = await createRazorpayOrder({
      amountPaise: tax.totalPaise,
      receipt: payment.id.replace(/-/g, '').slice(0, 40),
      notes: {
        organizationId,
        planCode: plan.code,
        billingCycle,
        paymentId: payment.id,
      },
    });
    await prisma.subscriptionPayment.update({
      where: { id: payment.id },
      data: { gatewayOrderId: order.id, status: 'pending' },
    });
    res.json({
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: order.id,
      amountPaise: tax.totalPaise,
      taxablePaise,
      taxAmountPaise: tax.taxPaise,
      currency: 'INR',
      planCode: plan.code,
      billingCycle,
      paymentId: payment.id,
    });
  } catch (error) {
    await prisma.subscriptionPayment.update({
      where: { id: payment.id },
      data: { status: 'failed', failureReason: error instanceof Error ? error.message : 'Order failed' },
    });
    res.status(502).json({ error: 'Payment gateway error', message: error instanceof Error ? error.message : 'Could not start checkout.' });
  }
}

/** POST /subscriptions/checkout – create a Razorpay order for web payment */
router.post('/checkout', requireRole('admin'), createCheckout);

const verifyBody = z.object({
  razorpay_order_id: z.string().min(4),
  razorpay_payment_id: z.string().min(4),
  razorpay_signature: z.string().min(8),
});

async function fulfillPaidOrder(orderId: string, paymentId: string): Promise<void> {
  const payment = await prisma.subscriptionPayment.findFirst({ where: { gatewayOrderId: orderId } });
  if (!payment) throw new Error('Payment record not found.');
  if (payment.status === 'paid') return;

  await prisma.subscriptionPayment.update({
    where: { id: payment.id },
    data: {
      status: 'paid',
      gatewayPaymentId: paymentId,
      paidAt: new Date(),
    },
  });

  const entitlements = await activatePaidPlan({
    organizationId: payment.organizationId,
    planCode: payment.planCode,
    billingCycle: payment.billingCycle as BillingCycle,
    gateway: 'razorpay',
    gatewayPaymentId: paymentId,
    gatewayOrderId: orderId,
  });

  if (entitlements.subscription) {
    await prisma.subscriptionPayment.update({
      where: { id: payment.id },
      data: { subscriptionId: entitlements.subscription.id },
    });
    await recordPaidInvoice({
      organizationId: payment.organizationId,
      subscriptionId: entitlements.subscription.id,
      paymentId: payment.id,
      taxablePaise: payment.amountPaise - payment.taxAmountPaise,
    });
  }
}

/** POST /subscriptions/verify – server-side payment verification */
router.post('/verify', requireRole('admin'), async (req: Request, res: Response): Promise<void> => {
  const parsed = verifyBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;
  if (!verifyPaymentSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
    res.status(400).json({ error: 'Invalid signature', message: 'Payment could not be verified.' });
    return;
  }
  const organizationId = orgId(req);
  const payment = await prisma.subscriptionPayment.findFirst({ where: { gatewayOrderId: razorpay_order_id } });
  if (!payment || payment.organizationId !== organizationId) {
    res.status(404).json({ error: 'Not found', message: 'Payment record not found.' });
    return;
  }
  await fulfillPaidOrder(razorpay_order_id, razorpay_payment_id);
  res.json(await loadEntitlements(organizationId));
});

/** POST /subscriptions/change-plan – upgrade or downgrade after payment */
router.post('/change-plan', requireRole('admin'), createCheckout);

/** POST /subscriptions/cancel – cancel at the end of the paid period */
router.post('/cancel', requireRole('admin'), async (req: Request, res: Response): Promise<void> => {
  const organizationId = orgId(req);
  if (!organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }
  try {
    res.json(await cancelAtPeriodEnd(organizationId));
  } catch (error) {
    res.status(400).json({ error: 'Cannot cancel', message: error instanceof Error ? error.message : 'Cancellation failed.' });
  }
});

/** GET /subscriptions/invoices – subscription billing history */
router.get('/invoices', async (req: Request, res: Response): Promise<void> => {
  const organizationId = orgId(req);
  if (!organizationId) {
    res.json({ invoices: [] });
    return;
  }
  const invoices = await prisma.subscriptionInvoice.findMany({
    where: { organizationId },
    orderBy: { issuedAt: 'desc' },
  });
  res.json({
    invoices: invoices.map((invoice) => ({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      taxablePaise: invoice.taxablePaise,
      cgstPaise: invoice.cgstPaise,
      sgstPaise: invoice.sgstPaise,
      igstPaise: invoice.igstPaise,
      totalPaise: invoice.totalPaise,
      status: invoice.status,
      issuedAt: invoice.issuedAt.toISOString(),
      billingGstin: invoice.billingGstin,
    })),
  });
});

/** POST /subscriptions – local/manual activation when Razorpay is not configured */
router.post('/', requireRole('admin'), async (req: Request, res: Response): Promise<void> => {
  if (!allowManualActivation()) {
    res.status(403).json({
      error: 'Payment required',
      message: 'Pay through checkout to activate a plan.',
    });
    return;
  }
  const organizationId = orgId(req);
  if (!organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }
  const parsed = planBody.safeParse({ billingCycle: 'monthly', ...req.body });
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  await ensurePlanCatalog();
  const entitlements = await activatePaidPlan({
    organizationId,
    planCode: parsed.data.planCode,
    billingCycle: parsed.data.billingCycle,
    gateway: 'manual',
  });
  res.status(201).json(entitlements);
});

export { fulfillPaidOrder };
export default router;
