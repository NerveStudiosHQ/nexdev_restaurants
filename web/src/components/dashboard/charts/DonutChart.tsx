// Compact donut chart for category split. Pure SVG, animated arc.

interface Segment {
  label: string;
  value: number;
  color: string;
}

interface Props {
  segments: Segment[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerSub?: string;
}

export default function DonutChart({
  segments,
  size = 130,
  thickness = 16,
  centerLabel,
  centerSub,
}: Props) {
  const r = size / 2 - thickness / 2;
  const c = size / 2;
  const circumference = 2 * Math.PI * r;
  const total = segments.reduce((a, s) => a + s.value, 0);

  let offset = 0;
  const arcs = segments.map((s, i) => {
    const length = total > 0 ? (s.value / total) * circumference : 0;
    const arc = (
      <circle
        key={i}
        cx={c}
        cy={c}
        r={r}
        fill="none"
        stroke={s.color}
        strokeWidth={thickness}
        strokeLinecap="butt"
        strokeDasharray={`${length} ${circumference - length}`}
        strokeDashoffset={-offset}
        transform={`rotate(-90 ${c} ${c})`}
        style={{ transition: 'stroke-dasharray 220ms' }}
      />
    );
    offset += length;
    return arc;
  });

  return (
    <div className="flex items-center gap-3">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size}>
          <circle
            cx={c} cy={c} r={r}
            fill="none"
            stroke="var(--rb-surface-alt)"
            strokeWidth={thickness}
          />
          {arcs}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-xl font-bold text-rb-text tabular-nums leading-none">
              {centerLabel ?? total}
            </div>
            {centerSub && (
              <div className="text-[9px] tracking-wide text-rb-textMuted/80 mt-1">
                {centerSub}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="flex-1 min-w-0 space-y-1">
        {segments.map((s, i) => {
          const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
          return (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: s.color, boxShadow: `0 0 6px ${s.color}` }} />
              <span className="flex-1 min-w-0 truncate text-rb-text">{s.label}</span>
              <span className="text-rb-textMuted tabular-nums">{s.value}</span>
              <span className="text-rb-textMuted/60 tabular-nums w-8 text-right">{pct}%</span>
            </div>
          );
        })}
        {total === 0 && (
          <div className="text-xs text-rb-textMuted">No items yet.</div>
        )}
      </div>
    </div>
  );
}
