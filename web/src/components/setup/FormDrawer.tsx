// Inline form drawer used by every setup tab that needs to collect data
// before firing an action. Lives inside the tab content (no modal overlay,
// no portal) and renders fields driven by a FormField spec.

import { useEffect, useRef, useState } from 'react';
import { HiOutlineXMark, HiCheck } from 'react-icons/hi2';
import type { FormField } from './actionSpecs';

interface Props {
  title: string;
  description?: string;
  fields: FormField[];
  submitLabel?: string;
  onCancel: () => void;
  onSubmit: (values: Record<string, any>) => void;
  initialValues?: Record<string, any>;
}

function defaultFor(f: FormField, override?: any): any {
  if (override !== undefined && override !== null) return override;
  if (f.defaultValue !== undefined) return f.defaultValue;
  if (f.type === 'checkbox') return false;
  if (f.type === 'number')   return '';
  if (f.type === 'select')   return f.options?.[0]?.value ?? '';
  return '';
}

function isFilled(f: FormField, v: any): boolean {
  if (f.type === 'checkbox') return true;
  if (f.type === 'number')   return v !== '' && v !== null && Number.isFinite(Number(v));
  return v != null && String(v).trim() !== '';
}

export default function FormDrawer({
  title,
  description,
  fields,
  submitLabel = 'Confirm',
  onCancel,
  onSubmit,
  initialValues,
}: Props) {
  const [values, setValues] = useState<Record<string, any>>(() => {
    const seed: Record<string, any> = {};
    for (const f of fields) seed[f.key] = defaultFor(f, initialValues?.[f.key]);
    return seed;
  });
  const firstInputRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null);

  useEffect(() => {
    // Focus the first non-checkbox field for keyboard-first flow.
    firstInputRef.current?.focus();
  }, []);

  // Trap Esc so it cancels the drawer instead of closing the whole tool.
  useEffect(() => {
    function onTrap(e: Event) {
      e.preventDefault();
      onCancel();
    }
    window.addEventListener('rb-setup-escape', onTrap);
    return () => window.removeEventListener('rb-setup-escape', onTrap);
  }, [onCancel]);

  const valid = fields.every((f) => !f.required || isFilled(f, values[f.key]));

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!valid) return;
    const out: Record<string, any> = {};
    for (const f of fields) {
      const raw = values[f.key];
      if (f.type === 'number') {
        out[f.key] = raw === '' || raw == null ? null : Number(raw);
      } else if (f.type === 'checkbox') {
        out[f.key] = !!raw;
      } else {
        out[f.key] = raw ?? '';
      }
    }
    onSubmit(out);
  }

  return (
    <aside className="w-[380px] shrink-0 border-l border-rb-border/60 bg-rb-bg/55 flex flex-col rb-fade-in">
      <div className="shrink-0 px-4 py-3 border-b border-rb-border/60 flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-[10px] tracking-widest text-rb-textMuted/80 font-bold">Configure</div>
          <div className="text-base font-bold text-rb-text">{title}</div>
          {description && (
            <div className="text-[11px] text-rb-textMuted leading-snug mt-1">{description}</div>
          )}
        </div>
        <button
          onClick={onCancel}
          className="grid place-items-center w-7 h-7 rounded-md bg-rb-surfaceAlt hover:bg-rb-danger/20 text-rb-textMuted hover:text-rb-danger transition-colors"
          title="Cancel"
        >
          <HiOutlineXMark size={14} />
        </button>
      </div>

      <form onSubmit={submit} className="flex-1 min-h-0 rb-scroll overflow-y-auto p-4 space-y-3">
        {fields.length === 0 ? (
          <p className="text-sm text-rb-textMuted leading-relaxed">
            No fields to configure — just confirm to drop this at your current position.
          </p>
        ) : (
          fields.map((f, i) => (
            <FieldRow
              key={f.key}
              field={f}
              value={values[f.key]}
              onChange={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))}
              firstRef={i === 0 ? (el) => { firstInputRef.current = el; } : undefined}
            />
          ))
        )}
        <button type="submit" className="hidden" aria-hidden />
      </form>

      <div className="shrink-0 px-4 py-3 border-t border-rb-border/60 flex items-center gap-2">
        <button
          onClick={onCancel}
          className="flex-1 px-3 py-2 rounded-lg text-sm font-semibold bg-rb-surfaceAlt text-rb-textMuted"
        >
          Cancel
        </button>
        <button
          onClick={() => submit()}
          disabled={!valid}
          className={[
            'flex-1 px-3 py-2 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all',
            valid
              ? 'bg-rb-gradient text-white shadow-neonSoft hover:shadow-neon'
              : 'bg-rb-surfaceAlt text-rb-textMuted cursor-not-allowed',
          ].join(' ')}
        >
          <HiCheck size={14} /> {submitLabel}
        </button>
      </div>

      <style>{`
        .rb-fade-in {
          animation: rbFade 200ms cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .rb-form-input {
          width: 100%;
          padding: 0.5rem 0.7rem;
          border-radius: 0.5rem;
          background: var(--rb-surface-alt);
          border: 1px solid var(--rb-border);
          color: var(--rb-text);
          font-size: 0.875rem;
          outline: none;
          transition: box-shadow 120ms, border-color 120ms;
        }
        .rb-form-input:focus {
          border-color: rgba(var(--rb-primary-rgb), 0.6);
          box-shadow: 0 0 14px -4px var(--rb-primary);
        }
      `}</style>
    </aside>
  );
}

function FieldRow({
  field,
  value,
  onChange,
  firstRef,
}: {
  field: FormField;
  value: any;
  onChange: (v: any) => void;
  firstRef?: (el: HTMLInputElement | HTMLSelectElement | null) => void;
}) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-[11px] tracking-wider font-semibold text-rb-textMuted">
          {field.label}{field.required && <span className="text-rb-danger ml-1">*</span>}
        </span>
        {(field.min != null || field.max != null) && field.type === 'number' && (
          <span className="text-[10px] text-rb-textMuted/60 tabular-nums">
            {field.min ?? '–'} … {field.max ?? '–'}
          </span>
        )}
      </div>

      {field.type === 'input' && (
        <input
          ref={firstRef as any}
          type="text"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          required={field.required}
          className="rb-form-input"
        />
      )}

      {field.type === 'number' && (
        <input
          ref={firstRef as any}
          type="number"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          placeholder={field.placeholder}
          min={field.min}
          max={field.max}
          step={field.step ?? 'any'}
          className="rb-form-input tabular-nums"
        />
      )}

      {field.type === 'select' && (
        <select
          ref={firstRef as any}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className="rb-form-input"
        >
          {field.options?.map((o) => (
            <option key={String(o.value)} value={o.value}>{o.label}</option>
          ))}
        </select>
      )}

      {field.type === 'checkbox' && (
        <button
          type="button"
          onClick={() => onChange(!value)}
          className={[
            'inline-flex items-center gap-2 px-3 py-2 rounded-lg border transition-all',
            value
              ? 'bg-rb-primary/15 border-rb-primary/60 shadow-neonSoft text-rb-text'
              : 'bg-rb-surfaceAlt border-rb-border text-rb-textMuted',
          ].join(' ')}
        >
          <span className={[
            'w-4 h-4 rounded grid place-items-center border',
            value ? 'bg-rb-primary border-rb-primary' : 'bg-transparent border-rb-textMuted/60',
          ].join(' ')}>
            {value && <HiCheck size={11} className="text-white" />}
          </span>
          <span className="text-sm">{value ? 'Yes' : 'No'}</span>
        </button>
      )}

      {field.hint && (
        <div className="text-[10px] text-rb-textMuted/80 mt-1.5">{field.hint}</div>
      )}
    </label>
  );
}
