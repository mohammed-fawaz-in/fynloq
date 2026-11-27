export const EXPENSE_CATEGORIES = ['Food', 'Transport', 'Shopping', 'Housing', 'Education', 'Healthcare', 'Entertainment', 'Utilities', 'Other'];
export const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Business', 'Other income'];
export const PAYMENT_METHODS = ['upi', 'card', 'cash', 'bank', 'wallet', 'other'];

// Chart palette: calm blues first, then distinct supporting hues (all readable on the light surface)
export const CHART_COLORS = ['#2F63D9', '#6EA0F0', '#9CC0F7', '#0E9AA7', '#7C8DB5', '#E0A030', '#D6697B', '#7BB662', '#A78BCE'];

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 });
export const money = (n) => inr.format(Number(n || 0));
export const moneyShort = (n) => {
  const v = Math.abs(Number(n || 0));
  const s = v >= 1e7 ? `${(v / 1e7).toFixed(1)}Cr` : v >= 1e5 ? `${(v / 1e5).toFixed(1)}L` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : String(Math.round(v));
  return `${Number(n) < 0 ? '-' : ''}₹${s.replace('.0', '')}`;
};

export const fmtDate = (s) => (s ? new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const monthLabel = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
export const monthLong = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
export const ym = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const shiftMonth = (value, delta) => {
  const [y, m] = value.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return ym(d);
};
export const today = () => {
  const d = new Date();
  return `${ym(d)}-${String(d.getDate()).padStart(2, '0')}`; // local date, not UTC
};
