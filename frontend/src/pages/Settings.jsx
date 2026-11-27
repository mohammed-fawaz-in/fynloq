import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck, Download, KeyRound, Trash2, Copy, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import api, { errMsg } from '../services/api.js';
import { Card, Confirm, Field, Modal, PageHeader, Spinner } from '../components/ui.jsx';

function TwoFactorCard() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [setup, setSetup] = useState(null);      // { secret, qr }
  const [codes, setCodes] = useState(null);      // backup codes, shown once
  const [code, setCode] = useState('');
  const [off, setOff] = useState(false);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const start = async () => {
    setBusy(true); setErr('');
    try { const { data } = await api.post('/auth/2fa/setup'); setSetup(data.data); setCode(''); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const enable = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const { data } = await api.post('/auth/2fa/enable', { code }); setSetup(null); setCodes(data.data.backupCodes); await refresh(); }
    catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  };
  const disable = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api.post('/auth/2fa/disable', { password: pw, code }); setOff(false); setPw(''); setCode(''); await refresh(); toast.success('Two-factor login turned off.'); }
    catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  };
  const copy = () => navigator.clipboard?.writeText(codes.join('\n')).then(() => toast.success('Copied.'), () => toast.error('Could not copy.'));

  return (
    <Card>
      <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-accent" aria-hidden />Two-factor login</h2>
      <p className="mt-1 text-sm text-muted">Adds a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy…) when you log in. Free, no SMS.</p>
      <p className="mt-3 text-sm">Status: <strong className={user.totpEnabled ? 'text-ok' : 'text-warn'}>{user.totpEnabled ? 'On' : 'Off'}</strong></p>
      {user.totpEnabled
        ? (user.isAdmin ? <p className="mt-3 text-sm text-muted">Required for admin accounts.</p> : <button className="btn-soft mt-4" onClick={() => { setErr(''); setOff(true); }}>Turn off</button>)
        : <button className="btn-primary mt-4" onClick={start} disabled={busy}>{busy && <Spinner />}Set up</button>}

      {setup && (
        <Modal title="Set up two-factor login" onClose={() => setSetup(null)}>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted">
            <li>Open your authenticator app and scan this code (or type the key).</li>
            <li>Enter the 6-digit code it shows.</li>
          </ol>
          <div className="my-4 flex flex-col items-center gap-3">
            {setup.qr && <img src={setup.qr} alt="QR code for your authenticator app" className="h-44 w-44 rounded-ctl bg-white p-2" />}
            <code className="break-all rounded-ctl bg-white px-3 py-2 text-sm tracking-wider">{setup.secret}</code>
          </div>
          <form onSubmit={enable} className="space-y-3">
            <Field label="6-digit code" htmlFor="tcode"><input id="tcode" inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="field tracking-widest" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
            {err && <p role="alert" className="text-sm text-bad">{err}</p>}
            <button className="btn-primary w-full" disabled={busy || code.replace(/\s/g, '').length < 6}>{busy && <Spinner />}Turn on</button>
          </form>
        </Modal>
      )}

      {codes && (
        <Modal title="Save your backup codes" onClose={() => setCodes(null)}>
          <p className="flex items-start gap-2 text-sm"><ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warn" aria-hidden />Each code works once if you lose your phone. They are shown only now. Store them somewhere safe (a password manager).</p>
          <ul className="my-4 grid grid-cols-2 gap-2 font-mono text-sm">{codes.map((c) => <li key={c} className="neu-inset px-3 py-2 text-center">{c}</li>)}</ul>
          <div className="flex justify-end gap-3">
            <button className="btn-soft" onClick={copy}><Copy className="h-4 w-4" aria-hidden />Copy</button>
            <button className="btn-primary" onClick={() => setCodes(null)}>I saved them</button>
          </div>
        </Modal>
      )}

      {off && (
        <Modal title="Turn off two-factor login" onClose={() => setOff(false)}>
          <form onSubmit={disable} className="space-y-3">
            <Field label="Password" htmlFor="offpw"><input id="offpw" type="password" autoComplete="current-password" className="field" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
            <Field label="Authenticator or backup code" htmlFor="offcode"><input id="offcode" autoComplete="one-time-code" className="field" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
            {err && <p role="alert" className="text-sm text-bad">{err}</p>}
            <button className="btn-danger w-full" disabled={busy || !pw || !code}>{busy && <Spinner />}Turn off</button>
          </form>
        </Modal>
      )}
    </Card>
  );
}

function PasswordCard() {
  const toast = useToast();
  const [v, setV] = useState({ currentPassword: '', newPassword: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api.post('/auth/change-password', v); setV({ currentPassword: '', newPassword: '' }); toast.success('Password changed. Other devices were signed out.'); }
    catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  };
  return (
    <Card>
      <h2 className="flex items-center gap-2 font-semibold"><KeyRound className="h-5 w-5 text-accent" aria-hidden />Change password</h2>
      <form onSubmit={submit} className="mt-3 space-y-3">
        <Field label="Current password" htmlFor="cp"><input id="cp" type="password" autoComplete="current-password" className="field" value={v.currentPassword} onChange={(e) => setV({ ...v, currentPassword: e.target.value })} /></Field>
        <Field label="New password" htmlFor="np"><input id="np" type="password" autoComplete="new-password" className="field" value={v.newPassword} onChange={(e) => setV({ ...v, newPassword: e.target.value })} />
          <p className="mt-1 text-xs text-muted">At least 10 characters with upper-case, lower-case and a number.</p></Field>
        {err && <p role="alert" className="text-sm text-bad">{err}</p>}
        <button className="btn-soft" disabled={busy || !v.currentPassword || !v.newPassword}>{busy && <Spinner />}Update password</button>
      </form>
    </Card>
  );
}

function DeleteCard() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ password: '', code: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api.delete('/auth/account', { data: { password: v.password, code: v.code || undefined } }); await logout(); toast.success('Your account and data were deleted.'); nav('/'); }
    catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  };
  if (user.isAdmin) return null;
  return (
    <Card>
      <h2 className="flex items-center gap-2 font-semibold"><Trash2 className="h-5 w-5 text-bad" aria-hidden />Delete my account</h2>
      <p className="mt-1 text-sm text-muted">Permanently removes your profile, transactions, budgets and AI chats. Export your data first if you want a copy.</p>
      <button className="btn-soft mt-4 text-bad" onClick={() => setOpen(true)}>Delete account…</button>
      {open && (
        <Modal title="Delete your account?" onClose={() => setOpen(false)}>
          <form onSubmit={submit} className="space-y-3">
            <p className="text-sm text-muted">This cannot be undone. Enter your password to confirm.</p>
            <Field label="Password" htmlFor="dpw"><input id="dpw" type="password" autoComplete="current-password" className="field" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} /></Field>
            {user.totpEnabled && <Field label="Authenticator or backup code" htmlFor="dcode"><input id="dcode" autoComplete="one-time-code" className="field" value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} /></Field>}
            {err && <p role="alert" className="text-sm text-bad">{err}</p>}
            <button className="btn-danger w-full" disabled={busy || !v.password || (user.totpEnabled && !v.code)}>{busy && <Spinner />}Delete everything</button>
          </form>
        </Modal>
      )}
    </Card>
  );
}

export default function Settings() {
  const { user, logout, logoutAll } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [confirmAll, setConfirmAll] = useState(false);

  const out = async () => { await logout(); nav('/'); };
  const outAll = async () => { try { await logoutAll(); nav('/login'); } catch { toast.error('Could not sign out everywhere. Try again.'); } };

  return (
    <>
      <PageHeader title="Settings" subtitle="Your account, security and data" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card>
            <h2 className="font-semibold">Account</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div><dt className="text-muted">Name</dt><dd className="font-medium">{user.name}</dd></div>
              <div><dt className="text-muted">Email</dt><dd className="font-medium">{user.email}</dd></div>
              <div><dt className="text-muted">Plan</dt><dd className="font-medium">Free — all features included</dd></div>
            </dl>
            <div className="mt-5 flex flex-wrap gap-3">
              <button className="btn-soft" onClick={out}><LogOut className="h-4 w-4" aria-hidden />Log out</button>
              <a className="btn-soft" href="/api/export/transactions"><Download className="h-4 w-4" aria-hidden />Export my data</a>
              {user.isAdmin && <Link className="btn-soft" to="/app/admin"><ShieldCheck className="h-4 w-4" aria-hidden />Admin panel</Link>}
            </div>
          </Card>
          <PasswordCard />
          <Card>
            <h2 className="flex items-center gap-2 font-semibold"><ShieldAlert className="h-5 w-5 text-warn" aria-hidden />Sessions</h2>
            <p className="mt-1 text-sm text-muted">Signed in on a shared or lost device? End every active session on all devices.</p>
            <button className="btn-soft mt-4" onClick={() => setConfirmAll(true)}>Log out everywhere</button>
          </Card>
        </div>
        <div className="space-y-6">
          <TwoFactorCard />
          <DeleteCard />
        </div>
      </div>
      {confirmAll && <Confirm title="Log out everywhere?" text="You will be signed out on this and every other device." confirmLabel="Log out everywhere" onConfirm={outAll} onClose={() => setConfirmAll(false)} />}
    </>
  );
}
