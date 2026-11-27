import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { Spinner } from './components/ui.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import Landing from './pages/Landing.jsx';
import { Login, Register, ForgotPassword, ResetPassword, VerifyEmail, VerifyPending } from './pages/Auth.jsx';
import Overview from './pages/Overview.jsx';
import Transactions from './pages/Transactions.jsx';
import Budgets from './pages/Budgets.jsx';
import Settings from './pages/Settings.jsx';
import Legal from './pages/Legal.jsx';

// Charts and chat are heavier; load them only when opened.
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const Assistant = lazy(() => import('./pages/Assistant.jsx'));
const Admin = lazy(() => import('./pages/Admin.jsx'));

function Protected({ children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="grid min-h-screen place-items-center text-accent"><Spinner className="h-8 w-8" /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (!user.emailVerified) return <Navigate to="/verify-pending" replace />;
  return children;
}

// Needs a signed-in user whose email is NOT yet confirmed.
function PendingOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return user.emailVerified ? <Navigate to="/app" replace /> : children;
}

// UI convenience only: the server enforces admin access on every request.
function AdminOnly({ children }) {
  const { user } = useAuth();
  return user?.isAdmin ? children : <Navigate to="/app" replace />;
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to="/app" replace /> : children;
}

const Fallback = <div className="grid place-items-center py-20 text-accent"><Spinner className="h-7 w-7" /></div>;

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/legal" element={<Legal />} />
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
      <Route path="/forgot-password" element={<GuestOnly><ForgotPassword /></GuestOnly>} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/verify-pending" element={<PendingOnly><VerifyPending /></PendingOnly>} />
      <Route path="/app" element={<Protected><AppLayout /></Protected>}>
        <Route index element={<Overview />} />
        <Route path="transactions" element={<Transactions />} />
        <Route path="budgets" element={<Budgets />} />
        <Route path="analytics" element={<Suspense fallback={Fallback}><Analytics /></Suspense>} />
        <Route path="assistant" element={<Suspense fallback={Fallback}><Assistant /></Suspense>} />
        <Route path="settings" element={<Settings />} />
        <Route path="admin" element={<AdminOnly><Suspense fallback={Fallback}><Admin /></Suspense></AdminOnly>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
