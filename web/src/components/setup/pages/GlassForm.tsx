// Full-width glass form used by every setup page that collects field data.
// Renders fields driven by the FormField spec.
//
// Two modes:
//   • Default — explicit Save button. Used for creating new points where the
//     row doesn't exist server-side yet.
//   • autoSave=true — every change fires onSubmit. Text inputs debounce 600ms
//     and also flush on blur; select / checkbox / number fire immediately.
//     The footer collapses to a single "Done" button (calls onCancel). Used
//     for editing existing points so the boss never has to remember to hit
//     "Save".

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HiCheck, HiOutlineXMark, HiOutlineArrowLeft } from 'react-icons/hi2';
import type { FormField } from '../actionSpecs';

interface Props {
  fields: FormField[];
  submitLabel?: string;
  cancelLabel?: string;
  initialValues?: Record<string, any>;
  onCancel?: () => void;
  onSubmit: (values: Record<string, any>) => void;
  intro?: React.ReactNode;
  /**
   * When true, treats onSubmit as an auto-save sink and never blocks on the
   * footer. Field changes propagate to the server in (almost) real time.
   */
  autoSave?: boolean;
}

const TEXT_DEBOUNCE_MS = 600;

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

function packValues(fields: FormField[], values: Record<string, any>) {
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
  return out;
}

export default function GlassForm({
  fields, submitLabel = 'Save', cancelLabel = 'Cancel',
  initialValues, onCancel, onSubmit, intro, autoSave = false,
}: Props) {
  const [values, setValues] = useState<Record<string, any>>(() => {
    const seed: Record<string, any> = {};
    for (const f of fields) seed[f.key] = defaultFor(f, initialValues?.[f.key]);
    return seed;
  });
  const [savingFlash, setSavingFlash] = useState(false);

  // Refs needed inside async timers so we always read the latest values
  // without stale-closure landmines.
  const valuesRef = useRef(values);
  const onSubmitRef = useRef(onSubmit);
  useEffect(() => { valuesRef.current = values; }, [values]);
  useEffect(() => { onSubmitRef.current = onSubmit; }, [onSubmit]);

  const debounceRef = useRef<number | null>(null);

  // Fires onSubmit with the current state immediately. Cancels any pending
  // debounce. Used by selects / checkboxes, by onBlur, and by unmount.
  const flush = useCallback(() => {
    if (debounceRef.current != null) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (!autoSave) return;
    // Skip when required fields are empty — server validation would reject
    // anyway, and saving partial state would clobber the existing row.
    if (!fields.every((f) => !f.required || isFilled(f, valuesRef.current[f.key]))) return;
    setSavingFlash(true);
    onSubmitRef.current(packValues(fields, valuesRef.current));
    window.setTimeout(() => setSavingFlash(false), 350);
  }, [autoSave, fields]);

  // Schedule a debounced flush. Multiple consecutive calls collapse into a
  // single save at the end of the typing burst.
  const scheduleFlush = useCallback(() => {
    if (!autoSave) return;
    if (debounceRef.current != null) clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      flush();
    }, TEXT_DEBOUNCE_MS);
  }, [autoSave, flush]);

  // Flush any pending edit when the page unmounts.
  useEffect(() => {
    return () => {
      if (debounceRef.current != null) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
        if (autoSave) onSubmitRef.current(packValues(fields, valuesRef.current));
      }
    };
    // We deliberately only run this on mount/unmount; the deps are captured
    // via refs above so they're always fresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function onEscape(e: Event) {
      if (!onCancel) return;
      e.preventDefault();
      flush();
      onCancel();
    }
    window.addEventListener('rb-setup-escape', onEscape);
    return () => window.removeEventListener('rb-setup-escape', onEscape);
  }, [onCancel, flush]);

  const valid = useMemo(
    () => fields.every((f) => !f.required || isFilled(f, values[f.key])),
    [fields, values],
  );

  function handleChange(field: FormField, v: any) {
    setValues((prev) => ({ ...prev, [field.key]: v }));
    if (!autoSave) return;
    // Selects / checkboxes / numbers are atomic edits — flush right away.
    // Text inputs go through the debounce so typing doesn't spam the server.
    if (field.type === 'input') {
      scheduleFlush();
    } else {
      // Set the latest value into the ref before flushing so we don't race
      // the upcoming useEffect-driven valuesRef update.
      valuesRef.current = { ...valuesRef.current, [field.key]: v };
      flush();
    }
  }

  function handleBlur() {
    if (autoSave) flush();
  }

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!valid) return;
    onSubmit(packValues(fields, values));
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {intro && (
        <div className="mb-3 px-1 text-[13px] text-rb-textMuted leading-relaxed">{intro}</div>
      )}
      <form
        onSubmit={submit}
        className="flex-1 min-h-0 rb-scroll overflow-y-auto pr-1 -mr-1 space-y-3"
      >
        {fields.length === 0 ? (
          <p className="text-sm text-rb-textMuted leading-relaxed">
            Nothing to configure — just confirm to drop this at your current position.
          </p>
        ) : (
          fields.map((f) => (
            <Field
              key={f.key}
              field={f}
              value={values[f.key]}
              onChange={(v) => handleChange(f, v)}
              onBlur={handleBlur}
            />
          ))
        )}
        <button type="submit" className="hidden" aria-hidden />
      </form>

      <div className="shrink-0 pt-3 mt-3 border-t border-white/5 flex items-center gap-2">
        {autoSave ? (
          <>
            <span
              className="text-[11px] text-rb-textMuted inline-flex items-center gap-1.5"
              style={{ opacity: savingFlash ? 1 : 0.6, transition: 'opacity 200ms' }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{
                  background: savingFlash ? 'var(--rb-success)' : 'var(--rb-text-muted)',
                  boxShadow: savingFlash ? '0 0 6px var(--rb-success)' : 'none',
                  transition: 'all 200ms',
                }}
              />
              {savingFlash ? 'Saved' : 'Changes save automatically'}
            </span>
            {onCancel && (
              <button onClick={onCancel} className="rb-glass-btn rb-glass-btn-ghost ml-auto">
                <HiOutlineArrowLeft size={14} /> Done
              </button>
            )}
          </>
        ) : (
          <>
            {onCancel && (
              <button onClick={onCancel} className="rb-glass-btn rb-glass-btn-ghost">
                <HiOutlineXMark size={14} /> {cancelLabel}
              </button>
            )}
            <button
              onClick={() => submit()}
              disabled={!valid}
              className="rb-glass-btn ml-auto"
              style={{
                opacity: valid ? 1 : 0.45,
                cursor: valid ? 'pointer' : 'not-allowed',
              }}
            >
              <HiCheck size={14} /> {submitLabel}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function Field({
  field, value, onChange, onBlur,
}: { field: FormField; value: any; onChange: (v: any) => void; onBlur?: () => void }) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-[12px] font-medium text-rb-textMuted">
          {field.label}{field.required && <span className="text-rb-danger ml-1">*</span>}
        </span>
        {field.type === 'number' && (field.min != null || field.max != null) && (
          <span className="text-[10px] text-rb-textMuted/60 tabular-nums">
            {field.min ?? '–'} … {field.max ?? '–'}
          </span>
        )}
      </div>

      {field.type === 'input' && (
        <input
          type="text"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={field.placeholder}
          required={field.required}
          className="rb-glass-input"
        />
      )}
      {field.type === 'number' && (
        <input
          type="number"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          onBlur={onBlur}
          placeholder={field.placeholder}
          min={field.min} max={field.max} step={field.step ?? 'any'}
          className="rb-glass-input tabular-nums"
        />
      )}
      {field.type === 'select' && (
        <select
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className="rb-glass-input"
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
              ? 'border-rb-primary/60 text-rb-text'
              : 'border-white/10 text-rb-textMuted',
          ].join(' ')}
          style={{
            background: value
              ? 'rgba(var(--rb-primary-rgb), 0.14)'
              : 'rgba(var(--rb-surface-rgb), 0.6)',
          }}
        >
          <span className={[
            'w-4 h-4 rounded grid place-items-center border',
            value ? 'bg-rb-primary border-rb-primary' : 'border-rb-textMuted/60',
          ].join(' ')}>
            {value && <HiCheck size={11} className="text-white" />}
          </span>
          <span className="text-sm">{value ? 'Yes' : 'No'}</span>
        </button>
      )}

      {field.hint && (
        <div className="text-[11px] text-rb-textMuted/80 mt-1.5">{field.hint}</div>
      )}
    </label>
  );
}
