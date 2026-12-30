import { useState, type FormEvent } from 'react';
import { closureSchema, type BlockEvent } from '../../shared/event.ts';
import type { EventEdit } from '../../shared/overrides.ts';
import { fromForm, toForm, type EditForm } from './form.ts';

const CLOSURE_LABEL: Record<BlockEvent['closure'], string> = {
  approved: 'חסימה מאושרת',
  reported: 'דיווח בחדשות',
  expected: 'חסימה צפויה',
  possible: 'הפגנה בלבד',
  forbidden: 'הפגנה, אסור לחסום כבישים',
};

interface EditEventProps {
  original: BlockEvent;
  current: BlockEvent;
  isBusy: boolean;
  onSave: (edit: EventEdit | null) => void;
  onCancel: () => void;
}

export function EditEvent({ original, current, isBusy, onSave, onCancel }: EditEventProps) {
  const [form, setForm] = useState(() => toForm(current));
  const [error, setError] = useState<string | null>(null);
  const update = (change: Partial<EditForm>) => setForm((previous) => ({ ...previous, ...change }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = fromForm(form, original);
    if (!result.ok) return setError(result.message);
    setError(null);
    onSave(result.edit);
  };

  const field = (name: Exclude<keyof EditForm, 'closure' | 'roads'>, label: string, type = 'text') => (
    <label>
      <span>{label}</span>
      <input type={type} value={form[name]} onChange={(change) => update({ [name]: change.target.value })} />
    </label>
  );

  return (
    <form className="form" onSubmit={submit} aria-label={`עריכת ${original.title}`}>
      {field('title', 'שם האירוע')}
      <div className="form-pair">
        {field('city', 'עיר')}
        {field('place', 'מקום')}
      </div>
      <p className="quiet">שינוי של העיר או המקום מסיר את הסימון מהמפה.</p>
      <div className="form-pair">
        {field('day', 'תאריך התחלה', 'date')}
        {field('start', 'שעת התחלה', 'time')}
        {field('endDay', 'תאריך סיום', 'date')}
        {field('end', 'שעת סיום (ריק אם לא פורסמה)', 'time')}
      </div>
      <label>
        <span>רחובות חסומים, אחד בכל שורה</span>
        <textarea rows={4} value={form.roads} onChange={(change) => update({ roads: change.target.value })} />
      </label>
      <label>
        <span>סוג</span>
        <select
          value={form.closure}
          onChange={(change) => update({ closure: closureSchema.parse(change.target.value) })}
        >
          {closureSchema.options
            .filter((option) => option !== 'reported' || original.closure === 'reported')
            .map((option) => <option key={option} value={option}>{CLOSURE_LABEL[option]}</option>)}
        </select>
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions">
        <button type="submit" className="button" disabled={isBusy}>שמירה</button>
        <button type="button" className="text-button" onClick={onCancel}>ביטול</button>
        <button type="button" className="text-button" disabled={isBusy} onClick={() => onSave(null)}>
          חזרה למקור
        </button>
      </div>
    </form>
  );
}
