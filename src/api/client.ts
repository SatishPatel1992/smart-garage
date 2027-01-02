/**
 * REST API client for the AutoCare app.
 * Uses EXPO_PUBLIC_API_URL when set. Otherwise the live HTTPS API.
 * A local http:// address needs a native rebuild with cleartext traffic allowed.
 */

import { getActiveBranchId } from '../auth/branch';

const DEFAULT_BASE_URL = 'https://autocareapi.sptechsolution.com';

const getBaseUrl = (): string => {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env && env.trim()) return env.trim().replace(/\/$/, '');
  return DEFAULT_BASE_URL;
};

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export { getActiveBranchId, setActiveBranchId, loadActiveBranchId } from '../auth/branch';

export function getAccessToken(): string | null {
  return accessToken;
}

type RequestOpts = RequestInit & { body?: object; _retry?: boolean };

let sessionRefresher: (() => Promise<boolean>) | null = null;

/** Lets the auth session renew an expired access token without logging the user out. */
export function setSessionRefresher(refresher: (() => Promise<boolean>) | null): void {
  sessionRefresher = refresher;
}

async function request<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  const { body, _retry, ...init } = opts;
  const url = `${getBaseUrl().replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) ?? {}),
  };
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;
  const branchId = getActiveBranchId();
  if (branchId) headers['X-Branch-Id'] = branchId;

  const res = await fetch(url, {
    ...init,
    headers,
    body: body != null ? JSON.stringify(body) : init.body,
  });

  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !_retry && sessionRefresher && !path.startsWith('/auth/')) {
    const renewed = await sessionRefresher();
    if (renewed) return request<T>(path, { ...opts, _retry: true });
  }
  if (!res.ok) {
    const err = new Error((data as { message?: string }).message ?? (data as { error?: string }).error ?? 'Request failed') as Error & { status?: number; data?: unknown };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

export type LoginResponse = {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: { id: string; email: string; name: string | null; role: string | null; branchId?: string | null };
};

export type RefreshResponse = {
  accessToken: string;
  expiresIn: string;
  user: { id: string; email: string; name: string | null; role: string | null; branchId?: string | null };
};

export const auth = {
  login: (email: string, password: string) =>
    request<LoginResponse>('/auth/login', { method: 'POST', body: { email, password } }),
  refresh: (refreshToken: string) =>
    request<RefreshResponse>('/auth/refresh', { method: 'POST', body: { refreshToken } }),
};

export type CustomerWithVehiclesDto = {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  vehicles: Array<{
    id: string;
    registrationNo: string;
    make: string;
    model: string;
    year?: number;
    vin?: string;
    type?: string;
    fuel?: string;
  }>;
};

export type CreateCustomerBody = {
  name: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  vehicles: Array<{
    registrationNo: string;
    make: string;
    model: string;
    year?: number;
    vin?: string;
    type?: string;
    fuel?: string;
  }>;
};

export const customers = {
  list: (query?: string, withVehicles = true) =>
    request<{ customers: CustomerWithVehiclesDto[] }>(
      `/customers?q=${encodeURIComponent(query ?? '')}&withVehicles=${withVehicles}`
    ),
  get: (id: string) => request<CustomerWithVehiclesDto>(`/customers/${id}`),
  create: (body: CreateCustomerBody) =>
    request<CustomerWithVehiclesDto>('/customers', { method: 'POST', body }),
};

export type JobCardDto = {
  id: string;
  jobNumber: string;
  customer: { id: string; name: string; phone: string; email?: string; address?: string; gstin?: string };
  vehicle: { id: string; registrationNo: string; make: string; model: string; year?: number; vin?: string; type?: string; fuel?: string };
  insuranceCompanyId?: string;
  insuranceCompany?: { id: string; name: string };
  branch?: { id: string; name: string; address?: string | null; phone?: string | null; gstin?: string | null };
  complaints: string;
  odometerReading: number;
  photos: string[];
  stage: string;
  intakeMode?: 'walk_in' | 'booking' | string;
  scheduledAt?: string | null;
  assignedMechanicId?: string;
  assignedMechanicName?: string;
  createdAt: string;
  updatedAt: string;
};

export type CreateJobBody = {
  customerId: string;
  vehicleId: string;
  complaints: string;
  odometerReading: number;
  assignedMechanicId?: string | null;
  insuranceCompanyId?: string | null;
  photoPaths?: string[];
  intakeMode?: 'walk_in' | 'booking';
  scheduledAt?: string | null;
};

export type UpdateJobBody = {
  stage?: 'pending' | 'work_in_progress' | 'delivered';
  insuranceCompanyId?: string | null;
  assignedMechanicId?: string | null;
};

export const jobs = {
  create: (body: CreateJobBody) => request<JobCardDto>('/jobs', { method: 'POST', body }),
  list: () => request<{ jobs: JobCardDto[] }>('/jobs'),
  get: (id: string) => request<JobCardDto>(`/jobs/${id}`),
  update: (id: string, body: UpdateJobBody) => request<JobCardDto>(`/jobs/${id}`, { method: 'PATCH', body }),
  updateStage: (id: string, stage: 'pending' | 'work_in_progress' | 'delivered') =>
    request<JobCardDto>(`/jobs/${id}`, { method: 'PATCH', body: { stage } }),
};

export type BranchDto = {
  id: string;
  name: string;
  code: string;
  address: string | null;
  phone: string | null;
  gstin: string | null;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
};

export type BranchesResponse = {
  branches: BranchDto[];
  maxBranches: number;
  canCreate: boolean;
};

export const branches = {
  list: () => request<BranchesResponse>('/branches'),
  create: (body: { name: string; address?: string; phone?: string; gstin?: string }) =>
    request<BranchDto>('/branches', { method: 'POST', body }),
  update: (id: string, body: { name?: string; address?: string | null; phone?: string | null; gstin?: string | null; isActive?: boolean }) =>
    request<BranchDto>(`/branches/${id}`, { method: 'PATCH', body }),
};

export type MeResponse = {
  user: { id: string; email: string; name: string | null; role: string | null; branchId?: string | null };
  organization: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    gstin: string | null;
    settings: OrgSettings | null;
  } | null;
};

export type OrgSettings = {
  currency?: string;
  defaultTaxRates?: number[];
  defaultGstRatePercent?: number;
  estimateValidityDays?: number;
  lowStockThreshold?: number;
  invoiceDefaultFormat?: 'proforma' | 'tax';
  /** Logo URL for invoice/letterhead (optional) */
  logoUrl?: string | null;
  /** When true, show tax in estimates/invoices and require GSTIN in settings */
  gstEnabled?: boolean;
  /** When true, approved jobs use shelf stock and short parts go to vendors. */
  inventoryTrackingEnabled?: boolean;
  estimateTerms?: string | null;
};

export const me = {
  get: () => request<MeResponse>('/me'),
};

export type SubscriptionPlanDto = {
  code: string;
  name: string;
  description: string;
  monthlyPriceInr: number;
  annualPriceInr: number;
  annualSavingsInr: number;
  maxUsers: number | null;
  maxBranches: number;
  recommended?: boolean;
  highlights: string[];
};

export type SubscriptionAccessDto = {
  active: boolean;
  canUse: boolean;
  canWrite: boolean;
  accessMode: 'none' | 'full' | 'grace' | 'read_only';
  reason: string | null;
  reminderDays: number | null;
  usage: {
    users: number;
    maxUsers: number | null;
    branches: number;
    maxBranches: number;
    customers: number;
    vehicles: number;
  };
  features: Record<string, { enabled: boolean; limitValue: number | null; limitUnit: string | null }>;
  subscription: {
    id: string;
    status: string;
    billingCycle: string;
    startsAt: string;
    endsAt: string;
    cancelAtPeriodEnd: boolean;
    plan: SubscriptionPlanDto;
  } | null;
};

export const subscriptions = {
  plans: () => request<{ plans: SubscriptionPlanDto[]; trialDays: number; razorpayEnabled: boolean }>('/subscriptions/plans'),
  current: () => request<SubscriptionAccessDto>('/subscriptions/current'),
};

export type UpdateOrgBody = {
  name?: string;
  address?: string | null;
  phone?: string | null;
  gstin?: string | null;
  settings?: Partial<OrgSettings>;
};

export const organizations = {
  updateSettings: (body: UpdateOrgBody) =>
    request<{ ok: boolean }>('/organizations/settings', { method: 'PATCH', body }),
};

export type UserRole = 'admin' | 'advisor' | 'mechanic' | 'accounts';

export type UserDto = {
  id: string;
  email: string;
  name: string | null;
  role: string | null;
  isActive: boolean;
  createdAt: string;
};

export type CreateUserBody = {
  email: string;
  password: string;
  name: string;
  role: UserRole;
};

export type UpdateUserBody = {
  role?: UserRole;
  isActive?: boolean;
};

export const users = {
  list: () => request<{ users: UserDto[] }>('/users'),
  create: (body: CreateUserBody) =>
    request<{ id: string; email: string; name: string | null; role: string | null; createdAt: string }>('/users', { method: 'POST', body }),
  update: (id: string, body: UpdateUserBody) =>
    request<UserDto>(`/users/${id}`, { method: 'PATCH', body }),
  resetPassword: (id: string, newPassword: string) =>
    request<{ ok: boolean }>(`/users/${id}/reset-password`, { method: 'POST', body: { newPassword } }),
};

export type ServiceItemDto = {
  id: string;
  name: string;
  type: string;
  defaultUnitPrice: number;
  defaultTaxRatePercent: number;
  stockQuantity?: number | null;
};

let serviceCatalogue: ServiceItemDto[] | null = null;
let serviceCataloguePromise: Promise<ServiceItemDto[]> | null = null;

export function filterServiceItems(
  items: ServiceItemDto[],
  query?: string,
  type?: 'part' | 'labour',
  limit = 20,
): ServiceItemDto[] {
  const q = (query ?? '').trim().toLowerCase();
  const out: ServiceItemDto[] = [];
  for (const item of items) {
    if (type && item.type !== type) continue;
    if (q && !item.name.toLowerCase().includes(q)) continue;
    out.push(item);
    if (q && out.length >= limit) break;
  }
  return out;
}

export const serviceItems = {
  list: (query?: string, type?: 'part' | 'labour') =>
    request<{ items: ServiceItemDto[] }>(
      `/service-items?q=${encodeURIComponent(query ?? '')}&type=${type ?? ''}`
    ),
  loadCatalogue: (force = false) => {
    if (!force && serviceCatalogue) return Promise.resolve(serviceCatalogue);
    if (!force && serviceCataloguePromise) return serviceCataloguePromise;
    serviceCataloguePromise = serviceItems.list()
      .then((res) => {
        serviceCatalogue = res.items;
        return serviceCatalogue;
      })
      .catch((err) => {
        serviceCataloguePromise = null;
        throw err;
      });
    return serviceCataloguePromise;
  },
  remember: (item: ServiceItemDto) => {
    const rest = (serviceCatalogue ?? []).filter((row) => row.id !== item.id);
    serviceCatalogue = [item, ...rest];
  },
  create: (body: { name: string; type: 'part' | 'labour'; defaultUnitPrice: number; defaultTaxRatePercent: number }) =>
    request<ServiceItemDto>('/service-items', { method: 'POST', body }).then((created) => {
      serviceItems.remember(created);
      return created;
    }),
};

export type InsuranceCompanyDto = { id: string; name: string };

export const insurance = {
  list: () => request<{ companies: InsuranceCompanyDto[] }>('/insurance-companies'),
  create: (body: { name: string }) =>
    request<InsuranceCompanyDto>('/insurance-companies', { method: 'POST', body }),
  update: (id: string, body: { name: string }) =>
    request<InsuranceCompanyDto>(`/insurance-companies/${id}`, { method: 'PATCH', body }),
  delete: (id: string) =>
    request<{ ok: boolean }>(`/insurance-companies/${id}`, { method: 'DELETE' }),
};

// ----- Estimates -----
export type EstimateLineDto = {
  id: string;
  description: string;
  type: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  insurancePayableMode?: 'percent' | 'rupees';
  insurancePayableValue?: number;
};

export type EstimateRevisionDto = {
  id: string;
  estimateId: string;
  version: number;
  totalAmount: number;
  note?: string;
  createdAt: string;
  lines: Array<{ description: string; type: string; quantity: number; unitPrice: number; amount: number }>;
};

export type EstimateDto = {
  id: string;
  estimateNumber: string;
  jobCardId: string;
  status: string;
  totalAmount: number;
  discountAmount?: number;
  validUntil?: string;
  sentAt?: string;
  approvedAt?: string;
  rejectedAt?: string;
  lines: EstimateLineDto[];
  revisions: EstimateRevisionDto[];
  createdAt: string;
  updatedAt: string;
};

export type PublicEstimateDto = EstimateDto & {
  customer: { name: string; phone: string };
  vehicle: { registrationNo: string; make: string; model: string };
  complaints?: string;
};

export type CreateEstimateBody = {
  jobCardId: string;
  lines: Array<{
    description: string;
    type: 'part' | 'labour';
    quantity: number;
    unitPrice: number;
    amount: number;
    insurancePayableMode?: 'percent' | 'rupees';
    insurancePayableValue?: number;
  }>;
  totalAmount: number;
  discountAmount?: number;
  validUntil?: string;
};

export type AddRevisionBody = {
  lines: Array<{
    description: string;
    type: 'part' | 'labour';
    quantity: number;
    unitPrice: number;
    amount: number;
    insurancePayableMode?: 'percent' | 'rupees';
    insurancePayableValue?: number;
  }>;
  totalAmount: number;
  discountAmount?: number;
  note?: string;
};

export type EstimateListItemDto = {
  id: string;
  estimateNumber: string;
  jobCardId: string;
  jobNumber: string;
  customerName?: string;
  vehicleRegistrationNo?: string;
  status: string;
  totalAmount: number;
  validUntil?: string;
  createdAt: string;
  updatedAt: string;
};

export const estimates = {
  list: () => request<{ estimates: EstimateListItemDto[]; total?: number }>('/estimates'),
  create: (body: CreateEstimateBody) => request<EstimateDto>('/estimates', { method: 'POST', body }),
  getByJobId: (jobCardId: string) =>
    request<EstimateDto>(`/estimates?jobCardId=${encodeURIComponent(jobCardId)}`),
  getPublic: (id: string) =>
    request<PublicEstimateDto>(`/estimates/public/${id}`),
  approvePublic: (id: string) =>
    request<{ ok: boolean; id: string; status: string; approvedAt?: string }>(`/estimates/public/${id}/approve`, { method: 'POST', body: {} }),
  updateStatus: (id: string, status: 'draft' | 'sent' | 'approved' | 'rejected') =>
    request<EstimateDto>(`/estimates/${id}`, { method: 'PATCH', body: { status } }),
  updateDiscount: (id: string, discountAmount: number) =>
    request<EstimateDto>(`/estimates/${id}`, { method: 'PATCH', body: { discountAmount } }),
  addRevision: (id: string, body: AddRevisionBody) =>
    request<EstimateDto>(`/estimates/${id}/revisions`, { method: 'POST', body }),
};

// ----- Invoices -----
export type InvoiceLineDto = {
  id: string;
  description: string;
  type: string;
  quantity: number;
  unitPrice: number;
  amount: number;
};

export type InvoiceDto = {
  id: string;
  jobCardId: string;
  estimateId?: string;
  billToType?: 'customer' | 'insurance';
  invoiceNumber: string;
  format: string;
  partsAmount: number;
  labourAmount: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  pdfUrl?: string;
  createdAt: string;
  lines: InvoiceLineDto[];
};

export type CreateInvoiceBody = {
  jobCardId: string;
  estimateId: string;
  format?: 'proforma' | 'tax';
  partsAmount: number;
  labourAmount: number;
  taxAmount: number;
  discountAmount?: number;
  totalAmount: number;
  lines: Array<{ description: string; type: 'part' | 'labour'; quantity: number; unitPrice: number; amount: number }>;
};

export type InvoiceListItemDto = InvoiceDto & { jobNumber?: string };

export type PublicInvoiceDto = InvoiceDto & {
  estimate: EstimateDto | null;
  job: JobCardDto;
  organization: {
    name: string;
    address?: string | null;
    phone?: string | null;
    gstin?: string | null;
  };
};

export type DayCloseDto = {
  date: string;
  cash: number;
  upi: number;
  card: number;
  bankTransfer: number;
  collected: number;
  payments: Array<{
    id: string;
    invoiceNumber: string;
    jobNumber: string;
    amount: number;
    method: string;
    paidAt: string;
  }>;
};

export const payments = {
  dayClose: (date: string) => request<DayCloseDto>(`/payments/day-close?date=${encodeURIComponent(date)}`),
};

export const invoices = {
  list: () => request<{ invoices: InvoiceListItemDto[] }>('/invoices'),
  create: (body: CreateInvoiceBody) => request<{ invoices: InvoiceDto[] }>('/invoices', { method: 'POST', body }),
  getByJobId: (jobCardId: string) =>
    request<{ invoices: InvoiceDto[] }>(`/invoices?jobCardId=${encodeURIComponent(jobCardId)}`),
  getPublic: (id: string) =>
    request<PublicInvoiceDto>(`/invoices/public/${id}`),
  updatePaidAmount: (id: string, paidAmount: number, method?: 'cash' | 'upi' | 'card' | 'bank_transfer', amount?: number) =>
    request<InvoiceDto>(`/invoices/${id}`, { method: 'PATCH', body: { paidAmount, method, amount } }),
  delete: (id: string) =>
    request<void>(`/invoices/${id}`, { method: 'DELETE' }),
};

export type GstReportInvoiceDto = {
  id: string;
  invoiceNumber: string;
  date: string;
  jobNumber: string;
  billToType: 'customer' | 'insurance';
  supplyType: 'B2B' | 'B2C' | 'Insurance';
  customerName: string;
  billToName: string;
  gstin: string | null;
  discountAmount: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  taxAmount: number;
  totalAmount: number;
};

export type GstReportDto = {
  from: string;
  to: string;
  gstin: string | null;
  summary: {
    invoiceCount: number;
    discountAmount: number;
    taxableValue: number;
    cgst: number;
    sgst: number;
    taxAmount: number;
    invoiceTotal: number;
    creditNoteCount: number;
    creditTaxable: number;
    creditCgst: number;
    creditSgst: number;
    creditTax: number;
    netTaxable: number;
    netCgst: number;
    netSgst: number;
    netTax: number;
    b2bTaxable: number;
    b2bTax: number;
    b2cTaxable: number;
    b2cTax: number;
  };
  invoices: GstReportInvoiceDto[];
  hsn: Array<{
    hsnSac: string;
    description: string;
    taxPct: number;
    quantity: number;
    taxableValue: number;
    cgst: number;
    sgst: number;
    taxAmount: number;
  }>;
  creditNotes: Array<{
    id: string;
    creditNoteNumber: string;
    invoiceNumber: string;
    date: string;
    amount: number;
    taxableValue: number;
    cgst: number;
    sgst: number;
    taxAmount: number;
    reason: string;
  }>;
};

export const reports = {
  gst: (from: string, to: string) =>
    request<GstReportDto>(`/reports/gst?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
};

// ----- Dashboard -----
export type DashboardActivityDto = {
  type: string;
  id: string;
  jobCardId?: string;
  title: string;
  detail: string;
  createdAt: string;
  icon: string;
  iconColor: string;
};

export type DashboardDto = {
  stats: {
    todayJobs: number;
    pending?: number;
    inProgress: number;
    awaitingApproval: number;
    readyForDelivery: number;
  };
  recentActivity: DashboardActivityDto[];
  attention: {
    awaitingApprovalCount: number;
    deliveredNotBilledCount: number;
  };
};

export const dashboard = {
  get: () => request<DashboardDto>('/dashboard'),
};

// ----- Credit Notes -----
export type CreditNoteDto = {
  id: string;
  creditNoteNumber: string;
  invoiceId: string;
  invoiceNumber?: string;
  jobCardId?: string;
  amount: number;
  reason: string;
  createdAt: string;
};

export type CreateCreditNoteBody = {
  invoiceId: string;
  amount: number;
  reason: string;
};

export const creditNotes = {
  list: () => request<{ creditNotes: CreditNoteDto[] }>('/credit-notes'),
  create: (body: CreateCreditNoteBody) =>
    request<CreditNoteDto>('/credit-notes', { method: 'POST', body }),
};

export type SupplierDto = {
  id: string;
  name: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  gstin?: string | null;
  createdAt: string;
};

export type PartDto = {
  id: string;
  code: string;
  name: string;
  quantity: number;
  minQuantity: number;
  unit: string;
  price: number;
  costPrice?: number | null;
  vendorId?: string | null;
  vendorName?: string | null;
  createdAt: string;
};

export const suppliers = {
  list: () => request<{ suppliers: SupplierDto[] }>('/suppliers'),
  create: (body: { name: string; contactPerson?: string; phone?: string; email?: string; address?: string; gstin?: string }) =>
    request<SupplierDto>('/suppliers', { method: 'POST', body }),
};

export type JobPartNeedsDto = {
  inventoryTrackingEnabled: boolean;
  jobs: Array<{
    jobCardId: string;
    jobNumber: string;
    customerName: string;
    registrationNo: string;
    parts: Array<{ name: string; needed: number; fromShelf: number; toBuy: number; onShelf: number }>;
  }>;
  buyList: Array<{
    partId: string | null;
    name: string;
    toBuy: number;
    vendorId: string | null;
    vendorName: string | null;
    unitCost: number;
    jobs: Array<{ jobCardId: string; jobNumber: string; quantity: number }>;
  }>;
};

export const parts = {
  list: () => request<{ parts: PartDto[] }>('/parts'),
  create: (body: { code: string; name: string; quantity?: number; minQuantity?: number; unit?: string; price: number; costPrice?: number; vendorId?: string }) =>
    request<PartDto>('/parts', { method: 'POST', body }),
  update: (id: string, body: { name?: string; quantity?: number; minQuantity?: number; unit?: string; price?: number; costPrice?: number | null; vendorId?: string | null }) =>
    request<PartDto>(`/parts/${id}`, { method: 'PATCH', body }),
  importFromServiceItems: () =>
    request<{ ok: boolean; createdCount: number; totalSource: number }>('/parts/import-service-items', { method: 'POST', body: {} }),
  receive: (body: { name: string; quantity: number; price?: number }) =>
    request<{ id: string; name: string; quantity: number }>('/parts/receive', { method: 'POST', body }),
  jobNeeds: (jobCardId?: string) =>
    request<JobPartNeedsDto>(`/parts/job-needs${jobCardId ? `?jobCardId=${encodeURIComponent(jobCardId)}` : ''}`),
};

export type PurchaseOrderLineDto = {
  id: string;
  partId: string;
  partCode: string;
  partName: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number;
  taxRatePercent: number;
  lineAmount: number;
};

export type PurchaseOrderDto = {
  id: string;
  poNumber: string;
  vendorId: string;
  vendorName: string;
  status: 'draft' | 'sent' | 'partially_received' | 'received' | 'cancelled';
  expectedDate?: string | null;
  notes?: string | null;
  subtotalAmount: number;
  taxAmount: number;
  totalAmount: number;
  createdAt: string;
  lines: PurchaseOrderLineDto[];
};

export const purchaseOrders = {
  list: () => request<{ purchaseOrders: PurchaseOrderDto[] }>('/purchase-orders'),
  reorderSuggestions: () => request<{ suggestions: Array<{ partId: string; code: string; name: string; currentQty: number; minQty: number; unit: string; vendorId?: string | null; vendorName?: string | null; recommendedOrderQty: number }> }>('/purchase-orders/reorder-suggestions'),
  create: (body: { vendorId: string; expectedDate?: string; notes?: string; lines: Array<{ partId: string; quantityOrdered: number; unitCost: number; taxRatePercent?: number }> }) =>
    request<PurchaseOrderDto>('/purchase-orders', { method: 'POST', body }),
  updateStatus: (id: string, status: PurchaseOrderDto['status']) =>
    request<{ id: string; status: PurchaseOrderDto['status'] }>(`/purchase-orders/${id}/status`, { method: 'PATCH', body: { status } }),
  receive: (id: string, lines: Array<{ lineId: string; quantityReceivedNow: number }>) =>
    request<{ ok: boolean }>(`/purchase-orders/${id}/receive`, { method: 'POST', body: { lines } }),
};

export type VehicleModelDto = {
  id: string;
  name: string;
  makeId: string;
};

export type VehicleMakeDto = {
  id: string;
  name: string;
  models: VehicleModelDto[];
};

export const vehicleMakes = {
  list: () => request<{ makes: VehicleMakeDto[] }>('/vehicle-makes'),
  create: (body: { name: string }) =>
    request<VehicleMakeDto>('/vehicle-makes', { method: 'POST', body }),
  update: (id: string, body: { name?: string }) =>
    request<VehicleMakeDto>(`/vehicle-makes/${id}`, { method: 'PATCH', body }),
  delete: (id: string) =>
    request<{ ok: boolean }>(`/vehicle-makes/${id}`, { method: 'DELETE' }),
  createModel: (makeId: string, body: { name: string }) =>
    request<VehicleModelDto>(`/vehicle-makes/${makeId}/models`, { method: 'POST', body }),
  updateModel: (makeId: string, modelId: string, body: { name?: string }) =>
    request<VehicleModelDto>(`/vehicle-makes/${makeId}/models/${modelId}`, { method: 'PATCH', body }),
  deleteModel: (makeId: string, modelId: string) =>
    request<{ ok: boolean }>(`/vehicle-makes/${makeId}/models/${modelId}`, { method: 'DELETE' }),
};

export type StockMovementDto = {
  id: string;
  partId: string;
  partCode?: string;
  partName?: string;
  type: string;
  quantity: number;
  referenceId?: string | null;
  referenceLabel?: string | null;
  unitCost?: number | null;
  createdAt: string;
};

export const stockMovements = {
  list: () => request<{ movements: StockMovementDto[] }>('/stock-movements'),
  create: (body: { partId: string; type: 'purchase' | 'issue_to_job' | 'return'; quantity: number; referenceId?: string; referenceLabel?: string; unitCost?: number }) =>
    request<StockMovementDto>('/stock-movements', { method: 'POST', body }),
};

export type RecurringContractDto = {
  id: string;
  customerId: string;
  customerName?: string;
  vehicleId?: string | null;
  description: string;
  amount: number;
  frequency: 'monthly' | 'quarterly' | 'yearly' | string;
  nextDueDate: string;
  createdAt: string;
};

export const recurringContracts = {
  list: () => request<{ contracts: RecurringContractDto[] }>('/recurring-contracts'),
  create: (body: { customerId: string; description: string; amount: number; frequency: 'monthly' | 'quarterly' | 'yearly'; nextDueDate: string }) =>
    request<RecurringContractDto>('/recurring-contracts', { method: 'POST', body }),
};

export type ReminderDto = {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  vehicleId?: string | null;
  vehicleRegistrationNo?: string | null;
  vehicleLabel?: string | null;
  type: string;
  dueDate: string;
  title: string;
  description?: string | null;
  createdAt: string;
};

export type CreateReminderBody = {
  customerId: string;
  vehicleId?: string | null;
  type?: 'service_due' | 'warranty_expiry' | 'recall' | 'other';
  dueDate: string;
  title: string;
  description?: string | null;
};

export const reminders = {
  list: (customerId?: string) =>
    request<{ reminders: ReminderDto[] }>(`/reminders${customerId ? `?customerId=${encodeURIComponent(customerId)}` : ''}`),
  create: (body: CreateReminderBody) => request<ReminderDto>('/reminders', { method: 'POST', body }),
  remove: (id: string) => request<{ ok: boolean }>(`/reminders/${id}`, { method: 'DELETE' }),
};

export function publicEstimateUrl(estimateId: string): string {
  const base = (process.env.EXPO_PUBLIC_WEB_URL || 'https://autocare.sptechsolution.com').trim().replace(/\/$/, '');
  return `${base}/public/estimate/${estimateId}`;
}

export function publicInvoiceUrl(invoiceId: string): string {
  const base = (process.env.EXPO_PUBLIC_WEB_URL || 'https://autocare.sptechsolution.com').trim().replace(/\/$/, '');
  return `${base}/public/invoice/${invoiceId}`;
}
