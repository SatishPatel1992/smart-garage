import type { Request, Response, NextFunction } from 'express';
import { loadSubscription } from '../lib/subscriptionAccess.js';

const EXEMPT_PREFIXES = ['/auth', '/health', '/me', '/organizations', '/subscriptions', '/estimates/public'];

export function isSubscriptionExempt(path: string): boolean {
  return EXEMPT_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(prefix));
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
  const subscription = await loadSubscription(user.organizationId);
  if (!subscription?.active) {
    res.status(403).json({
      error: 'Subscription required',
      code: 'SUBSCRIPTION_REQUIRED',
      message: subscription
        ? 'Your subscription has ended. Choose a plan to continue.'
        : 'Choose a subscription to use the portal.',
    });
    return;
  }
  next();
}
