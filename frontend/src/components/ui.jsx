import { useEffect, useRef } from 'react';
import { X, Inbox, Loader2 } from 'lucide-react';

export function Logo({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight ${className}`}>
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden><rect width="32" height="32" rx="9" fill="#2F63D9" /><path d="M9 22V10h11M9 16h8" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" /></svg>
      <span className="text-xl text-ink">Fynloq</span>
    </span>
  );
}

export function Card({ className = '', children, ...rest }) {
  return <section className={`neu-card p-5 ${className}`} {...rest}>{children}</section>;
}

export function Stat({ label, value, sub, icon: Icon, tone = 'text-ink' }) {
  return (
    <div className="neu-card p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-muted">{label}</p>
        {Icon && <span className="neu-inset grid h-9 w-9 place-items-center text-accent"><Icon className="h-[18px] w-[18px]" aria-hidden /></span>}
      </div>
      <p className={`mt-2 text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
      {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function Delta({ value, invert = false }) {
  if (value === null || value === undefined) return <span className="text-muted">No earlier data to compare</span>;
  const good = invert ? value <= 0 : value >= 0;
  return <span className={good ? 'text-ok' : 'text-bad'}>{value >= 0 ? '▲' : '▼'} {Math.abs(value)}% vs previous</span>;
}

export function Field({ label, error, children, htmlFor }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

export const Skeleton = ({ className = 'h-24' }) => <div className={`animate-pulse rounded-card bg-sky-100 ${className}`} aria-hidden />;

export function Empty({ title, text, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
      <span className="neu-inset mb-3 grid h-12 w-12 place-items-center text-accent"><Inbox className="h-6 w-6" aria-hidden /></span>
      <p className="font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div role="alert" className="neu-flat flex flex-col items-start gap-3 p-4 text-sm text-bad sm:flex-row sm:items-center sm:justify-between">
      <span>{message}</span>
      {onRetry && <button className="btn-soft !min-h-[36px] text-ink" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Spinner({ className = 'h-4 w-4' }) { return <Loader2 className={`animate-spin ${className}`} aria-hidden />; }

export function ProgressBar({ percent, status = 'ok' }) {
  const color = status === 'exceeded' ? 'bg-bad' : status === 'warning' ? 'bg-warn' : 'bg-accent';
  return (
    <div className="neu-inset h-3 overflow-hidden p-0.5" role="progressbar" aria-valuenow={Math.min(100, percent)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-md ${color} transition-all`} style={{ width: `${Math.min(100, percent)}%` }} />
    </div>
  );
}

export function Modal({ title, onClose, children, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/30 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={`neu-card max-h-[92vh] w-full overflow-y-auto rounded-b-none p-5 outline-none sm:rounded-b-card ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="btn-ghost !min-h-[40px] !px-2"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Confirm({ title, text, confirmLabel = 'Delete', busy, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm text-muted">{text}</p>
      <div className="mt-5 flex justify-end gap-3">
        <button className="btn-soft" onClick={onClose}>Cancel</button>
        <button className="btn-danger" onClick={onConfirm} disabled={busy}>{busy && <Spinner />}{confirmLabel}</button>
      </div>
    </Modal>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </div>
  );
}
