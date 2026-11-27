import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, Plus, MessageSquare, Info } from 'lucide-react';
import api, { errMsg } from '../services/api.js';
import { Spinner, PageHeader } from '../components/ui.jsx';

const SUGGESTIONS = [
  'Where did most of my money go this month?',
  'Compare this month with last month',
  'Am I exceeding any budgets?',
  'How much could I save by cutting shopping by 20%?',
  'Suggest ways to improve my savings',
  'Summarize my financial activity',
];

export default function Assistant() {
  const [convs, setConvs] = useState([]);
  const [convId, setConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [quota, setQuota] = useState(null);
  const endRef = useRef(null);

  const loadConvs = () => api.get('/ai/conversations').then((r) => setConvs(r.data.data)).catch(() => {});
  useEffect(() => { loadConvs(); api.get('/ai/quota').then((r) => setQuota(r.data.data)).catch(() => {}); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, busy]);

  async function open(id) {
    setConvId(id); setError('');
    try { const { data } = await api.get(`/ai/conversations/${id}/messages`); setMessages(data.data); } catch (e) { setError(errMsg(e)); }
  }
  const fresh = () => { setConvId(null); setMessages([]); setError(''); };

  async function send(text) {
    const message = (text ?? input).trim();
    if (!message || busy) return;
    setInput(''); setError(''); setBusy(true);
    setMessages((m) => [...m, { id: `tmp${Date.now()}`, role: 'user', content: message }]);
    try {
      const { data } = await api.post('/ai/chat', { message, conversationId: convId || undefined });
      setConvId(data.data.conversationId);
      if (data.data.quota) setQuota(data.data.quota);
      setMessages((m) => [...m, { id: `a${Date.now()}`, role: 'assistant', content: data.data.reply }]);
      loadConvs();
    } catch (e) {
      setError(errMsg(e));
      setMessages((m) => m.slice(0, -1)); setInput(message); // let them retry without retyping
    } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="AI Assistant" subtitle="Ask about your spending, budgets and savings">
        <button className="btn-soft" onClick={fresh}><Plus className="h-4 w-4" aria-hidden />New chat</button>
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-4">
        <aside className="neu-card hidden max-h-[60vh] overflow-y-auto p-3 lg:block" aria-label="Past conversations">
          <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-muted">History</p>
          {convs.length === 0 && <p className="px-2 text-sm text-muted">No conversations yet.</p>}
          {convs.map((c) => (
            <button key={c.id} onClick={() => open(c.id)} className={`flex w-full items-start gap-2 rounded-ctl px-2.5 py-2.5 text-left text-sm ${convId === c.id ? 'bg-base text-accent shadow-pressed' : 'text-muted hover:text-ink'}`}>
              <MessageSquare className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span className="line-clamp-2">{c.title}</span>
            </button>
          ))}
        </aside>

        <section className="neu-card flex h-[calc(100vh-15rem)] min-h-[420px] flex-col p-0 lg:col-span-3" aria-label="Chat">
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5" aria-live="polite">
            {messages.length === 0 && !busy && (
              <div className="mx-auto max-w-md py-6 text-center">
                <span className="neu-inset mx-auto mb-3 grid h-12 w-12 place-items-center text-accent"><Sparkles className="h-6 w-6" aria-hidden /></span>
                <p className="font-semibold">Ask me about your money</p>
                <p className="mt-1 text-sm text-muted">I use your real transactions and budgets — I won’t make up numbers.</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="btn-soft !min-h-[40px] !px-3 text-left text-sm font-medium">{s}</button>)}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] whitespace-pre-wrap rounded-card px-4 py-3 text-[15px] leading-relaxed ${m.role === 'user' ? 'bg-accent text-white' : 'neu-flat'}`}>{m.content}</div>
              </div>
            ))}
            {busy && <div className="flex justify-start"><div className="neu-flat flex items-center gap-2 px-4 py-3 text-sm text-muted"><Spinner />Thinking…</div></div>}
            {error && <p role="alert" className="rounded-ctl bg-red-50 px-3 py-2 text-sm text-bad">{error}</p>}
            <div ref={endRef} />
          </div>
          <div className="border-t border-line p-3 sm:p-4">
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2">
              <label htmlFor="chat" className="sr-only">Message</label>
              <input id="chat" className="field" maxLength={1000} placeholder="Ask about your spending…" value={input} onChange={(e) => setInput(e.target.value)} disabled={busy} />
              <button className="btn-primary !px-4" disabled={busy || !input.trim()} aria-label="Send"><Send className="h-5 w-5" /></button>
            </form>
            {quota && <p className="mt-2 text-xs text-muted" aria-live="polite">Free AI today: <strong className="text-ink">{quota.guaranteedLeft}</strong> guaranteed message{quota.guaranteedLeft === 1 ? '' : 's'} left{quota.maxLeft > quota.guaranteedLeft ? `, up to ${quota.maxLeft} if shared capacity allows` : ''}. Resets daily at 5:30 AM IST.</p>}
            <p className="mt-2 flex items-start gap-1.5 text-xs text-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />Budgeting and spending insights only — not professional financial, tax or investment advice. Summaries of your data (no passwords or personal details) are sent to our AI provider to answer.</p>
          </div>
        </section>
      </div>
    </>
  );
}
