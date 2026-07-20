import { useEffect, useState } from 'react';
import {
  HiOutlineXMark,
  HiOutlineSwatch,
  HiOutlineSquaresPlus,
  HiOutlineBolt,
  HiOutlineCommandLine,
  HiOutlineArrowPath,
  HiOutlineArrowLeft,
  HiOutlineExclamationTriangle,
  HiCheck,
} from 'react-icons/hi2';
import { fetchNui } from '../bridge';
import {
  getServerColors,
  resetSettings,
  THEME_PRESETS,
  useSettings,
  type PanelPosition,
  type DispatchAnchor,
  type ScaleMode,
} from '../settings';
import { useFadeIn } from '../hooks';
import type { DispatchConfig } from '../types';

interface Props {
  visible: boolean;
  onClose: () => void;
  dispatchCfg: DispatchConfig;
}

type Tab = 'theme' | 'layout' | 'behavior' | 'keybinds';

const TABS: Array<{ id: Tab; label: string; Icon: any }> = [
  { id: 'theme',    label: 'Theme',    Icon: HiOutlineSwatch },
  { id: 'layout',   label: 'Layout',   Icon: HiOutlineSquaresPlus },
  { id: 'behavior', label: 'Behavior', Icon: HiOutlineBolt },
  { id: 'keybinds', label: 'Keybinds', Icon: HiOutlineCommandLine },
];

export default function Settings({ visible, onClose, dispatchCfg }: Props) {
  const [tab, setTab] = useState<Tab>('theme');
  const [settings, update] = useSettings();
  const mountedIn = useFadeIn();
  // Local two-step confirm for the Reset button — using the browser's
  // native `confirm()` opens an OS-level dialog outside the FiveM CEF
  // window, which jumps the player out of the game. The in-panel overlay
  // below renders inside the UI like every other modal.
  const [confirmReset, setConfirmReset] = useState(false);

  // Tell Lua the panel is open so focus stays on the cursor even when no
  // context / input / alert is open behind it (Settings might be opened via
  // the cog button inside a context menu, or stand-alone after F7).
  useEffect(() => {
    fetchNui('settingsOpen', {});
  }, []);

  function close() {
    onClose();
    fetchNui('settingsClose', {});
  }

  const fadeOn = settings.animations ? (mountedIn && visible) : true;

  return (
    <div
      className="absolute inset-0 grid place-items-center rb-modal-bg pointer-events-auto"
      style={{
        // Inline zIndex — Tailwind's default z scale tops out at z-50, so
        // `z-60` silently degrades to z-auto and lets the dashboard's z-30
        // paint on top. We need this above ALL other overlays.
        zIndex: 70,
        opacity: fadeOn ? 1 : 0,
        transition: settings.animations ? 'opacity 200ms ease-out' : 'none',
      }}
    >
      <div className="w-[760px] max-w-[94vw] h-[560px] max-h-[90vh] rb-glass rounded-2xl overflow-hidden flex flex-col">

        {/* Header */}
        <div className="relative px-5 py-4 border-b border-rb-border/70 bg-rb-panel shrink-0">
          <div className="absolute inset-x-0 -top-px h-px bg-rb-gradient" />
          <div className="flex items-center gap-3">
            {/* Back button — closing Settings doesn't close whatever was
                beneath it (the context menu or dashboard stays mounted), so
                this naturally returns the player to the previous menu. */}
            <button
              onClick={close}
              className="grid place-items-center w-9 h-9 rounded-lg bg-rb-surfaceAlt hover:bg-rb-primary/20 text-rb-textMuted hover:text-rb-text transition-colors"
              title="Back"
              aria-label="Back"
            >
              <HiOutlineArrowLeft size={16} />
            </button>
            <div className="grid place-items-center w-9 h-9 rounded-lg bg-rb-primary/15 border border-rb-primary/40">
              <HiOutlineSwatch size={18} className="text-rb-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[10px] tracking-wider text-rb-textMuted/80 font-bold">
                NEXDEV Businesses
              </div>
              <div className="text-lg font-bold text-rb-text rb-glow-text">
                UI Preferences
              </div>
            </div>
            <button
              onClick={() => setConfirmReset(true)}
              className="px-3 py-1.5 rounded-lg bg-rb-surfaceAlt hover:bg-rb-danger/20 text-rb-textMuted hover:text-rb-danger transition-colors text-[11px] tracking-wide font-semibold inline-flex items-center gap-1.5"
              title="Reset to defaults"
            >
              <HiOutlineArrowPath size={12} /> Reset
            </button>
            <button
              onClick={close}
              className="grid place-items-center w-8 h-8 rounded-lg bg-rb-surfaceAlt hover:bg-rb-danger/20 text-rb-textMuted hover:text-rb-danger transition-colors"
              title="Close"
              aria-label="Close"
            >
              <HiOutlineXMark size={18} />
            </button>
          </div>
        </div>

        {/* Body — tabs on left, content on right */}
        <div className="flex-1 min-h-0 flex">
          <nav className="w-44 shrink-0 border-r border-rb-border/60 bg-rb-bg/30 p-2 space-y-1">
            {TABS.map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={[
                    'w-full text-left px-3 py-2 rounded-lg transition-all duration-150 inline-flex items-center gap-2.5 text-sm font-medium',
                    active
                      ? 'bg-rb-primary/15 text-rb-text border border-rb-primary/40 shadow-neonSoft'
                      : 'text-rb-textMuted hover:text-rb-text hover:bg-rb-surfaceAlt border border-transparent',
                  ].join(' ')}
                >
                  <Icon size={14} />
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex-1 min-w-0 rb-scroll overflow-y-auto p-5">
            {tab === 'theme'    && <ThemeTab settings={settings} update={update} />}
            {tab === 'layout'   && <LayoutTab settings={settings} update={update} />}
            {tab === 'behavior' && <BehaviorTab settings={settings} update={update} />}
            {tab === 'keybinds' && <KeybindsTab dispatchCfg={dispatchCfg} />}
          </div>
        </div>

        {/* In-panel reset-to-defaults confirmation. Renders inside the
            Settings shell so it doesn't escape the FiveM CEF window the
            way the native `confirm()` did. */}
        {confirmReset && (
          <ResetConfirm
            onCancel={() => setConfirmReset(false)}
            onConfirm={() => {
              resetSettings();
              setConfirmReset(false);
            }}
          />
        )}
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------
// Reset confirmation overlay — sits inside the Settings panel, dims the
// content underneath, captures Escape to cancel. Same visual language as
// AlertDialog so it reads as "official" rather than improvised.
// --------------------------------------------------------------------------
function ResetConfirm({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.stopPropagation(); onCancel(); }
      if (e.key === 'Enter')  { e.stopPropagation(); onConfirm(); }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onCancel, onConfirm]);

  return (
    <div
      className="absolute inset-0 grid place-items-center rb-modal-bg"
      style={{ zIndex: 1 }}
    >
      <div className="w-[380px] max-w-[90%] rb-glass rounded-2xl overflow-hidden">
        <div className="px-6 pt-6 pb-2 text-center">
          <div className="inline-grid place-items-center w-12 h-12 rounded-full mb-3"
               style={{
                 backgroundColor: 'rgba(var(--rb-danger-rgb), 0.15)',
                 border: '1px solid rgba(var(--rb-danger-rgb), 0.4)',
                 color: 'var(--rb-danger)',
               }}>
            <HiOutlineExclamationTriangle size={22} />
          </div>
          <div className="text-lg font-semibold text-rb-text">
            Reset UI preferences?
          </div>
          <div className="mt-2 text-[13px] text-rb-textMuted leading-relaxed">
            Every personal preference — theme, layout, keybinds, behavior — goes back to defaults. This only affects your client.
          </div>
        </div>

        <div className="px-5 pb-5 pt-4 flex items-center gap-2 justify-end">
          <button
            onClick={onCancel}
            className="rb-glass-btn rb-glass-btn-ghost"
          >
            <HiOutlineXMark size={14} />
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="rb-glass-btn rb-glass-btn-danger"
          >
            <HiOutlineArrowPath size={14} />
            Reset everything
          </button>
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------
// Tabs
// --------------------------------------------------------------------------

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <div className="text-[11px] tracking-wider font-bold text-rb-textMuted/80 mb-2">
        {title}
      </div>
      {hint && <div className="text-[12px] text-rb-textMuted mb-3">{hint}</div>}
      <div>{children}</div>
    </section>
  );
}

function ThemeTab({ settings, update }: { settings: ReturnType<typeof useSettings>[0]; update: ReturnType<typeof useSettings>[1] }) {
  // 'server' is a virtual preset that mirrors whatever Config.UI.colors
  // Lua pushed at boot. Lets server owners ship a custom palette and have
  // the player still see it as a "preset" they can return to.
  const server = getServerColors();
  const allPresets = [
    {
      key: 'server',
      label: 'Server default',
      swatch: server.primary,
      colors: server,
    },
    ...THEME_PRESETS,
  ];
  return (
    <>
      <Section title="Preset" hint="Pick a base palette. The custom accent below overlays whatever preset you choose.">
        <div className="grid grid-cols-4 gap-2">
          {allPresets.map((p) => {
            const active = settings.themePreset === p.key;
            return (
              <button
                key={p.key}
                onClick={() => update({ themePreset: p.key })}
                className={[
                  'relative p-3 rounded-xl border text-left transition-all duration-150',
                  active
                    ? 'border-rb-primary/70 shadow-neonSoft bg-rb-surfaceAlt'
                    : 'border-rb-border bg-rb-surface/70 hover:border-rb-primary/40',
                ].join(' ')}
                style={{ backgroundColor: active ? undefined : p.colors.surface }}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className="w-3.5 h-3.5 rounded-full"
                    style={{ backgroundColor: p.swatch, boxShadow: `0 0 8px ${p.swatch}` }}
                  />
                  {active && <HiCheck size={12} className="text-rb-primary" />}
                </div>
                <div className="text-xs font-semibold text-rb-text">{p.label}</div>
                <div className="mt-2 h-1 rounded-full" style={{ backgroundColor: p.colors.primary }} />
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Custom accent" hint="Overrides the preset's primary color. Clear it to use the preset as-is.">
        <div className="flex items-center gap-3">
          <input
            type="color"
            value={settings.customAccent ?? THEME_PRESETS.find((p) => p.key === settings.themePreset)?.colors.primary ?? '#a855f7'}
            onChange={(e) => update({ customAccent: e.target.value })}
            className="w-12 h-12 rounded-lg bg-rb-surfaceAlt border border-rb-border cursor-pointer p-0"
          />
          <div className="flex-1">
            <div className="font-mono text-sm text-rb-text">
              {settings.customAccent ?? 'Using preset color'}
            </div>
            <div className="text-[11px] text-rb-textMuted">
              Affects buttons, highlights, glows, and active states.
            </div>
          </div>
          {settings.customAccent && (
            <button
              onClick={() => update({ customAccent: null })}
              className="px-3 py-2 rounded-lg bg-rb-surfaceAlt hover:bg-rb-danger/20 text-rb-textMuted hover:text-rb-danger transition-colors text-xs"
            >
              Clear
            </button>
          )}
        </div>
      </Section>
    </>
  );
}

function LayoutTab({ settings, update }: { settings: ReturnType<typeof useSettings>[0]; update: ReturnType<typeof useSettings>[1] }) {
  const scales: { key: ScaleMode; label: string; hint: string }[] = [
    { key: 'compact', label: 'Compact', hint: '0.9× — fits more on screen' },
    { key: 'normal',  label: 'Normal',  hint: '1.0× — default' },
    { key: 'large',   label: 'Large',   hint: '1.1× — easier to read' },
  ];
  const ctx: { key: PanelPosition; label: string }[] = [
    { key: 'top-right', label: 'Top-right' },
    { key: 'right',     label: 'Right' },
    { key: 'center',    label: 'Center' },
    { key: 'left',      label: 'Left' },
  ];
  const dispatchPos: { key: DispatchAnchor; label: string }[] = [
    { key: 'left',  label: 'Left side' },
    { key: 'right', label: 'Right side' },
  ];

  return (
    <>
      <Section title="UI scale" hint="Scales the entire interface up or down. Useful for high-DPI monitors or streamers.">
        <div className="grid grid-cols-3 gap-2">
          {scales.map((s) => (
            <Pill
              key={s.key}
              active={settings.scale === s.key}
              onClick={() => update({ scale: s.key })}
            >
              <div className="font-semibold text-sm">{s.label}</div>
              <div className="text-[10px] text-rb-textMuted">{s.hint}</div>
            </Pill>
          ))}
        </div>
      </Section>

      <Section title="Context menu position" hint="Where the manage / setup / order menus anchor on screen.">
        <div className="grid grid-cols-4 gap-2">
          {ctx.map((c) => (
            <Pill
              key={c.key}
              active={settings.contextPosition === c.key}
              onClick={() => update({ contextPosition: c.key })}
            >
              <div className="font-semibold text-sm">{c.label}</div>
            </Pill>
          ))}
        </div>
      </Section>

      <Section title="Order tickets position" hint="Dock to a side, or place the widget anywhere on the screen.">
        <div className="grid grid-cols-3 gap-2">
          <Pill
            active={!settings.dispatchPosition && settings.dispatchAnchor === 'left'}
            onClick={() => update({ dispatchAnchor: 'left', dispatchPosition: null })}
          >
            <div className="font-semibold text-sm">Left side</div>
          </Pill>
          <Pill
            active={!settings.dispatchPosition && settings.dispatchAnchor === 'right'}
            onClick={() => update({ dispatchAnchor: 'right', dispatchPosition: null })}
          >
            <div className="font-semibold text-sm">Right side</div>
          </Pill>
          <Pill
            active={!!settings.dispatchPosition}
            onClick={() => {
              // First-time switch to custom: place it where the user
              // currently has it docked, so the picker starts at a
              // sensible spot rather than 0,0.
              if (settings.dispatchPosition) return;
              update({
                dispatchPosition:
                  settings.dispatchAnchor === 'right'
                    ? { xPct: 78, yPct: 38 }
                    : { xPct: 2,  yPct: 38 },
              });
            }}
          >
            <div className="font-semibold text-sm">Custom</div>
          </Pill>
        </div>

        {settings.dispatchPosition && (
          <DispatchPlacementPad
            value={settings.dispatchPosition}
            onChange={(p) => update({ dispatchPosition: p })}
            onReset={() => update({ dispatchPosition: null })}
          />
        )}
      </Section>

      <Section title="Density">
        <Toggle
          label="Compact rows"
          hint="Tighter padding in menus and the ticket panel."
          value={settings.compactRows}
          onChange={(v) => update({ compactRows: v })}
        />
      </Section>
    </>
  );
}

function BehaviorTab({ settings, update }: { settings: ReturnType<typeof useSettings>[0]; update: ReturnType<typeof useSettings>[1] }) {
  return (
    <>
      <Section title="Search">
        <Toggle
          label="Auto-search on type"
          hint="Just start typing in any menu to instantly filter the visible options."
          value={settings.searchAutofocus}
          onChange={(v) => update({ searchAutofocus: v })}
        />
        <Toggle
          label="Show 1-9 shortcut badges"
          hint="Number keys jump straight to that visible option."
          value={settings.showShortcuts}
          onChange={(v) => update({ showShortcuts: v })}
        />
      </Section>

      <Section title="Order tickets">
        <Toggle
          label="Beep on new order"
          hint="Plays a short Web Audio tone when a customer places an order. Volume follows your OS settings."
          value={settings.dispatchSound}
          onChange={(v) => update({ dispatchSound: v })}
        />
      </Section>

      <Section title="Motion">
        <Toggle
          label="Animations"
          hint="Disable for a static, distraction-free UI."
          value={settings.animations}
          onChange={(v) => update({ animations: v })}
        />
      </Section>
    </>
  );
}

function KeybindsTab({ dispatchCfg }: { dispatchCfg: DispatchConfig }) {
  const binds: { label: string; key: string; hint: string }[] = [
    { label: 'Toggle order tickets',       key: dispatchCfg.toggleKey,    hint: 'Show / hide the kitchen ticket panel.' },
    { label: 'Toggle order tickets (alt)', key: dispatchCfg.altToggleKey, hint: 'Second keybind, same action.' },
    { label: 'Previous ticket',            key: dispatchCfg.prevKey,      hint: 'Cycle backward through tickets.' },
    { label: 'Next ticket',                key: dispatchCfg.nextKey,      hint: 'Cycle forward through tickets.' },
  ];
  return (
    <>
      <Section
        title="Keyboard bindings"
        hint="These defaults come from Config.UI.dispatch. Players can rebind them in FiveM's Settings → Key Bindings → FiveM."
      >
        <div className="space-y-2">
          {binds.map((b) => (
            <div
              key={b.label}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-rb-surfaceAlt border border-rb-border"
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-rb-text">{b.label}</div>
                <div className="text-[11px] text-rb-textMuted">{b.hint}</div>
              </div>
              <kbd className="px-2.5 py-1 rounded-md border border-rb-primary/40 bg-rb-primary/10 text-rb-text text-xs font-bold tracking-widest">
                {b.key}
              </kbd>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Menu shortcuts" hint="These work anywhere a menu is visible.">
        <div className="space-y-1.5">
          <ShortcutRow keys={['↑', '↓']} label="Move selection" />
          <ShortcutRow keys={['1', '…', '9']} label="Jump to the Nth visible option" />
          <ShortcutRow keys={['Enter']} label="Select the highlighted option" />
          <ShortcutRow keys={['Type']} label="Filter options by name (in context menus)" />
          <ShortcutRow keys={['Backspace']} label="Back to previous menu" />
          <ShortcutRow keys={['Esc']} label="Close the menu" />
        </div>
      </Section>
    </>
  );
}

// --------------------------------------------------------------------------
// Reusable bits
// --------------------------------------------------------------------------

// --------------------------------------------------------------------------
// Mini-screen click + drag pad for placing the dispatch widget anywhere on
// the viewport. The pad renders at a fixed aspect ratio so percentages map
// cleanly between the picker and the actual screen. Clicking sets the
// position; click-drag continues updating it as the cursor moves.
// --------------------------------------------------------------------------
function DispatchPlacementPad({
  value, onChange, onReset,
}: {
  value: { xPct: number; yPct: number };
  onChange: (p: { xPct: number; yPct: number }) => void;
  onReset: () => void;
}) {
  // Hold the pad element in state (callback ref) so the drag effect below
  // re-binds whenever the element mounts. A regular useRef wouldn't notify
  // the effect when the ref is populated, which matters for the initial
  // pointer-down handler that runs before the first re-render.
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  // Convert a pointer event's clientX/Y into pad-relative percentages,
  // clamped so a drag past the edge of the pad still produces a valid
  // on-screen position (margin keeps the widget body visible).
  function pctFromEvent(e: { clientX: number; clientY: number }) {
    if (!el) return value;
    const r = el.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(92, ((e.clientX - r.left) / r.width)  * 100));
    const yPct = Math.max(0, Math.min(92, ((e.clientY - r.top)  / r.height) * 100));
    return { xPct, yPct };
  }

  // Pointer handlers — we use the global window for move/up so the cursor
  // can leave the pad without dropping the drag (matches every drag-on-grid
  // UI in modern desktop apps).
  useEffect(() => {
    if (!dragging) return;
    function onMove(e: PointerEvent) { onChange(pctFromEvent(e)); }
    function onUp() { setDragging(false); }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup',   onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup',   onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging, el]);

  return (
    <div className="mt-3 rb-glass-soft rounded-xl p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="text-[11px] text-rb-textMuted">
          Click or drag on the screen below to position the ticket widget.
        </div>
        <button
          onClick={onReset}
          className="text-[11px] font-semibold text-rb-textMuted hover:text-rb-danger transition-colors"
        >
          Use side anchor
        </button>
      </div>

      <div
        ref={setEl}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          setDragging(true);
          onChange(pctFromEvent(e));
        }}
        className="relative w-full select-none rounded-lg overflow-hidden cursor-crosshair"
        style={{
          aspectRatio: '16 / 9',
          backgroundColor: 'rgba(0, 0, 0, 0.4)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        {/* Faint screen-thirds grid so the user has reference points. */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/3 inset-x-0 h-px" style={{ backgroundColor: 'rgba(255,255,255,0.04)' }} />
          <div className="absolute top-2/3 inset-x-0 h-px" style={{ backgroundColor: 'rgba(255,255,255,0.04)' }} />
          <div className="absolute left-1/3 inset-y-0 w-px" style={{ backgroundColor: 'rgba(255,255,255,0.04)' }} />
          <div className="absolute left-2/3 inset-y-0 w-px" style={{ backgroundColor: 'rgba(255,255,255,0.04)' }} />
        </div>

        {/* Widget proxy — small rectangle representing where the ticket
            panel's top-left corner will sit. Width is a rough 16:9-scaled
            approximation of the real widget so the user gets an honest
            preview of how much room it takes up. */}
        <div
          className="absolute rounded-md pointer-events-none transition-none"
          style={{
            left: `${value.xPct}%`,
            top:  `${value.yPct}%`,
            width:  '20%',
            height: '34%',
            backgroundColor: 'rgba(var(--rb-primary-rgb), 0.32)',
            border: '1px solid var(--rb-primary)',
            boxShadow: '0 0 12px -3px rgba(var(--rb-primary-rgb), 0.7)',
          }}
        />
      </div>

      <div className="mt-2 flex items-center justify-between text-[10px] text-rb-textMuted/80 tabular-nums">
        <span>X {value.xPct.toFixed(0)}%</span>
        <span>Y {value.yPct.toFixed(0)}%</span>
      </div>
    </div>
  );
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={[
        'p-3 rounded-xl text-left transition-all duration-150 border',
        active
          ? 'bg-rb-primary/15 border-rb-primary/60 shadow-neonSoft text-rb-text'
          : 'bg-rb-surface/70 border-rb-border text-rb-textMuted hover:text-rb-text hover:border-rb-primary/40',
      ].join(' ')}
    >
      {children}
    </button>
  );
}

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  // The track has the SAME chrome in both states — chrome only differs by
  // background + inset shadow, never by box-model (no toggle-only border).
  // That keeps the thumb's containing box-edge fixed regardless of state, so
  // the thumb sits exactly 4 px from the relevant track edge whether ON or
  // OFF. 20 px thumb + 4 px gutter × 2 + 20 px travel = 48 px track width.
  return (
    <div className="rb-glass-soft rounded-lg px-3 py-2.5 mb-2 flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-rb-text">{label}</div>
        {hint && <div className="text-[11px] text-rb-textMuted leading-snug mt-0.5">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        onClick={() => onChange(!value)}
        className="relative shrink-0 w-12 h-7 rounded-full transition-colors duration-200 cursor-pointer"
        style={{
          background: value ? 'var(--rb-primary)' : 'rgba(255, 255, 255, 0.06)',
          boxShadow: value
            ? '0 0 12px -3px rgba(var(--rb-primary-rgb), 0.6)'
            : 'inset 0 0 0 1px rgba(255, 255, 255, 0.10)',
        }}
      >
        <span
          className="absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform duration-200"
          style={{
            transform: value ? 'translateX(20px)' : 'translateX(0)',
            boxShadow: '0 2px 4px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.6)',
          }}
        />
      </button>
    </div>
  );
}

function ShortcutRow({ keys, label }: { keys: string[]; label: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <div className="text-rb-textMuted">{label}</div>
      <div className="flex items-center gap-1">
        {keys.map((k, i) => (
          <kbd
            key={i}
            className="px-2 py-0.5 rounded-md border border-rb-border bg-rb-surfaceAlt text-rb-text text-[11px] font-bold"
          >
            {k}
          </kbd>
        ))}
      </div>
    </div>
  );
}
