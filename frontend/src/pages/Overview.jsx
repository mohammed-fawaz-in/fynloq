import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp, TrendingDown, PiggyBank, Sparkles, AlertTriangle, Info, Plus } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, AreaChart, Area, XAxis, YAxis, CartesianGrid } from 'recharts';
import useFetch from '../hooks/useFetch.js';
import MonthPicker from '../components/MonthPicker.jsx';
import { Card, Stat, Delta, Skeleton, Empty, ErrorBox, PageHeader, ProgressBar } from '../components/ui.jsx';
import { money, moneyShort, fmtDate, monthLabel, ym, CHART_COLORS, today } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useQuickAdd } from '../components/QuickAdd.jsx';

const ALERT_ICON = { danger: AlertTriangle, warning: AlertTriangle, info: Info };
const ALERT_TONE = { danger: 'text-bad', warning: 'text-warn', info: 'text-accent' };

export default function Overview() {
  const { user } = useAuth();
  const { openAdd } = useQuickAdd();
  const [month, setMonth] = useState(ym());
  const [custom, setCustom] = useState(false);
  const [range, setRange] = useState({ from: `${ym()}-01`, to: today() });

  const url = custom && range.from && range.to && range.from <= range.to
    ? `/dashboard/summary?from=${range.from}&to=${range.to}&month=${range.from.slice(0, 7)}`
    : `/dashboard/summary?month=${month}`;
  const s = useFetch(url);
  const t = useFetch('/dashboard/trends?months=6');

  const d = s.data;
  return (
    <>
      <PageHeader title={`Hi ${user.name.split(' ')[0]} 👋`} subtitle={custom ? 'Custom date range' : 'Your money at a glance'}>
        {custom ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="from">From</label><input id="from" type="date" className="field !w-auto" value={range.from} max={range.to} onChange={(e) => setRange({ ...range, from: e.target.value })} />
            <span className="text-muted">to</span>
            <label className="sr-only" htmlFor="to">To</label><input id="to" type="date" className="field !w-auto" value={range.to} min={range.from} onChange={(e) => setRange({ ...range, to: e.target.value })} />
          </div>
        ) : <MonthPicker value={month} onChange={setMonth} />}
        <button className="btn-soft" onClick={() => setCustom(!custom)}>{custom ? 'Monthly view' : 'Custom range'}</button>
      </PageHeader>

      {s.error && <ErrorBox message={s.error} onRetry={s.reload} />}

      {d && d.recent.length === 0 && d.income === 0 && d.expense === 0 && (
        <Card className="mb-6 text-center">
          <h2 className="text-lg font-semibold">Add your first transaction</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">It takes about five seconds: type the amount, tap a category, save. Charts, budgets and AI tips appear as soon as you have data.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button className="btn-primary" onClick={openAdd}><Plus className="h-4 w-4" aria-hidden />Add transaction</button>
            <Link to="/app/transactions" className="btn-soft">Import from CSV</Link>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {s.loading || !d ? [...Array(3)].map((_, i) => <Skeleton key={i} className="h-32" />) : (
          <>
            <Stat label="Income" icon={TrendingUp} value={money(d.income)} sub={<Delta value={d.changes.income} />} />
            <Stat label="Spent" icon={TrendingDown} value={money(d.expense)} sub={<Delta value={d.changes.expense} invert />} />
            <Stat label="Saved" icon={PiggyBank} value={money(d.savings)} tone={d.savings < 0 ? 'text-bad' : 'text-ink'} sub={d.income > 0 ? `${d.savingsRate}% of income` : 'Add income to see your rate'} />
          </>
        )}
      </div>

      {d?.alerts?.length > 0 && (
        <Card className="mt-6">
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><Sparkles className="h-5 w-5 text-accent" aria-hidden />Smart insights</h2>
          <ul className="space-y-2.5">
            {d.alerts.map((a, i) => { const I = ALERT_ICON[a.level]; return <li key={i} className="flex items-start gap-2.5 text-sm"><I className={`mt-0.5 h-4 w-4 shrink-0 ${ALERT_TONE[a.level]}`} aria-hidden />{a.text}</li>; })}
          </ul>
          <Link to="/app/assistant" className="mt-4 inline-block text-sm font-semibold text-accent">Ask the AI assistant for more →</Link>
        </Card>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Recent transactions</h2><Link to="/app/transactions" className="text-sm font-semibold text-accent">View all</Link></div>
          {s.loading || !d ? <Skeleton className="h-40" /> : d.recent.length === 0 ? <Empty title="Nothing here yet" text="Add your first transaction." action={<Link to="/app/transactions" className="btn-primary">Add transaction</Link>} /> : (
            <ul className="divide-y divide-line">
              {d.recent.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0"><p className="truncate text-sm font-medium">{r.description || r.category}</p><p className="text-xs text-muted">{r.category} · {fmtDate(r.transaction_date)}</p></div>
                  <span className={`shrink-0 text-sm font-semibold tabular-nums ${r.type === 'income' ? 'text-ok' : 'text-ink'}`}>{r.type === 'income' ? '+' : '−'}{money(r.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="font-semibold">Where it went</h2>
          <p className="mb-2 text-xs text-muted">Expenses by category</p>
          {s.loading || !d ? <Skeleton className="h-60" /> : d.categories.length === 0 ? <Empty title="No expenses in this period" /> : (
            <>
              <div className="h-44 w-full" role="img" aria-label="Donut chart of expenses by category">
                <ResponsiveContainer>
                  <PieChart><Pie data={d.categories} dataKey="total" nameKey="category" innerRadius={52} outerRadius={76} paddingAngle={2} stroke="none">
                    {d.categories.map((c, i) => <Cell key={c.category} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie><Tooltip formatter={(v) => money(v)} /></PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 space-y-1.5">
                {d.categories.slice(0, 5).map((c, i) => (
                  <li key={c.category} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />{c.category}</span>
                    <span className="tabular-nums text-muted">{money(c.total)} · {c.share}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <Card className="">
          <h2 className="font-semibold">Income vs expenses</h2>
          <p className="mb-3 text-xs text-muted">Last 6 months</p>
          {t.loading ? <Skeleton className="h-60" /> : t.data?.every((m) => !m.income && !m.expense) ? <Empty title="No data yet" text="Add a few transactions to see your trend." /> : (
            <div className="h-60 w-full" role="img" aria-label="Area chart of monthly income and expenses">
              <ResponsiveContainer>
                <AreaChart data={t.data} margin={{ left: -10, right: 8, top: 8 }}>
                  <defs>
                    <linearGradient id="gi" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2F63D9" stopOpacity={0.25} /><stop offset="100%" stopColor="#2F63D9" stopOpacity={0} /></linearGradient>
                    <linearGradient id="ge" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7C8DB5" stopOpacity={0.25} /><stop offset="100%" stopColor="#7C8DB5" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid stroke="#D9E2EF" vertical={false} />
                  <XAxis dataKey="month" tickFormatter={(v) => monthLabel(v).split(' ')[0]} tick={{ fontSize: 12, fill: '#5B6678' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={moneyShort} tick={{ fontSize: 12, fill: '#5B6678' }} axisLine={false} tickLine={false} width={56} />
                  <Tooltip formatter={(v, n) => [money(v), n]} labelFormatter={monthLabel} />
                  <Area type="monotone" dataKey="income" name="Income" stroke="#2F63D9" strokeWidth={2.5} fill="url(#gi)" />
                  <Area type="monotone" dataKey="expense" name="Expenses" stroke="#7C8DB5" strokeWidth={2.5} fill="url(#ge)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

      </div>

      <div className="mt-6">
        <Card>
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Budgets this month</h2><Link to="/app/budgets" className="text-sm font-semibold text-accent">Manage</Link></div>
          {s.loading || !d ? <Skeleton className="h-40" /> : d.budgets.length === 0 ? <Empty title="No budgets for this month" text="Set a budget to track your spending." action={<Link to="/app/budgets" className="btn-primary">Create budget</Link>} /> : (
            <ul className="space-y-4">
              {d.budgets.map((b) => (
                <li key={b.id}>
                  <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">{b.category === 'overall' ? 'Overall' : b.category}</span><span className="tabular-nums text-muted">{money(b.spent)} / {money(b.amount)}</span></div>
                  <ProgressBar percent={b.percent} status={b.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

      </div>
    </>
  );
}
