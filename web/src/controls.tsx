// Primitive controls for the console UI.
//
// Nothing here hardcodes a color. Everything reads the token scale declared in
// styles.css and exposed through tailwind.config.js. Only the accent is
// configurable (Config.Accent in config.lua); the rest is fixed:
//   nx-900 panel base · nx-800 chrome · nx-700 body · nx-600/500 raised surfaces
//   nx-400 dividers + hover · nx-300 hairline borders
//   ink / ink-dim / ink-faint  text ramp
//   acc / acc-soft / acc-ink   accent (amber by default)
//   ok / warn / bad            status colors

import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';


interface ButtonProps {
  children?: ReactNode;
  onClick?: () => void;
  small?: boolean;
  disabled?: boolean;
  className?: string;
}

/** Filled accent button — the primary action in a footer or form. */
export function PrimaryButton({ children, onClick, small, disabled, className = '' }: ButtonProps) {
  return (
    <div
      onClick={disabled ? undefined : onClick}
      className={`${small ? 'h-[34px] px-4 text-[14.5px]' : 'h-10 px-5 text-[15.5px]'} inline-flex items-center justify-center gap-2 rounded-[8px] font-bold whitespace-nowrap transition-colors ${
        disabled
          ? 'bg-nx-500 border border-nx-300 text-ink-faint cursor-not-allowed pointer-events-none'
          : 'bg-acc text-acc-ink hover:bg-acc-soft cursor-pointer'
      } ${className}`}
    >
      {children}
    </div>
  );
}

/** Bordered surface button; muted and danger variants. */
export function OutlineButton({
  children,
  onClick,
  muted,
  danger,
  small,
  disabled,
  className = '',
}: ButtonProps & { muted?: boolean; danger?: boolean }) {
  const look = danger
    ? 'bg-nx-500 border border-nx-300 text-bad hover:bg-bad/10 hover:border-bad'
    : muted
      ? 'text-white hover:bg-nx-500'
      : 'bg-nx-500 border border-nx-300 text-white hover:bg-nx-400 hover:border-acc';
  return (
    <div
      onClick={disabled ? undefined : onClick}
      className={`${small ? 'h-[34px] px-4 text-[14.5px]' : 'h-10 px-5 text-[15.5px]'} inline-flex items-center justify-center gap-2 rounded-[8px] font-semibold whitespace-nowrap transition-colors ${
        disabled
          ? 'bg-nx-500 border border-nx-300 text-ink-faint cursor-not-allowed pointer-events-none'
          : `${look} cursor-pointer`
      } ${className}`}
    >
      {children}
    </div>
  );
}

/** Paper: bordered dark surface holding a group of rows. */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-[8px] border border-nx-300 bg-nx-500 px-4 ${className}`}>
      <div className="divide-y divide-nx-400">{children}</div>
    </div>
  );
}

/** Label + description on the left, control on the right. */
export function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children?: ReactNode }) {
  return (
    <div className="min-h-[60px] flex items-center justify-between gap-5 py-3">
      <div className="flex flex-col min-w-0">
        <span className="text-[15.5px] font-semibold text-white leading-snug">{label}</span>
        {hint ? <span className="text-[14px] font-medium text-ink-dim leading-snug mt-1">{hint}</span> : null}
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">{children}</div>
    </div>
  );
}

/** SegmentedControl: raised indicator slides between options. */
export function Segmented({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="relative flex h-10 rounded-[8px] bg-nx-500 border border-nx-300 p-[4px]">
      <div
        className="absolute top-[4px] bottom-[4px] left-[4px] rounded-[6px] bg-nx-300 shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition-transform duration-200 ease-out"
        style={{
          width: `calc((100% - 8px) / ${options.length})`,
          transform: `translateX(${idx * 100}%)`,
        }}
      />
      {options.map((o) => (
        <div
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`relative flex-1 flex items-center justify-center px-3 text-[15.5px] cursor-pointer whitespace-nowrap transition-colors ${
            value === o.value ? 'text-white font-semibold' : 'text-ink-dim font-semibold hover:text-ink'
          }`}
        >
          {o.label}
        </div>
      ))}
    </div>
  );
}

/**
 * Switch. The track carries the accent when on; the knob is the panel colour
 * punched out of it, so the state reads at a glance without a label.
 */
export function Toggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div
      role="switch"
      aria-checked={checked}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative w-[50px] h-[28px] rounded-full shrink-0 border transition-colors duration-150 ${
        disabled
          ? 'cursor-not-allowed opacity-40 border-nx-300 bg-nx-500'
          : checked
            ? 'cursor-pointer border-acc bg-acc'
            : 'cursor-pointer border-nx-300 bg-nx-500 hover:border-ink-faint'
      }`}
    >
      <span
        className={`absolute top-1/2 -translate-y-1/2 h-[20px] w-[20px] rounded-full transition-all duration-150 ${
          checked ? 'left-[26px] bg-nx-900' : 'left-[3px] bg-ink-faint'
        }`}
      />
    </div>
  );
}

/**
 * Checkbox. No tick glyph — the interface has no iconography — so a checked box
 * is a filled accent square inside the frame.
 */
export function Checkbox({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <div
      role="checkbox"
      aria-checked={checked}
      onClick={() => !disabled && onChange(!checked)}
      className={`inline-flex items-center gap-2.5 ${
        disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer group'
      }`}
    >
      <span
        className={`grid place-items-center w-[20px] h-[20px] rounded-[6px] border shrink-0 transition-colors ${
          checked ? 'border-acc bg-acc/15' : 'border-nx-300 bg-nx-500 group-hover:border-ink-faint'
        }`}
      >
        <span
          className={`rounded-[2px] bg-acc transition-all duration-100 ${
            checked ? 'w-[10px] h-[10px]' : 'w-0 h-0'
          }`}
        />
      </span>
      {label != null && (
        <span className={`text-[15px] font-semibold ${checked ? 'text-white' : 'text-ink'}`}>{label}</span>
      )}
    </div>
  );
}

/** Shared shell for the text-entry controls, so they cannot drift apart. */
const FIELD_BASE =
  'h-10 px-3.5 bg-nx-500 border rounded-[8px] text-white text-[15.5px] font-semibold ' +
  'transition-colors placeholder:font-medium';

function fieldBorder(invalid?: boolean, disabled?: boolean) {
  if (disabled) return 'border-nx-300 opacity-45 cursor-not-allowed';
  if (invalid) return 'border-bad focus:border-bad';
  return 'border-nx-300 hover:border-ink-faint focus:border-acc';
}

export function TextField({
  value,
  onChange,
  placeholder,
  disabled,
  invalid,
  className = '',
}: {
  value: string | undefined;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
}) {
  return (
    <input
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`${FIELD_BASE} ${fieldBorder(invalid, disabled)} ${className || 'w-[220px]'}`}
    />
  );
}

/**
 * Number entry with its own steppers. The native spinner is a tiny grey
 * OS-drawn control that looks nothing like the rest of this UI, so it is
 * suppressed in styles.css and replaced with the buttons below.
 */
export function NumberField({
  value,
  onChange,
  min,
  max,
  step,
  disabled,
  invalid,
  className = '',
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
}) {
  const stepBy = (dir: number) => {
    const s = step ?? 1;
    const next = Number(((Number.isFinite(value) ? value : (min ?? 0)) + dir * s).toFixed(4));
    if (min != null && next < min) return onChange(min);
    if (max != null && next > max) return onChange(max);
    onChange(next);
  };

  return (
    <div
      className={`nx-number relative inline-flex items-center ${className || 'w-[120px]'} ${
        disabled ? 'pointer-events-none' : ''
      }`}
    >
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => {
          const v = step && step < 1 ? parseFloat(e.target.value) : parseInt(e.target.value, 10);
          onChange(Number.isNaN(v) ? (min ?? 0) : v);
        }}
        className={`${FIELD_BASE} ${fieldBorder(invalid, disabled)} w-full pr-[34px] tabular-nums`}
      />
      <div className="absolute right-[4px] top-[4px] bottom-[4px] flex flex-col gap-[3px]">
        {[1, -1].map((dir) => (
          <span
            key={dir}
            onClick={() => stepBy(dir)}
            className="grid flex-1 w-[26px] place-items-center rounded-[5px] bg-nx-400 text-[14px] font-bold leading-none text-white hover:bg-acc hover:text-acc-ink cursor-pointer transition-colors select-none"
          >
            {dir > 0 ? '+' : '−'}
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Select.
//
// A native <select> renders the operating system's own list widget, which in
// CEF is a grey Windows menu with a blue highlight — completely outside this
// interface. This is a custom listbox instead.
//
// It keeps the original API (children of <option>) so every call site works
// unchanged, and the menu is portalled to <body> with fixed positioning: the
// panels are scroll containers, and an in-flow menu would be clipped by them.
// ---------------------------------------------------------------------------

interface SelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

/** Reads <option> children into a list. Nested arrays from .map() flatten. */
function readOptions(children: ReactNode): SelectOption[] {
  const out: SelectOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child) || child.type !== 'option') return;
    const p = child.props as { value?: unknown; children?: ReactNode; disabled?: boolean };
    out.push({ value: String(p.value ?? ''), label: p.children, disabled: !!p.disabled });
  });
  return out;
}

export function SelectField({
  value,
  onChange,
  children,
  disabled,
  className = '',
}: {
  value: string | number | undefined;
  onChange: (v: string) => void;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const options = useMemo(() => readOptions(children), [children]);
  // A disabled empty-valued option is the "Select…" placeholder, not a choice.
  const placeholder = options.find((o) => o.disabled && o.value === '');
  const choices = options.filter((o) => o !== placeholder);

  const current = options.find((o) => o.value === String(value ?? ''));
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [rect, setRect] = useState<{ left: number; top: number; width: number; drop: boolean } | null>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const measure = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    // Flip above the trigger when there isn't room for the menu below it.
    const wanted = Math.min(300, Math.max(120, choices.length * 40 + 12));
    const drop = window.innerHeight - r.bottom >= wanted + 8 || r.top < wanted + 8;
    setRect({ left: r.left, top: drop ? r.bottom + 6 : r.top - 6, width: r.width, drop });
  }, [choices.length]);

  useLayoutEffect(() => {
    if (!open) return;
    measure();
    setCursor(Math.max(0, choices.findIndex((o) => o.value === String(value ?? ''))));
  }, [open, measure]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close on any outside interaction. Scrolling closes rather than tracks —
  // the trigger can scroll out from under a fixed menu otherwise.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (triggerRef.current?.contains(e.target as Node)) return;
      if (menuRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    // Scrolling the page moves the trigger out from under a fixed menu, so it
    // closes -- but NOT when the scroll came from inside the menu itself.
    // Arrowing through a long list calls scrollIntoView on the highlighted row,
    // and that scroll event would otherwise close the menu the instant it
    // opened.
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const close = () => setOpen(false);
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  // Keys are handled in the capture phase and swallowed, because the dialogs
  // this sits inside bind Enter/Escape on window — without this, choosing an
  // option with Enter would also submit the form behind the menu.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const handled = ['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Home', 'End', 'Tab'];
      if (!handled.includes(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();

      if (e.key === 'Escape' || e.key === 'Tab') return setOpen(false);
      if (e.key === 'Enter') {
        const pick = choices[cursor];
        if (pick && !pick.disabled) onChange(pick.value);
        return setOpen(false);
      }
      const last = choices.length - 1;
      if (e.key === 'Home') return setCursor(0);
      if (e.key === 'End') return setCursor(last);
      setCursor((c) => Math.max(0, Math.min(last, c + (e.key === 'ArrowDown' ? 1 : -1))));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, cursor, choices, onChange]);

  // Keep the highlighted row visible while arrowing through a long list.
  useEffect(() => {
    menuRef.current?.querySelector<HTMLElement>('[data-cursor="1"]')?.scrollIntoView({ block: 'nearest' });
  }, [cursor, open]);

  return (
    <>
      <div
        ref={triggerRef}
        data-nx-select=""
        onClick={() => !disabled && setOpen((o) => !o)}
        className={`${FIELD_BASE} ${fieldBorder(false, disabled)} ${
          open ? 'border-acc' : ''
        } flex items-center gap-2 ${disabled ? '' : 'cursor-pointer'} ${className || 'w-[220px]'}`}
      >
        <span className={`flex-1 min-w-0 truncate ${current ? 'text-white' : 'text-ink-dim font-medium'}`}>
          {current ? current.label : (placeholder?.label ?? 'Select…')}
        </span>
        {/* Caret drawn from borders — no icon set involved. */}
        <span
          className={`shrink-0 border-x-[5px] border-x-transparent transition-transform duration-150 ${
            open ? 'rotate-180 border-b-[6px] border-b-acc' : 'border-t-[6px] border-t-ink-dim'
          }`}
        />
      </div>

      {open && rect &&
        createPortal(
          <div
            ref={menuRef}
            className="nx-menu fixed z-[200] max-h-[300px] overflow-y-auto rounded-[10px] border border-nx-300 bg-nx-900 py-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.85)]"
            style={{
              left: rect.left,
              width: rect.width,
              ...(rect.drop ? { top: rect.top } : { bottom: window.innerHeight - rect.top }),
            }}
          >
            {choices.length === 0 && (
              <div className="px-3.5 py-2.5 text-[14.5px] text-ink-dim">Nothing to choose from.</div>
            )}
            {choices.map((o, i) => {
              const selected = o.value === String(value ?? '');
              return (
                <div
                  key={o.value}
                  data-cursor={i === cursor ? '1' : '0'}
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => {
                    if (o.disabled) return;
                    onChange(o.value);
                    setOpen(false);
                  }}
                  className={`mx-1.5 flex h-[38px] items-center gap-2 rounded-[7px] px-2.5 text-[15px] transition-colors ${
                    o.disabled
                      ? 'cursor-not-allowed text-ink-faint opacity-50'
                      : i === cursor
                        ? 'cursor-pointer bg-nx-400 text-white font-semibold'
                        : 'cursor-pointer text-ink font-medium'
                  }`}
                >
                  <span className="flex-1 min-w-0 truncate">{o.label}</span>
                  {selected && <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-acc" />}
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}

/** Slider: white filled bar, white thumb (thumb styled in CSS). */
export function Slider({
  value,
  min,
  max,
  step,
  onChange,
  format,
  width = 'w-[200px]',
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  width?: string;
}) {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return (
    <div className="flex items-center gap-3">
      <div className={`relative ${width} h-4 flex items-center`}>
        <div className="absolute inset-x-0 h-[6px] rounded-full bg-nx-300" />
        <div className="absolute left-0 h-[6px] rounded-full bg-acc-soft" style={{ width: `${pct}%` }} />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="nexdev-range absolute inset-0 w-full h-full"
        />
      </div>
      <span className="w-[52px] text-right text-[14.5px] font-semibold text-ink tabular-nums">
        {format ? format(value) : value}
      </span>
    </div>
  );
}

/** Quantity stepper: −  n  + on a dark surface. */
export function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className="flex h-10 items-center rounded-[8px] bg-nx-500 border border-nx-300">
      <div
        onClick={() => onChange(Math.max(min, value - 1))}
        className="flex h-full w-8 items-center justify-center text-ink-dim cursor-pointer hover:text-white transition-colors"
      >
        <span className="text-[18px] leading-none">−</span>
      </div>
      <span className="w-8 text-center text-[15.5px] font-semibold text-white tabular-nums">{value}</span>
      <div
        onClick={() => onChange(Math.min(max, value + 1))}
        className="flex h-full w-8 items-center justify-center text-ink-dim cursor-pointer hover:text-white transition-colors"
      >
        <span className="text-[18px] leading-none">+</span>
      </div>
    </div>
  );
}

/** Inline status flash (success = dimmed, error = red). */
export function StatusText({ status }: { status: { kind: 'success' | 'error'; text: string } | null }) {
  if (!status) return null;
  return (
    <div
      className={`nexdev-fade-in py-1 text-[13.5px] ${
        status.kind === 'success' ? 'text-ink-dim font-semibold' : 'text-bad font-semibold'
      }`}
    >
      {status.text}
    </div>
  );
}

/** Section heading used inside panels. */
export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div className="text-[15px] font-bold text-white mb-3">{children}</div>
  );
}

/** Small dark badge chip. */
export function Badge({
  children,
  tone = 'default',
}: {
  children: ReactNode;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'white';
}) {
  const look =
    tone === 'success'
      ? 'text-ok border-ok/35 bg-ok/12'
      : tone === 'warning'
        ? 'text-warn border-warn/35 bg-warn/12'
        : tone === 'danger'
          ? 'text-bad border-bad/35 bg-bad/12'
          : tone === 'white'
            ? 'text-white border-acc/35 bg-acc/12'
            : 'text-ink-dim border-nx-300 bg-nx-500';
  return (
    <span
      className={`inline-flex items-center gap-1 h-[26px] px-2.5 rounded-full border text-[13px] font-bold whitespace-nowrap ${look}`}
    >
      {children}
    </span>
  );
}

/**
 * Named inline control. Call sites historically passed an icon name; the
 * interface has no icons any more, so the name is mapped to the word for what
 * the control does. Pass `label` to override.
 */
const ACTION_WORDS: Record<string, string> = {
  close: 'Close',
  chevronLeft: 'Back',
  chevronRight: 'Open',
  reset: 'Refresh',
  trash: 'Delete',
  pencil: 'Edit',
  plus: 'Add',
  check: 'Save',
  gear: 'Settings',
  sliders: 'Preferences',
};

export function ActionButton({
  icon,
  label,
  onClick,
  danger,
  title,
  className = '',
}: {
  icon?: string;
  label?: string;
  onClick?: () => void;
  danger?: boolean;
  title?: string;
  className?: string;
}) {
  const text = label ?? (icon ? ACTION_WORDS[icon] ?? icon : '');
  return (
    <div
      onClick={onClick}
      title={title}
      className={`h-[34px] px-3 inline-flex items-center justify-center rounded-[8px] border text-[14px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
        danger
          ? 'border-nx-300 text-white hover:border-bad hover:text-bad hover:bg-nx-500'
          : 'border-nx-300 text-white hover:border-acc hover:text-acc hover:bg-nx-500'
      } ${className}`}
    >
      {text}
    </div>
  );
}

/**
 * Sentence-cases a value that arrives from the server ('ready', 'live', …) so
 * it can be shown as-is. The UI capitalises the first letter of every visible
 * string, and these are the ones we don't author.
 */
export function sentence(value?: string | null): string {
  if (!value) return '';
  const s = String(value).replace(/[_-]+/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
