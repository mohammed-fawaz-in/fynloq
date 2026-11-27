import { useRef, useState } from 'react';
import api, { errMsg } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, Spinner } from './ui.jsx';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS, today } from '../utils/format.js';

const PM_LABEL = { upi: 'UPI', card: 'Card', cash: 'Cash', bank: 'Bank', wallet: 'Wallet', other: 'Other' };

const read = (k, fallback) => { try { return localStorage.getItem(k) || fallback; } catch { return fallback; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable: fine */ } };

function yesterday() {
  const d = new Date(); d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function Chip({ active, children, ...p }) {
  return (
    <button type="button" aria-pressed={active} {...p}
      className={`min-h-[40px] rounded-full px-3.5 text-sm font-medium transition ${active ? 'bg-accent text-white shadow-soft' : 'neu-flat text-ink hover:text-accent'}`}>{children}</button>
  );
}

/** Fast add/edit form: amount first, tap a category, Enter to save. Remembers your last category and payment method. */
export default function TransactionForm({ initial, onClose, onSaved }) {
  const toast = useToast();
  const editing = Boolean(initial?.id);
  const amountRef = useRef(null);
  const [f, setF] = useState(initial || {
    type: 'expense',
    category: read('fq_cat', 'Food'),
    amount: '',
    description: '',
    transaction_date: today(),
    payment_method: read('fq_pm', 'upi'),
  });
  const [showMore, setShowMore] = useState(editing);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(0);
  const cats = f.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const dateMode = f.transaction_date === today() ? 'today' : f.transaction_date === yesterday() ? 'yesterday' : 'other';

  async function save(another) {
    const n = Number(f.amount);
    if (!f.amount || !(n > 0)) { setErr('Enter an amount greater than 0'); amountRef.current?.focus(); return; }
    if (Math.round(n * 100) / 100 !== n) { setErr('Use at most 2 decimals'); return; }
    if (!f.transaction_date) { setErr('Pick a date'); return; }
    setErr(''); setBusy(true);
    try {
      const body = { type: f.type, category: f.category, amount: n, description: f.description, transaction_date: f.transaction_date, payment_method: f.payment_method };
      if (editing) await api.put(`/transactions/${initial.id}`, body); else await api.post('/transactions', body);
      if (f.type === 'expense') write('fq_cat', f.category);
      write('fq_pm', f.payment_method);
      window.dispatchEvent(new Event('fynloq:changed'));
      if (another && !editing) {
        toast.success(`Added ₹${n}. Next one?`);
        setAdded((a) => a + 1);
        setF((s) => ({ ...s, amount: '', description: '' }));
        setTimeout(() => amountRef.current?.focus(), 0);
      } else {
        toast.success(editing ? 'Transaction updated' : 'Transaction added');
        onSaved?.();
      }
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <Modal title={editing ? 'Edit transaction' : 'Add transaction'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save(false); }} className="space-y-5" noValidate>
        <div className="neu-inset grid grid-cols-2 gap-1 p-1" role="group" aria-label="Type">
          {['expense', 'income'].map((t) => (
            <button type="button" key={t} aria-pressed={f.type === t}
              onClick={() => setF((s) => ({ ...s, type: t, category: t === 'income' ? INCOME_CATEGORIES[0] : read('fq_cat', 'Food') }))}
              className={`min-h-[42px] rounded-lg text-sm font-semibold capitalize transition ${f.type === t ? 'bg-base text-accent shadow-soft' : 'text-muted'}`}>{t}</button>
          ))}
        </div>

        <div>
          <label htmlFor="amt" className="sr-only">Amount in rupees</label>
          <div className="neu-inset flex items-center gap-2 px-4">
            <span className="text-3xl font-semibold text-muted" aria-hidden>₹</span>
            <input id="amt" ref={amountRef} inputMode="decimal" autoComplete="off" autoFocus placeholder="0"
              className="w-full bg-transparent py-4 text-4xl font-bold tabular-nums text-ink outline-none placeholder:text-muted/50"
              value={f.amount} onChange={(e) => setF((s) => ({ ...s, amount: e.target.value.replace(/[^0-9.]/g, '') }))} />
          </div>
          {err && <p role="alert" className="mt-1.5 text-sm text-bad">{err}</p>}
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-muted">Category</p>
          <div className="flex flex-wrap gap-2">{cats.map((c) => <Chip key={c} active={f.category === c} onClick={() => setF((s) => ({ ...s, category: c }))}>{c}</Chip>)}</div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-muted">When</p>
          <div className="flex flex-wrap items-center gap-2">
            <Chip active={dateMode === 'today'} onClick={() => setF((s) => ({ ...s, transaction_date: today() }))}>Today</Chip>
            <Chip active={dateMode === 'yesterday'} onClick={() => setF((s) => ({ ...s, transaction_date: yesterday() }))}>Yesterday</Chip>
            <label className="sr-only" htmlFor="dt">Pick a date</label>
            <input id="dt" type="date" className={`field !w-auto !min-h-[40px] !py-1 ${dateMode === 'other' ? 'ring-2 ring-accent' : ''}`} max={today()} value={f.transaction_date} onChange={(e) => setF((s) => ({ ...s, transaction_date: e.target.value }))} />
          </div>
        </div>

        {showMore ? (
          <>
            <div>
              <p className="mb-2 text-sm font-medium text-muted">Paid with</p>
              <div className="flex flex-wrap gap-2">{PAYMENT_METHODS.map((p) => <Chip key={p} active={f.payment_method === p} onClick={() => setF((s) => ({ ...s, payment_method: p }))}>{PM_LABEL[p]}</Chip>)}</div>
            </div>
            <div>
              <label htmlFor="desc" className="mb-2 block text-sm font-medium text-muted">Note (optional)</label>
              <input id="desc" maxLength={255} className="field" value={f.description} onChange={(e) => setF((s) => ({ ...s, description: e.target.value }))} placeholder="e.g. Lunch with team" />
            </div>
          </>
        ) : (
          <button type="button" className="text-sm font-semibold text-accent" onClick={() => setShowMore(true)}>
            + Add note or payment method <span className="font-normal text-muted">({PM_LABEL[f.payment_method]})</span>
          </button>
        )}

        <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
          {!editing && <button type="button" className="btn-soft" disabled={busy} onClick={() => save(true)}>Save &amp; add another{added > 0 ? ` (${added})` : ''}</button>}
          <button className="btn-primary" disabled={busy}>{busy && <Spinner />}{editing ? 'Save changes' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}
