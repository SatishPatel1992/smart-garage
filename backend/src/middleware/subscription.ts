import type { Request, Response, NextFunction } from 'express';
import { loadEntitlements, hasFeature, type EntitlementView } from '../lib/entitlements.js';
import type { FeatureCode } from '../lib/planCatalog.js';

const EXEMPT_PREFIXES = ['/auth', '/health', '/me', '/organizations', '/subscriptions', '/estimates/public', '/invoices/public', '/webhooks'];

const FEATURE_ROUTES: Array<{ prefix: string; feature: FeatureCode }> = [
  { prefix: '/purchase-orders', feature: 'PURCHASE_ORDERS' },
  { prefix: '/suppliers', feature: 'VENDOR_MANAGEMENT' },
  { prefix: '/reminders', feature: 'SERVICE_REMINDERS' },
  { prefix: '/insurance-companies', feature: 'INSURANCE_MANAGEMENT' },
];

export function isSubscriptionExempt(path: string): boolean {
  return EXEMPT_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(prefix));
}

function isSafeMethod(method: string): boolean {
  return method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
}

export async function requireActiveSubscription(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = (req as Request & { user?: { organizationId: string | null } }).user;
  if (!user) {
    res.status(401).json({ error: 'Unauthorized', message: 'Missing or invalid Authorization header.' });
    return;
  }
  if (!user.organizationId) {
    res.status(403).json({
      error: 'Subscription required',
      code: 'SUBSCRIPTION_REQUIRED',
      message: 'This account is not linked to a garage.',
    });
    return;
  }

  const entitlements = await loadEntitlements(user.organizationId);
  (req as Request & { entitlements?: EntitlementView }).entitlements = entitlements;

  if (!entitlements.canUse) {
    res.status(403).json({
      error: 'Subscription required',
      code: 'SUBSCRIPTION_REQUIRED',
      message: entitlements.reason ?? 'Choose a subscription to use the portal.',
    });
    return;
  }

  if (!entitlements.canWrite && !isSafeMethod(req.method)) {
    res.status(403).json({
      error: 'Read only',
      code: 'SUBSCRIPTION_READ_ONLY',
      message: entitlements.reason ?? 'This garage is in read-only mode. Subscribe to make changes.',
    });
    return;
  }

  const gated = FEATURE_ROUTES.find((route) => req.path === route.prefix || req.path.startsWith(`${route.prefix}/`));
  if (gated && !hasFeature(entitlements, gated.feature)) {
    res.status(403).json({
      error: 'Plan upgrade required',
      code: 'FEATURE_NOT_INCLUDED',
      message: 'This feature is not included in the current plan.',
      feature: gated.feature,
    });
    return;
  }

  next();
}
