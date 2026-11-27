import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import TransactionForm from './TransactionForm.jsx';

const Ctx = createContext({ openAdd: () => {} });
export const useQuickAdd = () => useContext(Ctx);

/** Provides openAdd() anywhere in the app, a floating "+" button, and the "n" keyboard shortcut. */
export function QuickAddProvider({ children }) {
  const [open, setOpen] = useState(false);
  const openAdd = useCallback(() => setOpen(true), []);

  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey && !['input', 'textarea', 'select'].includes(tag) && !e.target?.isContentEditable) { e.preventDefault(); setOpen(true); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <Ctx.Provider value={{ openAdd }}>
      {children}
      <button onClick={openAdd} aria-label="Add transaction"
        className="fixed bottom-[76px] right-4 z-40 flex h-14 items-center gap-2 rounded-full bg-accent px-5 font-semibold text-white shadow-raised transition hover:brightness-110 active:scale-95 md:bottom-8 md:right-8">
        <Plus className="h-6 w-6" aria-hidden /><span className="hidden sm:inline">Add</span>
      </button>
      {open && <TransactionForm onClose={() => setOpen(false)} onSaved={() => setOpen(false)} />}
    </Ctx.Provider>
  );
}
