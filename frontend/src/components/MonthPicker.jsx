import { ChevronLeft, ChevronRight } from 'lucide-react';
import { monthLong, shiftMonth, ym } from '../utils/format.js';

export default function MonthPicker({ value, onChange }) {
  const isNow = value >= ym();
  return (
    <div className="neu-flat flex items-center gap-1 p-1">
      <button className="btn-ghost !min-h-[40px] !px-2" onClick={() => onChange(shiftMonth(value, -1))} aria-label="Previous month"><ChevronLeft className="h-5 w-5" /></button>
      <span className="min-w-[8.5rem] text-center text-sm font-semibold">{monthLong(value)}</span>
      <button className="btn-ghost !min-h-[40px] !px-2" disabled={isNow} onClick={() => onChange(shiftMonth(value, 1))} aria-label="Next month"><ChevronRight className="h-5 w-5" /></button>
    </div>
  );
}
