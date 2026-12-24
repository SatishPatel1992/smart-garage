export const TRIAL_DAYS = 14;
export const GRACE_DAYS = 7;
export const GST_RATE_PERCENT = 18;
export const TRIAL_PLAN_CODE = 'professional';

export const PLAN_IDS = {
  starter: '11111111-1111-4111-8111-111111111101',
  professional: '11111111-1111-4111-8111-111111111102',
  business: '11111111-1111-4111-8111-111111111103',
  enterprise: '11111111-1111-4111-8111-111111111104',
} as const;

export type PlanCode = keyof typeof PLAN_IDS;
export type BillingCycle = 'monthly' | 'annual';

export type FeatureCode =
  | 'MAX_BRANCHES'
  | 'MAX_USERS'
  | 'ADVANCED_INVENTORY'
  | 'PURCHASE_ORDERS'
  | 'VENDOR_MANAGEMENT'
  | 'INSURANCE_MANAGEMENT'
  | 'MECHANIC_MANAGEMENT'
  | 'EXPENSE_MANAGEMENT'
  | 'ADVANCED_REPORTS'
  | 'SERVICE_REMINDERS'
  | 'MULTI_BRANCH_DASHBOARD'
  | 'ADVANCED_PERMISSIONS';

export type PlanFeatureSeed = {
  featureCode: FeatureCode;
  featureEnabled: boolean;
  limitValue: number | null;
  limitUnit: string | null;
};

export type PlanSeed = {
  id: string;
  code: PlanCode;
  name: string;
  description: string;
  monthlyPricePaise: number;
  annualPricePaise: number;
  maxUsers: number;
  maxBranches: number;
  sortOrder: number;
  highlights: string[];
  features: PlanFeatureSeed[];
};

function features(limits: { users: number; branches: number }, advanced: boolean, multiBranch: boolean): PlanFeatureSeed[] {
  return [
    { featureCode: 'MAX_BRANCHES', featureEnabled: true, limitValue: limits.branches, limitUnit: 'branches' },
    { featureCode: 'MAX_USERS', featureEnabled: true, limitValue: limits.users, limitUnit: 'users' },
    { featureCode: 'ADVANCED_INVENTORY', featureEnabled: advanced, limitValue: null, limitUnit: null },
    { featureCode: 'PURCHASE_ORDERS', featureEnabled: true, limitValue: null, limitUnit: null },
    { featureCode: 'VENDOR_MANAGEMENT', featureEnabled: true, limitValue: null, limitUnit: null },
    { featureCode: 'INSURANCE_MANAGEMENT', featureEnabled: true, limitValue: null, limitUnit: null },
    { featureCode: 'MECHANIC_MANAGEMENT', featureEnabled: true, limitValue: null, limitUnit: null },
    { featureCode: 'EXPENSE_MANAGEMENT', featureEnabled: advanced, limitValue: null, limitUnit: null },
    { featureCode: 'ADVANCED_REPORTS', featureEnabled: advanced, limitValue: null, limitUnit: null },
    { featureCode: 'SERVICE_REMINDERS', featureEnabled: true, limitValue: null, limitUnit: null },
    { featureCode: 'MULTI_BRANCH_DASHBOARD', featureEnabled: multiBranch, limitValue: null, limitUnit: null },
    { featureCode: 'ADVANCED_PERMISSIONS', featureEnabled: advanced, limitValue: null, limitUnit: null },
  ];
}

export const PLAN_CATALOG: PlanSeed[] = [
  {
    id: PLAN_IDS.starter,
    code: 'starter',
    name: 'Starter',
    description: 'Job cards, GST invoices, and basic inventory for a small garage.',
    monthlyPricePaise: 99900,
    annualPricePaise: 1098900,
    maxUsers: 3,
    maxBranches: 1,
    sortOrder: 1,
    highlights: [
      '1 branch',
      '3 users',
      'Unlimited customers and vehicles',
      'Job cards and service history',
      'Estimates and GST invoices',
      'Payment tracking',
      'Basic inventory',
      'Basic reports',
      'Standard support',
    ],
    features: features({ users: 3, branches: 1 }, false, false),
  },
  {
    id: PLAN_IDS.professional,
    code: 'professional',
    name: 'Professional',
    description: 'Full workshop tools, including advanced inventory, reminders, and reports.',
    monthlyPricePaise: 149900,
    annualPricePaise: 1648900,
    maxUsers: 10,
    maxBranches: 3,
    sortOrder: 2,
    highlights: [
      'Up to 3 branches',
      '10 users',
      'Everything in Starter',
      'Advanced inventory',
      'Purchase orders and vendors',
      'Mechanic management',
      'Insurance job management',
      'Expense management',
      'Advanced reports',
      'Service reminders',
      'Priority support',
    ],
    features: features({ users: 10, branches: 3 }, true, true),
  },
  {
    id: PLAN_IDS.business,
    code: 'business',
    name: 'Business',
    description: 'Multi-branch control for medium workshops.',
    monthlyPricePaise: 299900,
    annualPricePaise: 3298900,
    maxUsers: 25,
    maxBranches: 5,
    sortOrder: 3,
    highlights: [
      'Up to 5 branches',
      '25 users across branches',
      'Everything in Professional',
      'Multi-branch dashboard',
      'Branch-wise inventory',
      'Consolidated reports',
      'Advanced roles and permissions',
      'Centralized business monitoring',
      'Priority onboarding and support',
    ],
    features: features({ users: 25, branches: 5 }, true, true),
  },
  {
    id: PLAN_IDS.enterprise,
    code: 'enterprise',
    name: 'Enterprise',
    description: 'Custom multi-branch control for garage chains.',
    monthlyPricePaise: 0,
    annualPricePaise: 0,
    maxUsers: 100,
    maxBranches: 10,
    sortOrder: 4,
    highlights: [
      'Up to 10 branches',
      'Custom user limits',
      'Everything in Business',
      'Priority onboarding and support',
    ],
    features: features({ users: 100, branches: 10 }, true, true),
  },
];

export function paiseToInr(paise: number): number {
  return paise / 100;
}

export function gstBreakdown(taxablePaise: number): { taxPaise: number; totalPaise: number; cgstPaise: number; sgstPaise: number } {
  const taxPaise = Math.round((taxablePaise * GST_RATE_PERCENT) / 100);
  const cgstPaise = Math.round(taxPaise / 2);
  const sgstPaise = taxPaise - cgstPaise;
  return { taxPaise, totalPaise: taxablePaise + taxPaise, cgstPaise, sgstPaise };
}

export function addDays(from: Date, days: number): Date {
  const next = new Date(from);
  next.setDate(next.getDate() + days);
  return next;
}

export function periodEndForCycle(start: Date, cycle: BillingCycle): Date {
  const end = new Date(start);
  if (cycle === 'annual') end.setFullYear(end.getFullYear() + 1);
  else end.setMonth(end.getMonth() + 1);
  return end;
}
