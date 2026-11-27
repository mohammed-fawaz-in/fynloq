import { useState } from 'react';
import { Plus, Pencil, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import useFetch from '../hooks/useFetch.js';
import api, { errMsg } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import { Card, Modal, Confirm, Field, Empty, ErrorBox, PageHeader, ProgressBar, Skeleton, Spinner } from '../components/ui.jsx';
import { EXPENSE_CATEGORIES, money, ym } from '../utils/format.js';

function BudgetForm({ initial, month, existing, onClose, onSaved }) {
  const toast = useToast();
  const taken = new Set(existing.map((b) => b.category));
  const free = ['overall', ...EXPENSE_CATEGORIES].filter((c) => !taken.has(c));
  const [category, setCategory] = useState(initial?.category || free[0] || 'overall');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const n = Number(amount);
    if (!(n > 0) || Math.round(n * 100) / 100 !== n) return setErr('Enter a positive amount (max 2 decimals)');
    setBusy(true);
    try {
      if (initial) await api.put(`/budgets/${initial.id}`, { amount: n });
      else { const [y, m] = month.split('-').map(Number); await api.post('/budgets', { category, amount: n, month: m, year: y }); }
      toast.success('Budget saved'); onSaved();
    } catch (ex) { toast.error(errMsg(ex)); } finally { setBusy(false); }
  }

  return (
    <Modal title={initial ? 'Edit budget' : 'New budget'} onClose={onClose}>
      {!initial && free.length === 0 ? <p className="text-sm text-muted">Every category already has a budget for this month.</p> : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Category" htmlFor="bcat">
            <select id="bcat" className="field" disabled={!!initial} value={category} onChange={(e) => setCategory(e.target.value)}>
              {(initial ? [initial.category] : free).map((c) => <option key={c} value={c}>{c === 'overall' ? 'Overall monthly budget' : c}</option>)}
            </select>
          </Field>
          <Field label="Monthly limit (₹)" error={err} htmlFor="bamt"><input id="bamt" inputMode="decimal" className="field" value={amount} onChange={(e) => { setAmount(e.target.value); setErr(''); }} autoFocus /></Field>
          <div className="flex justify-end gap-3"><button type="button" className="btn-soft" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy && <Spinner />}Save</button></div>
        </form>
      )}
    </Modal>
  );
}

export default function Budgets() {
  const toast = useToast();
  const [month, setMonth] = useState(ym());
  const [form, setForm] = useState(null);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [y, m] = month.split('-');
  const { data, loading, error, reload } = useFetch(`/budgets?year=${y}&month=${Number(m)}`);

  async function remove() {
    setBusy(true);
    try { await api.delete(`/budgets/${del.id}`); toast.success('Budget deleted'); setDel(null); reload(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Budgets" subtitle="Set limits and stay ahead of them">
        <MonthPicker value={month} onChange={setMonth} />
        <button className="btn-primary" onClick={() => setForm({})}><Plus className="h-4 w-4" aria-hidden />New budget</button>
      </PageHeader>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? <div className="grid gap-5 sm:grid-cols-2"><Skeleton className="h-36" /><Skeleton className="h-36" /></div> : data && (
        data.length === 0 ? <Card><Empty title="No budgets for this month" text="Create an overall budget or one for a category like Food or Shopping." action={<button className="btn-primary" onClick={() => setForm({})}>Create budget</button>} /></Card> : (
          <div className="grid gap-5 sm:grid-cols-2">
            {data.map((b) => (
              <Card key={b.id}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">{b.category === 'overall' ? 'Overall budget' : b.category}</h2>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs">
                      {b.status === 'exceeded' && <><AlertTriangle className="h-3.5 w-3.5 text-bad" aria-hidden /><span className="font-semibold text-bad">Exceeded</span></>}
                      {b.status === 'warning' && <><AlertTriangle className="h-3.5 w-3.5 text-warn" aria-hidden /><span className="font-semibold text-warn">80% used — slow down</span></>}
                      {b.status === 'ok' && <><CheckCircle2 className="h-3.5 w-3.5 text-ok" aria-hidden /><span className="font-semibold text-ok">On track</span></>}
                    </p>
                  </div>
                  <div className="flex">
                    <button className="btn-ghost !min-h-[40px] !px-2" aria-label={`Edit ${b.category} budget`} onClick={() => setForm(b)}><Pencil className="h-4 w-4" /></button>
                    <button className="btn-ghost !min-h-[40px] !px-2 hover:!text-bad" aria-label={`Delete ${b.category} budget`} onClick={() => setDel(b)}><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
                <div className="my-4"><ProgressBar percent={b.percent} status={b.status} /></div>
                <div className="flex justify-between text-sm"><span className="text-muted">Spent <strong className="text-ink tabular-nums">{money(b.spent)}</strong> of {money(b.amount)}</span><span className={`font-semibold tabular-nums ${b.remaining < 0 ? 'text-bad' : ''}`}>{b.remaining < 0 ? `${money(Math.abs(b.remaining))} over` : `${money(b.remaining)} left`}</span></div>
              </Card>
            ))}
          </div>
        )
      )}
      {form && <BudgetForm initial={form.id ? form : null} month={month} existing={data || []} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
      {del && <Confirm title="Delete budget?" text={`The ${del.category === 'overall' ? 'overall' : del.category} budget for this month will be removed. Your transactions are not affected.`} busy={busy} onConfirm={remove} onClose={() => setDel(null)} />}
    </>
  );
}
