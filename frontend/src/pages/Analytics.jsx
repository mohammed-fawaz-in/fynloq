import { useState } from 'react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import useFetch from '../hooks/useFetch.js';
import MonthPicker from '../components/MonthPicker.jsx';
import { Card, Empty, ErrorBox, PageHeader, ProgressBar, Skeleton } from '../components/ui.jsx';
import { money, moneyShort, monthLabel, ym, CHART_COLORS } from '../utils/format.js';

const axis = { tick: { fontSize: 12, fill: '#5B6678' }, axisLine: false, tickLine: false };

export default function Analytics() {
  const [month, setMonth] = useState(ym());
  const [y, m] = month.split('-');
  const trends = useFetch('/dashboard/trends?months=12');
  const cats = useFetch(`/dashboard/categories?month=${month}`);
  const budgets = useFetch(`/budgets?year=${y}&month=${Number(m)}`);

  const noTrend = trends.data && trends.data.every((x) => !x.income && !x.expense);
  const prevMap = new Map((cats.data?.previous || []).map((c) => [c.category, c.total]));
  const compare = (cats.data?.current || []).map((c) => ({ category: c.category, This: c.total, Previous: prevMap.get(c.category) || 0 }));

  return (
    <>
      <PageHeader title="Analytics" subtitle="Understand your habits over time"><MonthPicker value={month} onChange={setMonth} /></PageHeader>
      {(trends.error || cats.error) && <ErrorBox message={trends.error || cats.error} onRetry={() => { trends.reload(); cats.reload(); }} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <h2 className="font-semibold">Monthly income vs expenses</h2><p className="mb-3 text-xs text-muted">Last 12 months</p>
          {trends.loading ? <Skeleton className="h-72" /> : noTrend ? <Empty title="Not enough data yet" text="Add transactions across a few months to see this chart." /> : (
            <div className="h-72" role="img" aria-label="Bar chart of monthly income and expenses">
              <ResponsiveContainer><BarChart data={trends.data} margin={{ left: -8, right: 8 }}>
                <CartesianGrid stroke="#D9E2EF" vertical={false} /><XAxis dataKey="month" tickFormatter={(v) => monthLabel(v).split(' ')[0]} {...axis} /><YAxis tickFormatter={moneyShort} width={56} {...axis} />
                <Tooltip formatter={(v, n) => [money(v), n]} labelFormatter={monthLabel} /><Legend iconType="square" />
                <Bar dataKey="income" name="Income" fill="#2F63D9" radius={[6, 6, 0, 0]} /><Bar dataKey="expense" name="Expenses" fill="#9CC0F7" radius={[6, 6, 0, 0]} />
              </BarChart></ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="font-semibold">Savings trend</h2><p className="mb-3 text-xs text-muted">Income minus expenses, per month</p>
          {trends.loading ? <Skeleton className="h-64" /> : noTrend ? <Empty title="No data yet" /> : (
            <div className="h-64" role="img" aria-label="Line chart of monthly savings">
              <ResponsiveContainer><LineChart data={trends.data} margin={{ left: -8, right: 8 }}>
                <CartesianGrid stroke="#D9E2EF" vertical={false} /><XAxis dataKey="month" tickFormatter={(v) => monthLabel(v).split(' ')[0]} {...axis} /><YAxis tickFormatter={moneyShort} width={56} {...axis} />
                <Tooltip formatter={(v) => [money(v), 'Savings']} labelFormatter={monthLabel} />
                <Line type="monotone" dataKey="savings" stroke="#2F63D9" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart></ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="font-semibold">Expense categories</h2><p className="mb-1 text-xs text-muted">{monthLabel(month)}</p>
          {cats.loading ? <Skeleton className="h-64" /> : cats.data.current.length === 0 ? <Empty title="No expenses this month" /> : (
            <div className="grid items-center gap-2 sm:grid-cols-2">
              <div className="h-48" role="img" aria-label="Donut chart of expense categories">
                <ResponsiveContainer><PieChart><Pie data={cats.data.current} dataKey="total" nameKey="category" innerRadius={48} outerRadius={80} paddingAngle={2} stroke="none">
                  {cats.data.current.map((c, i) => <Cell key={c.category} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Pie><Tooltip formatter={(v) => money(v)} /></PieChart></ResponsiveContainer>
              </div>
              <ul className="space-y-1.5 text-sm">
                {cats.data.current.map((c, i) => <li key={c.category} className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />{c.category}</span><span className="tabular-nums text-muted">{c.share}%</span></li>)}
              </ul>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="font-semibold">This month vs previous</h2><p className="mb-3 text-xs text-muted">Spending by category</p>
          {cats.loading ? <Skeleton className="h-64" /> : compare.length === 0 ? <Empty title="Nothing to compare yet" /> : (
            <div className="h-64" role="img" aria-label="Bar chart comparing category spending with the previous month">
              <ResponsiveContainer><BarChart data={compare} layout="vertical" margin={{ left: 8, right: 8 }}>
                <CartesianGrid stroke="#D9E2EF" horizontal={false} /><XAxis type="number" tickFormatter={moneyShort} {...axis} /><YAxis type="category" dataKey="category" width={90} {...axis} />
                <Tooltip formatter={(v, n) => [money(v), n]} /><Legend iconType="square" />
                <Bar dataKey="This" fill="#2F63D9" radius={[0, 6, 6, 0]} /><Bar dataKey="Previous" fill="#C5DBF8" radius={[0, 6, 6, 0]} />
              </BarChart></ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="font-semibold">Top expense categories</h2>
          {cats.loading ? <Skeleton className="mt-3 h-48" /> : cats.data.current.length === 0 ? <Empty title="No expenses this month" /> : (
            <ol className="mt-3 space-y-3">
              {cats.data.current.slice(0, 5).map((c, i) => (
                <li key={c.category} className="flex items-center gap-3">
                  <span className="neu-inset grid h-8 w-8 shrink-0 place-items-center text-sm font-bold text-accent">{i + 1}</span>
                  <span className="flex-1 font-medium">{c.category}</span><span className="tabular-nums">{money(c.total)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="font-semibold">Budget performance</h2><p className="mb-4 text-xs text-muted">{monthLabel(month)}</p>
          {budgets.loading ? <Skeleton className="h-32" /> : !budgets.data?.length ? <Empty title="No budgets this month" text="Create budgets to see how you’re doing." /> : (
            <ul className="grid gap-5 sm:grid-cols-2">
              {budgets.data.map((b) => (
                <li key={b.id}>
                  <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">{b.category === 'overall' ? 'Overall' : b.category}</span><span className="tabular-nums text-muted">{b.percent}%</span></div>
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
