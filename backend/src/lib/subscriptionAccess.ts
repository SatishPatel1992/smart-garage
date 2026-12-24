import { loadEntitlements, type EntitlementView } from './entitlements.js';

export type SubscriptionView = NonNullable<EntitlementView['subscription']>;

export function subscriptionIsActive(status: string, endsAt: Date, now = new Date()): boolean {
  return (status === 'active' || status === 'trialing') && endsAt.getTime() > now.getTime();
}

export async function loadSubscription(organizationId: string | null): Promise<SubscriptionView | null> {
  const entitlements = await loadEntitlements(organizationId);
  return entitlements.subscription;
}

export { loadEntitlements };
