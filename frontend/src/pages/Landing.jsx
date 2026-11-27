import { Link } from 'react-router-dom';
import { Sparkles, PiggyBank, BarChart3, FileSpreadsheet, Lock, ArrowRight, Zap, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react';
import { Logo } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const FEATURES = [
  { icon: Zap, title: 'Add an expense in 5 seconds', text: 'Type the amount, tap a category, done. Fynloq remembers your last category and payment method.' },
  { icon: PiggyBank, title: 'Budgets that warn you early', text: 'Set a limit per category and get a heads-up at 80%, before the month runs away.' },
  { icon: Sparkles, title: 'An AI that reads your numbers', text: 'Ask “why did I overspend?” and get answers calculated from your own records, never invented.' },
  { icon: BarChart3, title: 'Clear trends, no clutter', text: 'Income, spending and savings by month, with what changed since last month.' },
  { icon: FileSpreadsheet, title: 'Bring your history, keep your data', text: 'Import from a CSV, export everything whenever you like, delete your account any time.' },
  { icon: ShieldCheck, title: 'Built to be safe', text: 'Hashed passwords, email verification, optional two-factor login and rate-limited sign-ups.' },
];

const STEPS = [
  ['1', 'Create a free account', 'Confirm your email and you are in. No card, no trial timer.'],
  ['2', 'Log what you spend', 'Use the + button anywhere in the app, or import a CSV from your bank.'],
  ['3', 'See where it goes', 'Your dashboard, budgets and AI assistant do the maths for you.'],
];

const FAQ = [
  ['Is it really free?', 'Yes. Every feature is free, with no card required, no trial and no ads.'],
  ['Does it connect to my bank?', 'No. You add transactions yourself or import a CSV, so nobody gets access to your bank login.'],
  ['What does the AI see?', 'Only a compact summary of your own numbers, sent to answer your question. It is never used to show other people your data.'],
  ['Can I delete my data?', 'Yes. Export everything as CSV, or delete your account from Settings and it is removed.'],
];

function Preview() {
  const rows = [['Lunch', 'Food', '−₹240'], ['Salary', 'Income', '+₹58,000'], ['Metro card', 'Transport', '−₹500']];
  return (
    <div className="neu-card mx-auto mt-12 max-w-3xl p-4 text-left sm:p-6" aria-hidden>
      <div className="grid grid-cols-3 gap-3">
        {[['Income', '₹58,000', TrendingUp], ['Spent', '₹21,480', TrendingDown], ['Saved', '₹36,520', PiggyBank]].map(([l, v, I]) => (
          <div key={l} className="neu-inset p-3"><p className="flex items-center gap-1.5 text-xs text-muted"><I className="h-3.5 w-3.5" />{l}</p><p className="mt-1 text-lg font-bold tabular-nums sm:text-2xl">{v}</p></div>
        ))}
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <ul className="divide-y divide-line text-sm">
          {rows.map(([a, b, c]) => <li key={a} className="flex justify-between py-2.5"><span><span className="font-medium">{a}</span> <span className="text-muted">· {b}</span></span><span className="font-semibold tabular-nums">{c}</span></li>)}
        </ul>
        <div className="space-y-3 text-sm">
          {[['Food', 72], ['Transport', 45], ['Shopping', 96]].map(([n, p]) => (
            <div key={n}><div className="mb-1 flex justify-between"><span>{n}</span><span className="text-muted">{p}%</span></div>
              <div className="h-2.5 rounded-full bg-line"><div className={`h-full rounded-full ${p > 90 ? 'bg-warn' : 'bg-accent'}`} style={{ width: `${p}%` }} /></div></div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 md:px-8">
        <Logo />
        <nav className="flex items-center gap-2">
          <a href="#how" className="btn-ghost hidden sm:inline-flex">How it works</a>
          <a href="#faq" className="btn-ghost hidden sm:inline-flex">FAQ</a>
          {user ? <Link to="/app" className="btn-primary">Open app</Link> : (<><Link to="/login" className="btn-ghost">Log in</Link><Link to="/register" className="btn-primary">Sign up free</Link></>)}
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-4xl px-4 pb-14 pt-10 text-center md:px-8 md:pt-16">
          <p className="neu-inset mx-auto inline-block px-4 py-1.5 text-sm font-medium text-accent">Free forever · No card · Made for India (₹)</p>
          <h1 className="mt-6 text-4xl font-extrabold leading-tight sm:text-5xl md:text-6xl">Track every rupee.<br className="hidden sm:block" /> Without the spreadsheet.</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-muted">Log expenses in seconds, set budgets that warn you early, and ask an AI assistant where your money went.</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to={user ? '/app' : '/register'} className="btn-primary px-6">{user ? 'Open your dashboard' : 'Create your free account'} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
            <a href="#features" className="btn-soft px-6">See what you get</a>
          </div>
          <Preview />
        </section>

        <section id="how" className="mx-auto max-w-5xl px-4 py-12 md:px-8" aria-label="How it works">
          <h2 className="text-center text-2xl font-bold sm:text-3xl">Up and running in a minute</h2>
          <ol className="mt-8 grid gap-5 sm:grid-cols-3">
            {STEPS.map(([n, t, d]) => (
              <li key={n} className="neu-card p-5"><span className="neu-inset grid h-9 w-9 place-items-center font-bold text-accent">{n}</span><h3 className="mt-3 font-semibold">{t}</h3><p className="mt-1 text-sm text-muted">{d}</p></li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-8 md:px-8" id="features" aria-label="Features">
          <h2 className="text-center text-2xl font-bold sm:text-3xl">Only what you actually use</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="neu-card p-5">
                <span className="neu-inset mb-4 grid h-11 w-11 place-items-center text-accent"><Icon className="h-5 w-5" aria-hidden /></span>
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm text-muted">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-3xl px-4 py-14 md:px-8" aria-label="Questions">
          <h2 className="text-center text-2xl font-bold sm:text-3xl">Questions</h2>
          <div className="mt-6 space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="neu-flat group p-4">
                <summary className="cursor-pointer list-none font-semibold marker:hidden">{q}</summary>
                <p className="mt-2 text-sm text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-2xl px-4 pb-20 text-center md:px-8">
          <h2 className="text-3xl font-bold">Start in under a minute</h2>
          <p className="mt-3 text-muted">Free, with every feature included.</p>
          <Link to={user ? '/app' : '/register'} className="btn-primary mt-6 px-6">{user ? 'Open app' : 'Create your free account'}</Link>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-10 text-center text-xs text-muted md:px-8">
        <p className="flex items-center justify-center gap-1.5"><Lock className="h-3.5 w-3.5" aria-hidden />Your data is encrypted in transit and stored securely. Passwords are hashed.</p>
        <p className="mt-2">Fynloq provides budgeting and spending insights, not professional financial, tax or investment advice.</p>
        <p className="mt-2"><Link className="underline" to="/legal#terms">Terms</Link> · <Link className="underline" to="/legal#privacy">Privacy</Link></p>
        <p className="mt-2">© {new Date().getFullYear()} Fynloq</p>
      </footer>
    </div>
  );
}
