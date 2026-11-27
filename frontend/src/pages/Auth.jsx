import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { MailCheck, CheckCircle2, XCircle } from 'lucide-react';
import { Logo, Field, Spinner } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import api, { errMsg } from '../services/api.js';

export function Shell({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex justify-center" aria-label="Fynloq home"><Logo /></Link>
        <div className="neu-card p-6 sm:p-8">
          <h1 className="text-2xl font-bold">{title}</h1>
          {subtitle && <p className="mb-6 mt-1 text-sm text-muted">{subtitle}</p>}
          {children}
        </div>
        {footer && <p className="mt-5 text-center text-sm text-muted">{footer}</p>}
      </div>
    </div>
  );
}

function useForm(initial, submit) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return {
    v, err, busy, setV,
    set: (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value })),
    onSubmit: async (e) => {
      e.preventDefault(); setErr(''); setBusy(true);
      try { await submit(v); } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
    },
  };
}

const PW_HINT = 'At least 10 characters with upper-case, lower-case and a number.';

export function Login() {
  const { login, login2fa } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [mfa, setMfa] = useState(null); // { mfaToken } while waiting for the authenticator code
  const done = () => nav(loc.state?.from || '/app', { replace: true });

  const f = useForm({ email: '', password: '' }, async (v) => {
    const r = await login(v.email, v.password);
    if (r) setMfa(r); else done();
  });
  const g = useForm({ code: '' }, async (v) => {
    try { await login2fa(mfa.mfaToken, v.code); done(); }
    catch (ex) { if (ex.response?.data?.error?.code === 'MFA_EXPIRED') { setMfa(null); } throw ex; }
  });

  if (mfa) {
    return (
      <Shell title="Two-factor check" subtitle="Enter the 6-digit code from your authenticator app, or a backup code." footer={<button className="font-semibold text-accent" onClick={() => setMfa(null)}>Back to log in</button>}>
        <form onSubmit={g.onSubmit} className="space-y-4" noValidate>
          <Field label="Code" htmlFor="code"><input id="code" autoFocus inputMode="text" autoComplete="one-time-code" className="field tracking-widest" value={g.v.code} onChange={g.set('code')} /></Field>
          {g.err && <p role="alert" className="text-sm text-bad">{g.err}</p>}
          <button className="btn-primary w-full" disabled={g.busy || !g.v.code.trim()}>{g.busy && <Spinner />}Verify and log in</button>
        </form>
      </Shell>
    );
  }
  return (
    <Shell title="Welcome back" subtitle="Log in to your Fynloq account." footer={<>New here? <Link className="font-semibold text-accent" to="/register">Create a free account</Link></>}>
      <form onSubmit={f.onSubmit} className="space-y-4" noValidate>
        <Field label="Email" htmlFor="email"><input id="email" type="email" autoComplete="email" required className="field" value={f.v.email} onChange={f.set('email')} /></Field>
        <Field label="Password" htmlFor="password"><input id="password" type="password" autoComplete="current-password" required className="field" value={f.v.password} onChange={f.set('password')} /></Field>
        {f.err && <p role="alert" className="text-sm text-bad">{f.err}</p>}
        <button className="btn-primary w-full" disabled={f.busy}>{f.busy && <Spinner />}Log in</button>
        <p className="text-center text-sm"><Link className="font-medium text-accent" to="/forgot-password">Forgot your password?</Link></p>
      </form>
    </Shell>
  );
}

export function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const f = useForm({ name: '', email: '', password: '' }, async (v) => {
    const r = await register(v.name, v.email, v.password);
    nav('/verify-pending', { replace: true, state: { emailSent: r.emailSent } });
  });
  return (
    <Shell title="Create your free account" subtitle="Free to use. No card needed." footer={<>Already have an account? <Link className="font-semibold text-accent" to="/login">Log in</Link></>}>
      <form onSubmit={f.onSubmit} className="space-y-4" noValidate>
        <Field label="Full name" htmlFor="name"><input id="name" autoComplete="name" required className="field" value={f.v.name} onChange={f.set('name')} /></Field>
        <Field label="Email" htmlFor="email"><input id="email" type="email" autoComplete="email" required className="field" value={f.v.email} onChange={f.set('email')} /></Field>
        <Field label="Password" htmlFor="password"><input id="password" type="password" autoComplete="new-password" required className="field" value={f.v.password} onChange={f.set('password')} aria-describedby="pw-hint" />
          <p id="pw-hint" className="mt-1 text-xs text-muted">{PW_HINT}</p></Field>
        {f.err && <p role="alert" className="text-sm text-bad">{f.err}</p>}
        <button className="btn-primary w-full" disabled={f.busy}>{f.busy && <Spinner />}Create account</button>
        <p className="text-center text-xs text-muted">By signing up you agree to our <Link className="underline" to="/legal#terms">Terms</Link> and <Link className="underline" to="/legal#privacy">Privacy Policy</Link>. Fynloq gives budgeting insights, not financial advice.</p>
      </form>
    </Shell>
  );
}

export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const f = useForm({ email: '' }, async (v) => { await api.post('/auth/forgot', { email: v.email }); setSent(true); });
  return (
    <Shell title="Reset your password" subtitle="We'll email you a link that works once for 30 minutes." footer={<Link className="font-semibold text-accent" to="/login">Back to log in</Link>}>
      {sent ? (
        <p role="status" className="rounded-ctl bg-sky-50 p-4 text-sm">If that email has an account, a reset link is on its way. Check your inbox and spam folder.</p>
      ) : (
        <form onSubmit={f.onSubmit} className="space-y-4" noValidate>
          <Field label="Email" htmlFor="email"><input id="email" type="email" autoComplete="email" required className="field" value={f.v.email} onChange={f.set('email')} /></Field>
          {f.err && <p role="alert" className="text-sm text-bad">{f.err}</p>}
          <button className="btn-primary w-full" disabled={f.busy || !f.v.email}>{f.busy && <Spinner />}Send reset link</button>
        </form>
      )}
    </Shell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const nav = useNavigate();
  const toast = useToast();
  const { logout } = useAuth();
  const [local, setLocal] = useState('');
  const f = useForm({ password: '', again: '' }, async (v) => {
    setLocal('');
    if (v.password !== v.again) { setLocal('The two passwords do not match.'); return; }
    await api.post('/auth/reset', { token, password: v.password });
    await logout();
    toast.success('Password changed. Please log in.');
    nav('/login', { replace: true });
  });
  const err = local || f.err;
  return (
    <Shell title="Choose a new password" subtitle={PW_HINT} footer={<Link className="font-semibold text-accent" to="/forgot-password">Need a new link?</Link>}>
      <form onSubmit={f.onSubmit} className="space-y-4" noValidate>
        <Field label="New password" htmlFor="pw"><input id="pw" type="password" autoComplete="new-password" className="field" value={f.v.password} onChange={f.set('password')} /></Field>
        <Field label="Repeat new password" htmlFor="pw2"><input id="pw2" type="password" autoComplete="new-password" className="field" value={f.v.again} onChange={f.set('again')} /></Field>
        {err && <p role="alert" className="text-sm text-bad">{err}</p>}
        <button className="btn-primary w-full" disabled={f.busy || !token}>{f.busy && <Spinner />}Change password</button>
      </form>
    </Shell>
  );
}

/** Landing page of the link in the verification email. */
export function VerifyEmail() {
  const [params] = useSearchParams();
  const { refresh, user } = useAuth();
  const [state, setState] = useState('working'); // working | ok | fail
  const [msg, setMsg] = useState('');
  const ran = useRef(false); // the link is single-use, so only ever call once
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    api.post('/auth/verify-email', { token: params.get('token') || '' })
      .then(() => { setState('ok'); return refresh(); })
      .catch((e) => { setState('fail'); setMsg(errMsg(e)); });
  }, [params, refresh]);
  return (
    <Shell title="Email confirmation">
      {state === 'working' && <p className="flex items-center gap-2 text-muted"><Spinner />Confirming…</p>}
      {state === 'ok' && (<><p className="flex items-center gap-2 font-medium text-ok"><CheckCircle2 className="h-5 w-5" aria-hidden />Your email is confirmed.</p>
        <Link to={user ? '/app' : '/login'} className="btn-primary mt-5 w-full">{user ? 'Open Fynloq' : 'Log in'}</Link></>)}
      {state === 'fail' && (<><p role="alert" className="flex items-start gap-2 text-bad"><XCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />{msg}</p>
        <Link to={user ? '/verify-pending' : '/login'} className="btn-soft mt-5 w-full">{user ? 'Send a new link' : 'Log in to request a new link'}</Link></>)}
    </Shell>
  );
}

/** Shown to signed-in users until they confirm their email. */
export function VerifyPending() {
  const { user, logout, refresh } = useAuth();
  const loc = useLocation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [mailFailed, setMailFailed] = useState(loc.state?.emailSent === false);
  const resend = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/auth/resend-verification');
      if (data.data?.alreadyVerified) await refresh();
      else if (data.data?.emailSent) { setMailFailed(false); toast.success('Verification email sent.'); }
      else setMailFailed(true);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Shell title="Check your email" footer={<button className="font-semibold text-accent" onClick={logout}>Use a different account</button>}>
      <div className="flex items-start gap-3">
        <span className="neu-inset grid h-11 w-11 shrink-0 place-items-center text-accent"><MailCheck className="h-5 w-5" aria-hidden /></span>
        <p className="text-sm text-muted">We sent a confirmation link to <strong className="text-ink">{user?.email}</strong>. Click it to start using Fynloq. The link is valid for 24 hours; check your spam folder too.</p>
      </div>
      {mailFailed && <p role="alert" className="mt-4 rounded-ctl bg-amber-50 p-3 text-sm text-warn">The email could not be sent right now. Try “Resend” in a moment.</p>}
      <button className="btn-primary mt-6 w-full" onClick={resend} disabled={busy}>{busy && <Spinner />}Resend email</button>
      <button className="btn-soft mt-3 w-full" onClick={refresh}>I’ve confirmed — continue</button>
    </Shell>
  );
}
