import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HiOutlineXMark, HiCheck, HiChevronDown } from 'react-icons/hi2';
import { fetchNui } from '../bridge';
import { useFadeIn } from '../hooks';
import { useSettings } from '../settings';
import type { InputField, InputPayload } from '../types';

interface Props {
  payload: InputPayload;
  visible: boolean;
  onClose: () => void;
}

// Convert raw field state -> the value Lua expects in the returned array.
function packValue(field: InputField, raw: unknown): any {
  switch (field.type) {
    case 'number': {
      if (raw === '' || raw == null) return null;
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    }
    case 'checkbox':
      return !!raw;
    case 'multi-select':
      return Array.isArray(raw) ? raw : [];
    case 'select':
    case 'input':
    default:
      return raw == null ? '' : raw;
  }
}

function fieldDefault(field: InputField): any {
  if (field.type === 'checkbox') return !!field.checked || !!field.default;
  if (field.type === 'multi-select') {
    if (Array.isArray(field.default)) return field.default;
    return [];
  }
  if (field.type === 'select') {
    return field.default != null ? field.default : (field.options?.[0]?.value ?? '');
  }
  return field.default != null ? field.default : '';
}

function isFieldFilled(field: InputField, value: unknown): boolean {
  if (field.type === 'checkbox') return true; // checkboxes are always "filled"
  if (field.type === 'multi-select') return Array.isArray(value) && value.length > 0;
  if (field.type === 'number') return value !== '' && value != null && Number.isFinite(Number(value));
  return value != null && String(value).trim().length > 0;
}

export default function InputDialog({ payload, visible, onClose }: Props) {
  const [settings] = useSettings();
  const mountedIn = useFadeIn();
  const [values, setValues] = useState<Record<number, any>>(() => {
    const seed: Record<number, any> = {};
    payload.fields.forEach((f, i) => { seed[i] = fieldDefault(f); });
    return seed;
  });

  // Reset when a new dialog opens.
  useEffect(() => {
    const seed: Record<number, any> = {};
    payload.fields.forEach((f, i) => { seed[i] = fieldDefault(f); });
    setValues(seed);
  }, [payload]);

  const cancel = useCallback(() => {
    onClose();
    fetchNui('inputCancel', {});
  }, [onClose]);

  const valid = useMemo(() => {
    return payload.fields.every((f, i) => !f.required || isFieldFilled(f, values[i]));
  }, [payload, values]);

  const submit = useCallback(() => {
    if (!valid) return;
    const arr = payload.fields.map((f, i) => packValue(f, values[i]));
    fetchNui('inputSubmit', { values: arr });
    onClose();
  }, [payload, values, valid, onClose]);

  useEffect(() => {
    function onCancelEvent() { cancel(); }
    window.addEventListener('rb-input-cancel', onCancelEvent);
    return () => window.removeEventListener('rb-input-cancel', onCancelEvent);
  }, [cancel]);

  const fadeOn = settings.animations ? (mountedIn && visible) : true;
  return (
    <div
      className="absolute inset-0 grid place-items-center rb-modal-bg pointer-events-auto z-40"
      style={{
        opacity: fadeOn ? 1 : 0,
        transition: settings.animations ? 'opacity 200ms ease-out' : 'none',
      }}
    >
      <div className="w-[460px] max-w-[92vw] rb-glass rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="relative px-5 py-4 border-b border-rb-border/70 bg-rb-panel">
          <div className="absolute inset-x-0 -top-px h-px bg-rb-gradient" />
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-[10px] tracking-[0.2em] text-rb-textMuted/80 font-semibold">
                Input
              </div>
              <div className="text-lg font-semibold text-rb-text rb-glow-text truncate">
                {payload.title}
              </div>
            </div>
            <button
              onClick={cancel}
              className="grid place-items-center w-8 h-8 rounded-lg bg-rb-surfaceAlt hover:bg-rb-danger/20 text-rb-textMuted hover:text-rb-danger transition-colors"
            >
              <HiOutlineXMark size={18} />
            </button>
          </div>
        </div>

        {/* Fields */}
        <form
          onSubmit={(e) => { e.preventDefault(); submit(); }}
          className="rb-scroll max-h-[65vh] overflow-y-auto p-4 space-y-3"
        >
          {payload.fields.map((field, idx) => (
            <FieldRow
              key={idx}
              field={field}
              value={values[idx]}
              onChange={(v) => setValues((prev) => ({ ...prev, [idx]: v }))}
            />
          ))}
          {/* Submit by Enter (form submit) */}
          <button type="submit" className="hidden" aria-hidden />
        </form>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-rb-border/70 bg-rb-surface/80 flex items-center justify-end gap-2">
          <button
            onClick={cancel}
            className="px-4 py-2 rounded-lg text-sm font-medium text-rb-textMuted hover:text-rb-text transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={!valid}
            className={[
              'px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2',
              'transition-all duration-150',
              valid
                ? 'bg-rb-gradient text-white shadow-neonSoft hover:shadow-neon'
                : 'bg-rb-surfaceAlt text-rb-textMuted cursor-not-allowed',
            ].join(' ')}
          >
            <HiCheck size={16} />
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Individual field renderers

function Label({ field }: { field: InputField }) {
  return (
    <div className="flex items-baseline justify-between mb-1">
      <label className="text-[12px] tracking-wide font-semibold text-rb-textMuted">
        {field.label}
        {field.required && <span className="text-rb-danger ml-1">*</span>}
      </label>
      {(field.min != null || field.max != null) && field.type === 'number' && (
        <span className="text-[10px] text-rb-textMuted/70">
          {field.min ?? '–'} … {field.max ?? '–'}
        </span>
      )}
    </div>
  );
}

function FieldRow({
  field,
  value,
  onChange,
}: {
  field: InputField;
  value: any;
  onChange: (v: any) => void;
}) {
  return (
    <div>
      <Label field={field} />
      {field.type === 'input' && (
        <input
          type="text"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          required={field.required}
          className="w-full px-3 py-2 rounded-lg bg-rb-surfaceAlt border border-rb-border focus:border-rb-primary focus:outline-none focus:shadow-neonSoft transition-shadow text-sm text-rb-text placeholder:text-rb-textMuted/50"
        />
      )}

      {field.type === 'number' && (
        <input
          type="number"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          placeholder={field.placeholder}
          min={field.min}
          max={field.max}
          step="any"
          className="w-full px-3 py-2 rounded-lg bg-rb-surfaceAlt border border-rb-border focus:border-rb-primary focus:outline-none focus:shadow-neonSoft transition-shadow text-sm text-rb-text placeholder:text-rb-textMuted/50"
        />
      )}

      {field.type === 'select' && (
        <SelectField field={field} value={value} onChange={onChange} />
      )}

      {field.type === 'multi-select' && (
        <MultiSelectField field={field} value={value} onChange={onChange} />
      )}

      {field.type === 'checkbox' && (
        <button
          type="button"
          onClick={() => onChange(!value)}
          className={[
            'inline-flex items-center gap-2 px-3 py-2 rounded-lg border transition-all duration-150',
            value
              ? 'bg-rb-primary/15 border-rb-primary/60 shadow-neonSoft text-rb-text'
              : 'bg-rb-surfaceAlt border-rb-border text-rb-textMuted hover:text-rb-text',
          ].join(' ')}
        >
          <div className={[
            'w-4 h-4 rounded grid place-items-center border',
            value
              ? 'bg-rb-primary border-rb-primary'
              : 'bg-transparent border-rb-textMuted/60',
          ].join(' ')}>
            {value && <HiCheck size={12} className="text-white" />}
          </div>
          <span className="text-sm">{value ? 'Yes' : 'No'}</span>
        </button>
      )}

      {field.description && (
        <div className="text-[11px] text-rb-textMuted/80 mt-1.5">{field.description}</div>
      )}
    </div>
  );
}

// SelectField renders the dropdown panel via a portal anchored off the
// trigger button's bounding rect. The InputDialog's scrollable form clips
// any normal `position: absolute` child, so before this fix the dropdown
// either got hidden behind the dialog footer or required scrolling inside
// the form to reach. Portaling to <body> + position: fixed bypasses all
// parent overflow contexts; we re-measure on scroll/resize and flip above
// the trigger if there isn't room below it.
function SelectField({ field, value, onChange }: { field: InputField; value: any; onChange: (v: any) => void }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [rect, setRect] = useState<{ top: number; left: number; width: number; flipUp: boolean } | null>(null);

  const options = field.options ?? [];
  const current = options.find((o) => String(o.value) === String(value));

  const PANEL_MAX_H = 224; // matches max-h-56

  const measure = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom;
    const flipUp = spaceBelow < PANEL_MAX_H + 16 && r.top > spaceBelow;
    setRect({
      top: flipUp ? r.top - 4 : r.bottom + 4,
      left: r.left,
      width: r.width,
      flipUp,
    });
  }, []);

  // Position the panel when it opens, and keep it pinned to the trigger if
  // the window resizes or anything scrolls underneath the dialog.
  useLayoutEffect(() => {
    if (!open) return;
    measure();
    const onScroll = () => measure();
    const onResize = () => measure();
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, measure]);

  // Click-outside closes the dropdown. Bound to capture so it fires before
  // any button onClick swallows the event.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (panelRef.current?.contains(t)) return;
      if (btnRef.current?.contains(t)) return;
      setOpen(false);
    }
    window.addEventListener('mousedown', onDown, true);
    return () => window.removeEventListener('mousedown', onDown, true);
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-3 py-2 rounded-lg bg-rb-surfaceAlt border border-rb-border focus:border-rb-primary focus:outline-none transition-colors text-sm text-rb-text flex items-center justify-between gap-2"
      >
        <span className={current ? '' : 'text-rb-textMuted/60'}>
          {current?.label ?? 'Select…'}
        </span>
        <HiChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && rect && createPortal(
        <div
          ref={panelRef}
          className="rb-scroll overflow-y-auto rounded-lg bg-rb-surface border border-rb-border shadow-panel"
          style={{
            position: 'fixed',
            top: rect.flipUp ? undefined : rect.top,
            bottom: rect.flipUp ? window.innerHeight - rect.top : undefined,
            left: rect.left,
            width: rect.width,
            maxHeight: PANEL_MAX_H,
            zIndex: 100,
          }}
        >
          {options.map((o, i) => {
            const active = String(o.value) === String(value);
            return (
              <button
                key={i}
                type="button"
                onClick={() => { onChange(o.value); setOpen(false); }}
                className={[
                  'w-full text-left px-3 py-2 text-sm transition-colors',
                  active
                    ? 'bg-rb-primary/20 text-rb-text'
                    : 'text-rb-textMuted hover:text-rb-text hover:bg-rb-surfaceAlt',
                ].join(' ')}
              >
                {o.label}
              </button>
            );
          })}
          {options.length === 0 && (
            <div className="px-3 py-2 text-sm text-rb-textMuted">No options</div>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}

function MultiSelectField({ field, value, onChange }: { field: InputField; value: any; onChange: (v: any) => void }) {
  const options = field.options ?? [];
  const selected: any[] = Array.isArray(value) ? value : [];

  function toggle(v: any) {
    if (selected.some((s) => String(s) === String(v))) {
      onChange(selected.filter((s) => String(s) !== String(v)));
    } else {
      onChange([...selected, v]);
    }
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o, i) => {
        const active = selected.some((s) => String(s) === String(o.value));
        return (
          <button
            key={i}
            type="button"
            onClick={() => toggle(o.value)}
            className={[
              'px-2.5 py-1.5 rounded-md text-xs font-medium border transition-all duration-150',
              active
                ? 'bg-rb-primary/20 border-rb-primary/60 text-rb-text shadow-neonSoft'
                : 'bg-rb-surfaceAlt border-rb-border text-rb-textMuted hover:text-rb-text',
            ].join(' ')}
          >
            {o.label}
          </button>
        );
      })}
      {options.length === 0 && (
        <div className="text-xs text-rb-textMuted">No options</div>
      )}
    </div>
  );
}
