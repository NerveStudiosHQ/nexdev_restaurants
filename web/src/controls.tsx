// Mantine-inspired dark primitives, ported 1:1 from nexdev_drugcreator.
// Strictly black and white: Mantine's dark gray scale with white as the
// only accent (red reserved for destructive/missing states).
//   #1a1b1e body · #141517 dark.8 · #25262b dark.6 (surfaces/inputs)
//   #2c2e33 dark.5 (dividers/hover) · #373a40 dark.4 (borders)
//   #c1c2c5 text · #909296 dimmed · #ffffff accent

import type { ReactNode } from 'react';

export function Icon({
  name,
  className = 'w-4 h-4',
  strokeWidth = 2,
}: {
  name: string;
  className?: string;
  strokeWidth?: number;
}) {
  const paths: Record<string, ReactNode> = {
    close: <path d="M18 6 6 18M6 6l12 12" />,
    check: <path d="M20 6 9 17l-5-5" />,
    plus: <path d="M12 5v14M5 12h14" />,
    minus: <path d="M5 12h14" />,
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m21 21-4.35-4.35" />
      </>
    ),
    sliders: (
      <>
        <path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3" />
        <path d="M14 2v4M8 10v4M16 18v4" />
      </>
    ),
    flask: (
      <>
        <path d="M9 3h6" />
        <path d="M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3" />
        <path d="M7.5 15h9" />
      </>
    ),
    pin: (
      <>
        <path d="M12 21s-7-5.4-7-11a7 7 0 0 1 14 0c0 5.6-7 11-7 11z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    target: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
      </>
    ),
    trash: (
      <>
        <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        <path d="M10 11v6M14 11v6" />
      </>
    ),
    pencil: (
      <>
        <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
      </>
    ),
    reset: (
      <>
        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
      </>
    ),
    gear: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </>
    ),
    store: (
      <>
        <path d="M3 9l1.5-5h15L21 9" />
        <path d="M3 9h18v3a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V9z" />
        <path d="M5 14v7h14v-7" />
        <path d="M9 21v-5h6v5" />
      </>
    ),
    box: (
      <>
        <path d="M21 8 12 3 3 8v8l9 5 9-5V8z" />
        <path d="M3 8l9 5 9-5" />
        <path d="M12 13v8" />
      </>
    ),
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    list: (
      <>
        <path d="M8 6h13M8 12h13M8 18h13" />
        <path d="M3 6h.01M3 12h.01M3 18h.01" />
      </>
    ),
    users: (
      <>
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    building: (
      <>
        <rect x="4" y="2" width="16" height="20" rx="1" />
        <path d="M9 22v-4h6v4" />
        <path d="M8 6h.01M16 6h.01M8 10h.01M16 10h.01M8 14h.01M16 14h.01M12 6h.01M12 10h.01M12 14h.01" />
      </>
    ),
    image: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="m21 15-5-5L5 21" />
      </>
    ),
    clipboard: (
      <>
        <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        <rect x="8" y="2" width="8" height="4" rx="1" />
        <path d="M9 12h6M9 16h6" />
      </>
    ),
    warning: (
      <>
        <path d="M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.7 3.86a2 2 0 0 0-3.4 0z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 3" />
      </>
    ),
    dollar: (
      <>
        <path d="M12 2v20" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </>
    ),
    move: (
      <>
        <path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3" />
        <path d="M2 12h20M12 2v20" />
      </>
    ),
    chair: (
      <>
        <path d="M6 19v3M18 19v3" />
        <path d="M5 12V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8" />
        <path d="M3 16a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3H3v-3z" />
      </>
    ),
    chevronLeft: <path d="m15 18-6-6 6-6" />,
    chevronRight: <path d="m9 18 6-6-6-6" />,
    chevronDown: <path d="m6 9 6 6 6-6" />,
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {paths[name] ?? null}
    </svg>
  );
}

interface ButtonProps {
  children?: ReactNode;
  onClick?: () => void;
  small?: boolean;
  disabled?: boolean;
  className?: string;
}

/** Mantine filled button (white). */
export function PrimaryButton({ children, onClick, small, disabled, className = '' }: ButtonProps) {
  return (
    <div
      onClick={disabled ? undefined : onClick}
      className={`${small ? 'h-8 px-3.5 text-[13px]' : 'h-9 px-[18px] text-[14px]'} inline-flex items-center justify-center gap-2 bg-white text-black rounded-[8px] font-semibold cursor-pointer whitespace-nowrap hover:bg-white/[0.85] transition-colors ${
        disabled ? 'opacity-40 pointer-events-none' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

/** Mantine default variant (dark surface + border); muted/danger variants. */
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
    ? 'bg-[#25262b] border border-[#373a40] text-red-400/80 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30'
    : muted
      ? 'text-[#909296] hover:bg-[#25262b] hover:text-[#c1c2c5]'
      : 'bg-[#25262b] border border-[#373a40] text-[#c1c2c5] hover:bg-[#2c2e33] hover:text-white';
  return (
    <div
      onClick={disabled ? undefined : onClick}
      className={`${small ? 'h-8 px-3.5 text-[13px]' : 'h-9 px-[18px] text-[14px]'} inline-flex items-center justify-center gap-2 rounded-[8px] font-medium cursor-pointer whitespace-nowrap transition-colors ${look} ${
        disabled ? 'opacity-40 pointer-events-none' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

/** Paper: bordered dark surface holding a group of rows. */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-[8px] border border-[#373a40] bg-[#25262b] px-4 ${className}`}>
      <div className="divide-y divide-[#2c2e33]">{children}</div>
    </div>
  );
}

/** Label + description on the left, control on the right. */
export function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children?: ReactNode }) {
  return (
    <div className="min-h-[54px] flex items-center justify-between gap-4 py-2.5">
      <div className="flex flex-col min-w-0">
        <span className="text-[14px] font-medium text-[#c1c2c5] leading-snug">{label}</span>
        {hint ? <span className="text-[12px] text-[#909296] leading-snug mt-0.5">{hint}</span> : null}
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
    <div className="relative flex h-10 rounded-[8px] bg-[#141517] p-[4px]">
      <div
        className="absolute top-[4px] bottom-[4px] left-[4px] rounded-[6px] bg-[#373a40] shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition-transform duration-200 ease-out"
        style={{
          width: `calc((100% - 8px) / ${options.length})`,
          transform: `translateX(${idx * 100}%)`,
        }}
      />
      {options.map((o) => (
        <div
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`relative flex-1 flex items-center justify-center px-3 text-[14px] cursor-pointer whitespace-nowrap transition-colors ${
            value === o.value ? 'text-white font-medium' : 'text-[#909296] font-medium hover:text-[#c1c2c5]'
          }`}
        >
          {o.label}
        </div>
      ))}
    </div>
  );
}

/** Switch: white filled when on. */
export function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div
      onClick={() => onChange(!checked)}
      className={`relative w-[42px] h-[24px] rounded-full cursor-pointer transition-colors flex-shrink-0 ${
        checked ? 'bg-white' : 'bg-[#25262b] border border-[#373a40]'
      }`}
    >
      <span
        className={`absolute top-1/2 -translate-y-1/2 h-[18px] w-[18px] rounded-full transition-all shadow-[0_1px_3px_rgba(0,0,0,0.4)] ${
          checked ? 'left-[21px] bg-black' : 'left-[3px] bg-white/70'
        }`}
      />
    </div>
  );
}

export function TextField({
  value,
  onChange,
  placeholder,
  disabled,
  className = '',
}: {
  value: string | undefined;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <input
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`h-9 px-3 bg-[#25262b] border border-[#373a40] rounded-[8px] text-[#c1c2c5] text-[14px] font-normal focus:border-white/40 transition-colors disabled:opacity-50 ${className || 'w-[220px]'}`}
    />
  );
}

export function NumberField({
  value,
  onChange,
  min,
  max,
  step,
  className = '',
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
}) {
  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      value={Number.isFinite(value) ? value : ''}
      onChange={(e) => {
        const v = step && step < 1 ? parseFloat(e.target.value) : parseInt(e.target.value, 10);
        onChange(Number.isNaN(v) ? (min ?? 0) : v);
      }}
      className={`h-9 px-3 bg-[#25262b] border border-[#373a40] rounded-[8px] text-[#c1c2c5] text-[14px] focus:border-white/40 transition-colors ${className || 'w-[90px]'}`}
    />
  );
}

export function SelectField({
  value,
  onChange,
  children,
  className = '',
}: {
  value: string | number | undefined;
  onChange: (v: string) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <select
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      className={`h-9 px-2.5 bg-[#25262b] border border-[#373a40] rounded-[8px] text-[#c1c2c5] text-[14px] cursor-pointer focus:border-white/40 transition-colors ${className || 'w-[220px]'}`}
    >
      {children}
    </select>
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
        <div className="absolute inset-x-0 h-[6px] rounded-full bg-[#373a40]" />
        <div className="absolute left-0 h-[6px] rounded-full bg-white/[0.85]" style={{ width: `${pct}%` }} />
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
      <span className="w-[52px] text-right text-[13px] font-medium text-[#c1c2c5] tabular-nums">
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
    <div className="flex h-9 items-center rounded-[8px] bg-[#25262b] border border-[#373a40]">
      <div
        onClick={() => onChange(Math.max(min, value - 1))}
        className="flex h-full w-8 items-center justify-center text-[#909296] cursor-pointer hover:text-white transition-colors"
      >
        <Icon name="minus" className="w-3.5 h-3.5" />
      </div>
      <span className="w-8 text-center text-[14px] font-medium text-white tabular-nums">{value}</span>
      <div
        onClick={() => onChange(Math.min(max, value + 1))}
        className="flex h-full w-8 items-center justify-center text-[#909296] cursor-pointer hover:text-white transition-colors"
      >
        <Icon name="plus" className="w-3.5 h-3.5" />
      </div>
    </div>
  );
}

/** Inline status flash (success = dimmed, error = red). */
export function StatusText({ status }: { status: { kind: 'success' | 'error'; text: string } | null }) {
  if (!status) return null;
  return (
    <div
      className={`nexdev-fade-in py-1 text-[12px] ${
        status.kind === 'success' ? 'text-[#909296] font-medium' : 'text-red-400 font-medium'
      }`}
    >
      {status.text}
    </div>
  );
}

/** Section heading used inside panels. */
export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div className="text-[11px] font-semibold tracking-wide text-[#5c5f66] uppercase mb-2">{children}</div>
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
      ? 'text-emerald-400 border-emerald-400/30 bg-emerald-400/10'
      : tone === 'warning'
        ? 'text-amber-400 border-amber-400/30 bg-amber-400/10'
        : tone === 'danger'
          ? 'text-red-400 border-red-400/30 bg-red-400/10'
          : tone === 'white'
            ? 'text-white border-white/30 bg-white/10'
            : 'text-[#909296] border-[#373a40] bg-[#25262b]';
  return (
    <span
      className={`inline-flex items-center gap-1 h-[20px] px-2 rounded-full border text-[11px] font-semibold whitespace-nowrap ${look}`}
    >
      {children}
    </span>
  );
}

/** Ghost square icon button (header close, etc.). */
export function IconButton({
  icon,
  onClick,
  danger,
  title,
  className = '',
}: {
  icon: string;
  onClick?: () => void;
  danger?: boolean;
  title?: string;
  className?: string;
}) {
  return (
    <div
      onClick={onClick}
      title={title}
      className={`grid place-items-center w-8 h-8 rounded-[8px] cursor-pointer transition-colors ${
        danger
          ? 'text-[#909296] hover:text-red-400 hover:bg-red-500/10'
          : 'text-[#909296] hover:text-white hover:bg-[#2c2e33]'
      } ${className}`}
    >
      <Icon name={icon} className="w-4 h-4" />
    </div>
  );
}
