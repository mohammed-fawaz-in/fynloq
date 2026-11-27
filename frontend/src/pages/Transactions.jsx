import { useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, Upload, Download, ChevronLeft, ChevronRight } from 'lucide-react';
import useFetch from '../hooks/useFetch.js';
import api, { errMsg } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import TransactionForm from '../components/TransactionForm.jsx';
import { Card, Modal, Confirm, Field, Empty, ErrorBox, PageHeader, Skeleton, Spinner } from '../components/ui.jsx';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS, money, fmtDate, today } from '../utils/format.js';

const STATUS_STYLE = { valid: 'bg-green-100 text-ok', invalid: 'bg-red-100 text-bad', duplicate: 'bg-amber-100 text-warn' };

function ImportModal({ onClose, onDone }) {
  const toast = useToast();
  const [preview, setPreview] = useState(null);
  const [include, setInclude] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function pick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    if (file.size > 900_000) return setErr('File is too large (max ~900 KB).');
    setBusy(true);
    try {
      const csv = await file.text();
      const { data } = await api.post('/import/preview', { csv });
      setPreview(data.data); setInclude({});
    } catch (ex) { setErr(errMsg(ex)); setPreview(null); } finally { setBusy(false); }
  }

  async function doImport() {
    const rows = preview.rows.filter((r) => r.status === 'valid' || (r.status === 'duplicate' && include[r.line])).map((r) => ({ ...r.data, importAnyway: r.status === 'duplicate' }));
    if (!rows.length) return setErr('Nothing selected to import.');
    setBusy(true);
    try {
      const { data } = await api.post('/import/transactions', { rows });
      toast.success(`Imported ${data.data.imported} transaction${data.data.imported === 1 ? '' : 's'}`);
      onDone();
    } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  }

  return (
    <Modal title="Import from CSV" onClose={onClose} wide>
      <p className="text-sm text-muted">Columns: <code className="rounded bg-sky-100 px-1">date,type,category,amount,description,payment_method</code> — dates as YYYY-MM-DD, type is income or expense.</p>
      <input type="file" accept=".csv,text/csv" onChange={pick} className="field mt-3 !py-2.5" aria-label="Choose CSV file" />
      {busy && !preview && <p className="mt-3 flex items-center gap-2 text-sm text-muted"><Spinner />Checking file…</p>}
      {err && <p role="alert" className="mt-3 text-sm text-bad">{err}</p>}
      {preview && (
        <>
          <p className="mt-4 text-sm"><strong>{preview.counts.valid}</strong> ready · <strong className="text-warn">{preview.counts.duplicate}</strong> possible duplicates · <strong className="text-bad">{preview.counts.invalid}</strong> invalid</p>
          <div className="neu-inset mt-2 max-h-72 overflow-auto p-2">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-muted"><tr><th className="p-2">Line</th><th className="p-2">Status</th><th className="p-2">Details</th><th className="p-2 text-right">Amount</th></tr></thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.line} className="border-t border-line align-top">
                    <td className="p-2 tabular-nums">{r.line}</td>
                    <td className="p-2"><span className={`chip ${STATUS_STYLE[r.status]}`}>{r.status}</span></td>
                    <td className="p-2">{r.data.transaction_date} · {r.data.category}{r.data.description ? ` · ${r.data.description}` : ''}
                      {r.errors.length > 0 && <div className="text-xs text-bad">{r.errors.join('; ')}</div>}
                      {r.status === 'duplicate' && <label className="mt-1 flex items-center gap-2 text-xs"><input type="checkbox" checked={!!include[r.line]} onChange={(e) => setInclude({ ...include, [r.line]: e.target.checked })} />Import anyway</label>}
                    </td>
                    <td className="p-2 text-right tabular-nums">{r.data.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex justify-end gap-3">
            <button className="btn-soft" onClick={onClose}>Cancel</button>
            <button className="btn-primary" onClick={doImport} disabled={busy}>{busy && <Spinner />}Import selected</button>
          </div>
        </>
      )}
    </Modal>
  );
}

export default function Transactions() {
  const toast = useToast();
  const [filters, setFilters] = useState({ q: '', type: '', category: '', from: '', to: '' });
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { const t = setTimeout(() => { setFilters((f) => ({ ...f, q })); setPage(1); }, 350); return () => clearTimeout(t); }, [q]);

  const qs = new URLSearchParams({ page, pageSize: 15, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) }).toString();
  const { data, loading, error, reload } = useFetch(`/transactions?${qs}`);
  const setF = (k) => (e) => { setFilters((f) => ({ ...f, [k]: e.target.value })); setPage(1); };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const allCats = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];

  async function remove() {
    setBusy(true);
    try { await api.delete(`/transactions/${deleting.id}`); toast.success('Transaction deleted'); setDeleting(null); reload(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Transactions" subtitle="Everything you earned and spent">
        <button className="btn-soft" onClick={() => setImporting(true)}><Upload className="h-4 w-4" aria-hidden />Import</button>
        <a className="btn-soft" href="/api/export/transactions"><Download className="h-4 w-4" aria-hidden />Export</a>
        <button className="btn-primary" onClick={() => setEditing({})}><Plus className="h-4 w-4" aria-hidden />Add</button>
      </PageHeader>

      <Card className="mb-5 !p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2 lg:col-span-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden /><input className="field !pl-9" placeholder="Search…" aria-label="Search transactions" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="field" aria-label="Type" value={filters.type} onChange={setF('type')}><option value="">All types</option><option value="income">Income</option><option value="expense">Expense</option></select>
          <select className="field" aria-label="Category" value={filters.category} onChange={setF('category')}><option value="">All categories</option>{allCats.map((c) => <option key={c}>{c}</option>)}</select>
          <input type="date" className="field" aria-label="From date" value={filters.from} onChange={setF('from')} />
          <input type="date" className="field" aria-label="To date" value={filters.to} onChange={setF('to')} />
        </div>
      </Card>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? <Skeleton className="h-64" /> : data && (
        <Card className="!p-0">
          {data.items.length === 0 ? <Empty title="No transactions found" text="Try different filters, or add your first transaction." action={<button className="btn-primary" onClick={() => setEditing({})}>Add transaction</button>} /> : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-muted"><tr><th className="px-5 py-3">Date</th><th className="px-3 py-3">Description</th><th className="px-3 py-3">Category</th><th className="px-3 py-3">Method</th><th className="px-3 py-3 text-right">Amount</th><th className="px-5 py-3"><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>
                    {data.items.map((t) => (
                      <tr key={t.id} className="border-t border-line">
                        <td className="whitespace-nowrap px-5 py-3.5">{fmtDate(t.transaction_date)}</td>
                        <td className="max-w-[16rem] truncate px-3 py-3.5">{t.description || <span className="text-muted">—</span>}</td>
                        <td className="px-3 py-3.5"><span className="chip bg-sky-100 text-ink">{t.category}</span></td>
                        <td className="px-3 py-3.5 capitalize text-muted">{t.payment_method}</td>
                        <td className={`px-3 py-3.5 text-right font-semibold tabular-nums ${t.type === 'income' ? 'text-ok' : ''}`}>{t.type === 'income' ? '+' : '−'}{money(t.amount)}</td>
                        <td className="whitespace-nowrap px-5 py-2 text-right">
                          <button className="btn-ghost !min-h-[40px] !px-2" aria-label={`Edit ${t.description || t.category}`} onClick={() => setEditing(t)}><Pencil className="h-4 w-4" /></button>
                          <button className="btn-ghost !min-h-[40px] !px-2 hover:!text-bad" aria-label={`Delete ${t.description || t.category}`} onClick={() => setDeleting(t)}><Trash2 className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Mobile cards */}
              <ul className="divide-y divide-line md:hidden">
                {data.items.map((t) => (
                  <li key={t.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0"><p className="truncate font-medium">{t.description || t.category}</p><p className="text-xs text-muted">{t.category} · {fmtDate(t.transaction_date)} · <span className="capitalize">{t.payment_method}</span></p></div>
                      <span className={`shrink-0 font-semibold tabular-nums ${t.type === 'income' ? 'text-ok' : ''}`}>{t.type === 'income' ? '+' : '−'}{money(t.amount)}</span>
                    </div>
                    <div className="mt-2 flex justify-end gap-1">
                      <button className="btn-ghost !min-h-[40px]" onClick={() => setEditing(t)}><Pencil className="h-4 w-4" />Edit</button>
                      <button className="btn-ghost !min-h-[40px] hover:!text-bad" onClick={() => setDeleting(t)}><Trash2 className="h-4 w-4" />Delete</button>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm text-muted">
                <span>{data.total} total</span>
                <div className="flex items-center gap-2">
                  <button className="btn-ghost !min-h-[40px] !px-2" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft className="h-5 w-5" /></button>
                  <span>Page {page} of {pages}</span>
                  <button className="btn-ghost !min-h-[40px] !px-2" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page"><ChevronRight className="h-5 w-5" /></button>
                </div>
              </div>
            </>
          )}
        </Card>
      )}

      {editing && <TransactionForm initial={editing.id ? { ...editing, amount: String(editing.amount) } : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      {deleting && <Confirm title="Delete transaction?" text={`“${deleting.description || deleting.category}” (${money(deleting.amount)}) will be permanently deleted.`} busy={busy} onConfirm={remove} onClose={() => setDeleting(null)} />}
      {importing && <ImportModal onClose={() => setImporting(false)} onDone={() => { setImporting(false); reload(); }} />}
    </>
  );
}
