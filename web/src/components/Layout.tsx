import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useBranch } from '../context/BranchContext';
import { canAccess } from '../utils/roleAccess';
import type { AppSection } from '../utils/roleAccess';

// SVG icon components
const icons: Record<string, string> = {
  dashboard: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>`,
  jobs: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>`,
  billing: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>`,
  customers: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  estimates: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`,
  inventory: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>`,
  procurement: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h18"/><path d="M6 7l1.5 12h9L18 7"/><path d="M9 11h6"/><path d="M12 3v4"/></svg>`,
  payments: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>`,
  reports: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
  communications: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  servicereminders: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  settings: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93l-1.41 1.41M4.93 4.93l1.41 1.41M19.07 19.07l-1.41-1.41M4.93 19.07l1.41-1.41M12 2v2M12 20v2M2 12h2M20 12h2"/></svg>`,
  users: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>`,
  profile: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>`,
  creditnotes: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/><line x1="9" y1="11" x2="11" y2="11"/></svg>`,
  logout: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  vehiclemakes: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13" rx="2"/><path d="M16 8h4l3 5v3h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>`,
  branches: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/></svg>`,
  insurance: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  more: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>`,
};

function NavIcon({ name }: { name: string }) {
  return (
    <span
      className="sidebar-nav-icon"
      dangerouslySetInnerHTML={{ __html: icons[name] ?? '' }}
    />
  );
}

const mainNav: Array<{ to: string; end: boolean; label: string; icon: string; section: AppSection }> = [
  { to: '/app/dashboard', end: true, label: 'Dashboard', icon: 'dashboard', section: 'dashboard' },
  { to: '/app/jobs', end: false, label: 'Jobs', icon: 'jobs', section: 'jobs' },
  { to: '/app/billing', end: true, label: 'Billing', icon: 'billing', section: 'billing' },
  { to: '/app/customers', end: false, label: 'Customers', icon: 'customers', section: 'customers' },
  { to: '/app/estimates', end: true, label: 'Estimates', icon: 'estimates', section: 'estimates' },
  { to: '/app/inventory', end: true, label: 'Inventory', icon: 'inventory', section: 'inventory' },
  { to: '/app/procurement', end: true, label: 'Procurement', icon: 'procurement', section: 'procurement' },
  { to: '/app/payments',      end: true,  label: 'Payments',           icon: 'payments',         section: 'payments' },
  { to: '/app/credit-notes',  end: true,  label: 'Credit Notes',       icon: 'creditnotes',      section: 'creditNotes' },
  { to: '/app/reports',       end: true,  label: 'Reports',            icon: 'reports',          section: 'reports' },
  { to: '/app/communications',end: true,  label: 'Communications',     icon: 'communications',   section: 'communications' },
  { to: '/app/service-reminders', end: true,  label: 'Service Reminders',  icon: 'servicereminders', section: 'serviceReminders' },
];

const adminNav: Array<{ to: string; end: boolean; label: string; icon: string; section: AppSection }> = [
  { to: '/app/users', end: true, label: 'Users', icon: 'users', section: 'users' },
  { to: '/app/vehicle-makes', end: true, label: 'Vehicle Makes', icon: 'vehiclemakes', section: 'vehicleMakes' },
  { to: '/app/insurance', end: true, label: 'Insurance', icon: 'insurance', section: 'insurance' },
  { to: '/app/branches', end: true, label: 'Branches', icon: 'branches', section: 'branches' },
];

const accountNav: Array<{ to: string; end: boolean; label: string; icon: string; section: AppSection }> = [
  { to: '/app/settings', end: true, label: 'Settings', icon: 'settings', section: 'settings' },
  { to: '/app/profile', end: true, label: 'My Profile', icon: 'profile', section: 'profile' },
];

function fallbackTitle(pathname: string): string {
  if (pathname.startsWith('/app/jobs/new')) return 'New Job Card';
  if (/^\/app\/jobs\/[^/]+$/.test(pathname)) return 'Job';
  if (pathname.startsWith('/app/jobs')) return 'Job Cards';
  if (pathname.startsWith('/app/customers/new')) return 'Add Customer';
  if (/^\/app\/customers\/[^/]+$/.test(pathname)) return 'Customer';
  if (pathname.startsWith('/app/customers')) return 'Customers';
  if (pathname.startsWith('/app/dashboard')) return 'Dashboard';
  if (pathname.startsWith('/app/billing')) return 'Billing';
  if (pathname.startsWith('/app/estimates')) return 'Estimates';
  if (pathname.startsWith('/app/inventory')) return 'Inventory';
  if (pathname.startsWith('/app/procurement')) return 'Procurement';
  if (pathname.startsWith('/app/payments')) return 'Payments';
  if (pathname.startsWith('/app/credit-notes')) return 'Credit Notes';
  if (pathname.startsWith('/app/reports')) return 'Reports';
  if (pathname.startsWith('/app/communications')) return 'Communications';
  if (pathname.startsWith('/app/service-reminders')) return 'Service Reminders';
  if (pathname.startsWith('/app/users')) return 'Users';
  if (pathname.startsWith('/app/vehicle-makes')) return 'Vehicle Makes & Models';
  if (pathname.startsWith('/app/insurance')) return 'Insurance Companies';
  if (pathname.startsWith('/app/branches')) return 'Branches';
  if (pathname.startsWith('/app/subscription')) return 'My Subscription';
  if (pathname.startsWith('/app/settings')) return 'Settings';
  if (pathname.startsWith('/app/profile')) return 'My Profile';
  return 'AutoCare';
}

export default function Layout() {
  const { user, logout, subscription, subscriptionLoading, subscriptionError, refreshSubscription } = useAuth();
  const { branches, selectedBranchId, setSelectedBranchId } = useBranch();
  const portalLocked = !subscriptionLoading && subscription?.canUse !== true && subscription?.active !== true;
  const readOnly = subscription?.canWrite === false && !portalLocked;
  const trialReminder = subscription?.reminderDays;
  const navigate = useNavigate();
  const location = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const branchMenuRef = useRef<HTMLDivElement>(null);
  const branchTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [branchMenuStyle, setBranchMenuStyle] = useState<CSSProperties>({});
  const [moreOpen, setMoreOpen] = useState(false);
  const branchLocked = user?.role !== 'admin' && Boolean(user?.branchId);
  const selectedBranchLabel = selectedBranchId === 'all'
    ? 'All branches'
    : branches.find((branch) => branch.id === selectedBranchId)?.name ?? 'Select branch';
  const visibleMainNav = mainNav.filter((item) => canAccess(user?.role, item.section));
  const visibleAdminNav = adminNav.filter((item) => canAccess(user?.role, item.section));
  const visibleAccountNav = accountNav.filter((item) => canAccess(user?.role, item.section));
  const mobilePrimaryNav = visibleMainNav.filter((item) =>
    ['/app/dashboard', '/app/jobs', '/app/billing'].includes(item.to)
  );
  const mobileMoreSections = [
    {
      label: 'More',
      items: visibleMainNav.filter((item) =>
        !['/app/dashboard', '/app/jobs', '/app/billing'].includes(item.to)
      ),
    },
    { label: 'Admin', items: visibleAdminNav },
    {
      label: 'Account',
      items: [
        ...(visibleAccountNav.length > 0
          ? [{ to: '/app/subscription', end: true, label: 'Subscription', icon: 'payments', section: 'profile' as AppSection }]
          : []),
        ...visibleAccountNav,
      ],
    },
  ].filter((section) => section.items.length > 0);
  const initials = user?.name
    ? user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : user?.email?.[0]?.toUpperCase() ?? 'U';

  const handleLogout = () => {
    setProfileOpen(false);
    logout();
    navigate('/login');
  };

  const retrySubscription = () => {
    void refreshSubscription().catch((error: unknown) => {
      console.error('Unable to reload subscription access:', error);
    });
  };

  useEffect(() => {
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!profileOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!profileMenuRef.current?.contains(event.target as Node)) setProfileOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [profileOpen]);

  useEffect(() => {
    setBranchMenuOpen(false);
  }, [location.pathname, selectedBranchId]);

  useEffect(() => {
    if (!branchMenuOpen) return;
    const updatePosition = () => {
      const rect = branchTriggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      setBranchMenuStyle({
        position: 'fixed',
        top: rect.bottom + 4,
        left: rect.left,
        width: Math.max(rect.width, 220),
        zIndex: 40,
      });
    };
    updatePosition();
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (branchMenuRef.current?.contains(target) || branchTriggerRef.current?.contains(target)) return;
      setBranchMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setBranchMenuOpen(false);
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [branchMenuOpen]);

  return (
    <div className="app">
      <aside className="sidebar">
        {/* Brand */}
        <div className="sidebar-brand">
          <a href={portalLocked ? '/app/subscription' : '/app/dashboard'}>
            <img src="/logo-full.png" alt="AutoCare" className="brand-wordmark" />
          </a>
          {!portalLocked && branches.length > 0 ? (
            <div className="branch-switcher">
              <span className="branch-switcher-label">Branch</span>
              <button
                type="button"
                className="branch-switcher-trigger"
                aria-haspopup="listbox"
                aria-expanded={branchMenuOpen}
                aria-label="Branch"
                disabled={branchLocked}
                title={selectedBranchLabel}
                onClick={(event) => {
                  if (branchLocked) return;
                  branchTriggerRef.current = event.currentTarget;
                  setBranchMenuOpen((open) => !open);
                }}
              >
                <span className="branch-switcher-name">{selectedBranchLabel}</span>
                <span className="branch-switcher-caret" aria-hidden="true">▾</span>
              </button>
              {branchMenuOpen
                ? createPortal(
                  <div
                    ref={branchMenuRef}
                    className="branch-switcher-menu"
                    role="listbox"
                    aria-label="Branch"
                    style={branchMenuStyle}
                  >
                    {user?.role === 'admin' && branches.length > 1 ? (
                      <button
                        type="button"
                        role="option"
                        aria-selected={selectedBranchId === 'all'}
                        className={selectedBranchId === 'all' ? 'on' : ''}
                        onClick={() => setSelectedBranchId('all')}
                      >
                        All branches
                      </button>
                    ) : null}
                    {branches.map((branch) => (
                      <button
                        key={branch.id}
                        type="button"
                        role="option"
                        aria-selected={selectedBranchId === branch.id}
                        className={selectedBranchId === branch.id ? 'on' : ''}
                        onClick={() => setSelectedBranchId(branch.id)}
                      >
                        {branch.name}
                      </button>
                    ))}
                  </div>,
                  document.body,
                )
                : null}
            </div>
          ) : null}
        </div>

        {/* Main nav */}
        <nav className="sidebar-nav">
          {portalLocked ? (
            <>
              <span className="sidebar-section-label">Access</span>
              <NavLink to="/app/subscription" className={({ isActive }) => (isActive ? 'active' : '')}>
                <NavIcon name="payments" />
                Subscription
              </NavLink>
              <NavLink to="/app/settings" className={({ isActive }) => (isActive ? 'active' : '')}>
                <NavIcon name="settings" />
                Settings
              </NavLink>
            </>
          ) : (
          <>
          <span className="sidebar-section-label">Main</span>
          {visibleMainNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? 'active' : '')}
            >
              <NavIcon name={item.icon} />
              {item.label}
            </NavLink>
          ))}

          {visibleAdminNav.length > 0 && (
            <>
              <span className="sidebar-section-label" style={{ marginTop: 8 }}>Admin</span>
              {visibleAdminNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => (isActive ? 'active' : '')}
                >
                  <NavIcon name={item.icon} />
                  {item.label}
                </NavLink>
              ))}
            </>
          )}

          {visibleAccountNav.length > 0 && (
            <>
              <span className="sidebar-section-label" style={{ marginTop: 8 }}>Account</span>
              <NavLink to="/app/subscription" className={({ isActive }) => (isActive ? 'active' : '')}>
                <NavIcon name="payments" />
                Subscription
              </NavLink>
              {visibleAccountNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => (isActive ? 'active' : '')}
                >
                  <NavIcon name={item.icon} />
                  {item.label}
                </NavLink>
              ))}
            </>
          )}
          </>
          )}
        </nav>
      </aside>

      <main className="main">
        <header className="app-topbar">
          <div id="app-topbar-left" className="app-topbar-left">
            <div className="app-topbar-heading app-topbar-fallback">
              <div className="app-topbar-copy">
                <h1 className="page-title">{fallbackTitle(location.pathname)}</h1>
              </div>
            </div>
          </div>
          <div className="app-topbar-right">
            {branches.length > 0 && !portalLocked ? (
              <button
                type="button"
                className="mobile-branch-switcher"
                aria-haspopup="listbox"
                aria-expanded={branchMenuOpen}
                aria-label={`Branch: ${selectedBranchLabel}`}
                disabled={branchLocked}
                onClick={(event) => {
                  if (branchLocked) return;
                  branchTriggerRef.current = event.currentTarget;
                  setBranchMenuOpen((open) => !open);
                }}
              >
                <span>{selectedBranchLabel}</span>
                <span aria-hidden="true">▾</span>
              </button>
            ) : null}
            <div id="app-topbar-actions" className="app-topbar-actions" />
            <div className="app-profile-menu" ref={profileMenuRef}>
              <button
                type="button"
                className="app-profile-trigger"
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-label="Account menu"
                onClick={() => setProfileOpen((open) => !open)}
              >
                <span className="sidebar-user-avatar">{initials}</span>
              </button>
              {profileOpen ? (
                <div className="app-profile-dropdown" role="menu">
                  <div className="app-profile-dropdown-user">
                    <div className="app-topbar-user-name">{user?.name ?? user?.email}</div>
                    <div className="app-topbar-user-role">{user?.role ?? 'Staff'}</div>
                  </div>
                  <Link to="/app/profile" role="menuitem" onClick={() => setProfileOpen(false)}>
                    My Profile
                  </Link>
                  <button type="button" role="menuitem" onClick={handleLogout}>
                    <span dangerouslySetInnerHTML={{ __html: icons.logout }} />
                    Log out
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        {subscriptionError ? (
          <div className="subscription-banner warning" role="alert">
            Sign-in succeeded, but subscription access could not be loaded: {subscriptionError}
            <button type="button" className="subscription-retry" onClick={retrySubscription}>
              Retry
            </button>
          </div>
        ) : readOnly ? (
          <div className="subscription-banner warning">
            This garage is in read-only mode. Records are preserved. Subscribe to make changes.
          </div>
        ) : subscription?.accessMode === 'grace' ? (
          <div className="subscription-banner warning">
            Grace period: subscribe within 7 days to keep full access.
          </div>
        ) : trialReminder ? (
          <div className="subscription-banner">
            Your Professional trial ends in {trialReminder} day{trialReminder === 1 ? '' : 's'}.
          </div>
        ) : subscription?.subscription?.status === 'trialing' ? (
          <div className="subscription-banner">
            Professional trial is active until {new Date(subscription.subscription.endsAt).toLocaleDateString('en-IN')}.
          </div>
        ) : null}
        <Outlet key={selectedBranchId || 'default'} />
      </main>
      {!portalLocked ? (
        <>
          {moreOpen ? (
            <>
              <button
                type="button"
                className="mobile-menu-backdrop"
                aria-label="Close more menu"
                onClick={() => setMoreOpen(false)}
              />
              <nav className="mobile-more-panel" id="mobile-more-menu" aria-label="More app sections">
                <div className="mobile-more-heading">More</div>
                {mobileMoreSections.map((section) => (
                  <div className="mobile-more-section" key={section.label}>
                    <div className="mobile-more-section-label">{section.label}</div>
                    {section.items.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) => `mobile-more-link${isActive ? ' active' : ''}`}
                        onClick={() => setMoreOpen(false)}
                      >
                        <NavIcon name={item.icon} />
                        <span>{item.label}</span>
                        <span className="mobile-more-chevron" aria-hidden="true">›</span>
                      </NavLink>
                    ))}
                  </div>
                ))}
              </nav>
            </>
          ) : null}
          <nav className="mobile-bottom-nav" aria-label="Main navigation">
            {mobilePrimaryNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `mobile-tab-link${isActive ? ' active' : ''}`}
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </NavLink>
            ))}
            <button
              type="button"
              className={`mobile-tab-link${moreOpen ? ' active' : ''}`}
              aria-expanded={moreOpen}
              aria-controls="mobile-more-menu"
              onClick={() => setMoreOpen((open) => !open)}
            >
              <NavIcon name="more" />
              <span>More</span>
            </button>
          </nav>
        </>
      ) : null}
    </div>
  );
}
