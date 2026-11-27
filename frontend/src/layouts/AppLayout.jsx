import { NavLink, Outlet, Link } from 'react-router-dom';
import { LayoutDashboard, ArrowLeftRight, PiggyBank, BarChart3, Sparkles, Settings, ShieldCheck } from 'lucide-react';
import { Logo } from '../components/ui.jsx';
import { QuickAddProvider } from '../components/QuickAdd.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const NAV = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/app/budgets', label: 'Budgets', icon: PiggyBank },
  { to: '/app/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/app/assistant', label: 'AI Assistant', icon: Sparkles },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

export default function AppLayout() {
  const { user } = useAuth();
  const nav = user?.isAdmin ? [...NAV, { to: '/app/admin', label: 'Admin', icon: ShieldCheck }] : NAV;

  return (
    <QuickAddProvider>
    <div className="min-h-screen md:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col p-5 md:flex">
        <div className="neu-card flex h-full flex-col p-4">
          <Logo className="mb-8 px-2 pt-1" />
          <nav className="flex-1 space-y-1.5" aria-label="Main">
            {nav.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end}
                className={({ isActive }) => `flex min-h-[44px] items-center gap-3 rounded-ctl px-3.5 text-[15px] font-medium transition ${isActive ? 'bg-base text-accent shadow-pressed' : 'text-muted hover:text-ink hover:shadow-soft'}`}>
                <Icon className="h-5 w-5" aria-hidden />{label}
              </NavLink>
            ))}
          </nav>
          <div className="neu-inset mt-4 p-3">
            <p className="truncate text-sm font-semibold">{user?.name}</p>
            <p className="truncate text-xs text-muted">{user?.email}</p>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between bg-base/95 px-4 py-3 backdrop-blur md:hidden">
          <Logo />
          <div className="flex items-center gap-2">
            {user?.isAdmin && <Link to="/app/admin" aria-label="Admin panel" className="neu-flat grid h-10 w-10 place-items-center text-accent"><ShieldCheck className="h-5 w-5" aria-hidden /></Link>}
            <Link to="/app/settings" aria-label="Settings" className="neu-flat grid h-10 w-10 place-items-center text-sm font-bold text-accent">{user?.name?.[0]?.toUpperCase()}</Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-4 md:px-8 md:pb-12 md:pt-8">
          <Outlet />
        </main>

        {/* Mobile bottom navigation */}
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-base/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Main">
          <ul className="mx-auto flex max-w-md justify-between">
            {NAV.filter((n) => n.to !== '/app/settings').map(({ to, label, icon: Icon, end }) => (
              <li key={to} className="flex-1">
                <NavLink to={to} end={end}
                  className={({ isActive }) => `flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${isActive ? 'text-accent' : 'text-muted'}`}>
                  <Icon className="h-5 w-5" aria-hidden />{label === 'AI Assistant' ? 'AI' : label === 'Transactions' ? 'Activity' : label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
    </QuickAddProvider>
  );
}
