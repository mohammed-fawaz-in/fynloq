import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, ShieldCheck, Sparkles, UserPlus, Search, Ban, CircleCheck, LogOut, Trash2, MailCheck, Database, Mail, TriangleAlert } from 'lucide-react';
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer } from 'recharts';
import api, { errMsg } from '../services/api.js';
import useFetch from '../hooks/useFetch.js';
import { useToast } from '../context/ToastContext.jsx';
import { Card, Stat, PageHeader, Skeleton, ErrorBox, Modal, Spinner, Empty } from '../components/ui.jsx';
import { fmtDate } from '../utils/format.js';

function useAdminError(error) {
  // The server answers 403 ADMIN_2FA_REQUIRED until the admin has 2FA on AND signed in with a code.
  return /two-factor|authenticator|verified email/i.test(error || '');
}

export default function Admin() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState(null); // { user, action }
  const [confirmEmail, setConfirmEmail] = useState('');
  const [busy, setBusy] = useState(false);

  const stats = useFetch('/admin/stats');
  const users = useFetch(`/admin/users?page=${page}&pageSize=15${term ? `&q=${encodeURIComponent(term)}` : ''}`);
  const audit = useFetch('/admin/audit');
  const health = useFetch('/admin/health');
  const signups = useFetch('/admin/signups');

  if (useAdminError(stats.error)) {
    return (
      <>
        <PageHeader title="Admin" subtitle="Protected area" />
        <Card><p className="flex items-start gap-2 text-sm"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />{stats.error}</p>
          <Link to="/app/settings" className="btn-primary mt-4">Open security settings</Link></Card>
      </>
    );
  }

  const run = async () => {
    setBusy(true);
    try {
      const { user, action } = target;
      if (action === 'delete') await api.delete(`/admin/users/${user.id}`, { data: { confirmEmail } });
      else await api.post(`/admin/users/${user.id}/${action}`);
      toast.success('Done.');
      setTarget(null); setConfirmEmail('');
      users.reload(); stats.reload(); audit.reload(); health.reload();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  const s = stats.data;
  return (
    <>
      <PageHeader title="Admin" subtitle="Accounts and usage. Financial data is never shown here." />
      {stats.error ? <ErrorBox message={stats.error} onRetry={stats.reload} /> : !s ? <Skeleton className="h-28" /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Users" value={s.users.total} icon={Users} sub={`${s.users.verified} verified · ${s.users.disabled} disabled`} />
          <Stat label="New sign-ups" value={s.users.new24h} icon={UserPlus} sub={`${s.users.new7d} in the last 7 days`} />
          <Stat label="With 2FA" value={s.users.with2fa} icon={ShieldCheck} sub={`${s.transactions} transactions stored`} />
          <Stat label="AI today" value={`${s.ai.usedToday} / ${s.ai.poolDaily}`} icon={Sparkles} sub="Shared free pool (resets 5:30 AM IST)" />
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <h2 className="font-semibold">New sign-ups</h2><p className="mb-2 text-xs text-muted">Last 14 days</p>
          {!signups.data ? <Skeleton className="h-36" /> : (
            <div className="h-36" role="img" aria-label="Bar chart of sign-ups per day">
              <ResponsiveContainer><BarChart data={signups.data} margin={{ left: 0, right: 0, top: 4 }}>
                <XAxis dataKey="date" tickFormatter={(v) => v.slice(8)} tick={{ fontSize: 11, fill: '#5B6678' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => [v, 'Sign-ups']} labelFormatter={(v) => fmtDate(v)} cursor={{ fill: 'transparent' }} />
                <Bar dataKey="count" fill="#2F63D9" radius={[4, 4, 0, 0]} />
              </BarChart></ResponsiveContainer>
            </div>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="mb-3 font-semibold">System check</h2>
          {!health.data ? <Skeleton className="h-28" /> : (
            <ul className="space-y-2.5 text-sm">
              {[
                [Database, 'Database', health.data.database, health.data.database ? 'Connected' : 'Not reachable'],
                [Mail, 'Email sending', health.data.email.configured, health.data.email.configured ? `Provider: ${health.data.email.provider}` : 'Not configured; sign-ups cannot verify'],
                [Sparkles, 'AI (primary)', health.data.ai.primary, health.data.ai.primary ? 'Key set' : 'No key'],
                [Sparkles, 'AI (backup)', health.data.ai.fallback, health.data.ai.fallback ? 'Key set' : 'No key'],
              ].map(([Icon, label, ok, text]) => (
                <li key={label} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2"><Icon className="h-4 w-4 text-muted" aria-hidden />{label}</span>
                  <span className={`flex items-center gap-1.5 ${ok ? 'text-ok' : 'text-warn'}`}>{ok ? <CircleCheck className="h-4 w-4" aria-hidden /> : <TriangleAlert className="h-4 w-4" aria-hidden />}{text}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold">Users</h2>
          <form className="relative" onSubmit={(e) => { e.preventDefault(); setPage(1); setTerm(q.trim()); }}>
            <label htmlFor="usrch" className="sr-only">Search users</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input id="usrch" className="field pl-9 sm:w-72" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
        </div>
        {users.error ? <ErrorBox message={users.error} onRetry={users.reload} /> : !users.data ? <Skeleton className="h-48" /> : users.data.users.length === 0 ? <Empty title="No users found" /> : (
          <>
            <ul className="divide-y divide-line">
              {users.data.users.map((u) => (
                <li key={u.id} className="flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{u.name} {u.isAdmin && <span className="chip bg-sky-100 text-accent">admin</span>} {u.disabled && <span className="chip bg-red-50 text-bad">disabled</span>}</p>
                    <p className="truncate text-sm text-muted">{u.email}</p>
                    <p className="text-xs text-muted">
                      {u.verified ? 'Email confirmed' : 'Email not confirmed'} · {u.twoFactor ? '2FA on' : '2FA off'} · {u.transactions} transactions · joined {fmtDate(String(u.createdAt).slice(0, 10))}{u.lastLoginAt ? ` · last login ${fmtDate(String(u.lastLoginAt).slice(0, 10))}` : ''}
                    </p>
                  </div>
                  {!u.isAdmin && (
                    <div className="flex flex-wrap gap-2">
                      {u.disabled
                        ? <button className="btn-soft !min-h-[40px]" onClick={() => setTarget({ user: u, action: 'enable' })}><CircleCheck className="h-4 w-4" aria-hidden />Enable</button>
                        : <button className="btn-soft !min-h-[40px]" onClick={() => setTarget({ user: u, action: 'disable' })}><Ban className="h-4 w-4" aria-hidden />Disable</button>}
                      {!u.verified && <button className="btn-soft !min-h-[40px]" onClick={() => setTarget({ user: u, action: 'verify-email' })}><MailCheck className="h-4 w-4" aria-hidden />Mark verified</button>}
                      <button className="btn-soft !min-h-[40px]" onClick={() => setTarget({ user: u, action: 'force-logout' })}><LogOut className="h-4 w-4" aria-hidden />Sign out</button>
                      <button className="btn-soft !min-h-[40px] text-bad" onClick={() => { setConfirmEmail(''); setTarget({ user: u, action: 'delete' }); }}><Trash2 className="h-4 w-4" aria-hidden />Delete</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between text-sm text-muted">
              <span>{users.data.total} user{users.data.total === 1 ? '' : 's'}</span>
              <div className="flex gap-2">
                <button className="btn-soft !min-h-[40px]" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
                <button className="btn-soft !min-h-[40px]" disabled={page * 15 >= users.data.total} onClick={() => setPage((p) => p + 1)}>Next</button>
              </div>
            </div>
          </>
        )}
      </Card>

      <Card className="mt-6">
        <h2 className="mb-3 font-semibold">Recent admin actions</h2>
        {!audit.data ? <Skeleton className="h-24" /> : audit.data.length === 0 ? <p className="text-sm text-muted">Nothing yet.</p> : (
          <ul className="divide-y divide-line text-sm">
            {audit.data.slice(0, 20).map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-x-4 py-2">
                <span><strong>{a.action.replace('_', ' ')}</strong> · {a.targetEmail || '—'}</span>
                <span className="text-muted">{a.admin} · {a.ip} · {String(a.createdAt).replace('T', ' ').slice(0, 16)} UTC</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {target && (
        <Modal title={{ disable: 'Disable this account?', enable: 'Enable this account?', 'force-logout': 'Sign this user out everywhere?', 'verify-email': 'Mark this email as verified?', delete: 'Delete this account permanently?' }[target.action]} onClose={() => setTarget(null)}>
          <p className="text-sm text-muted">{target.user.email}</p>
          {target.action === 'delete' && (
            <div className="mt-4">
              <p className="mb-2 text-sm">This removes all their data and cannot be undone. Type their email to confirm.</p>
              <input className="field" aria-label="Type the user's email to confirm" value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} />
            </div>
          )}
          <div className="mt-5 flex justify-end gap-3">
            <button className="btn-soft" onClick={() => setTarget(null)}>Cancel</button>
            <button className={target.action === 'delete' || target.action === 'disable' ? 'btn-danger' : 'btn-primary'} onClick={run}
              disabled={busy || (target.action === 'delete' && confirmEmail.trim().toLowerCase() !== target.user.email)}>{busy && <Spinner />}Confirm</button>
          </div>
        </Modal>
      )}
    </>
  );
}
