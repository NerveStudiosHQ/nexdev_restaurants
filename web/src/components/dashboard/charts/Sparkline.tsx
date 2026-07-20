// Inline mini area-chart for KPI cards. Pure SVG, no chart library.
//
// Width / height stretch to the parent's box via 100% sizing and a viewBox.
// A gradient fill under the line gives the trademark "stocks app" look.

interface Props {
  values: number[];
  height?: number;
  stroke?: string;       // override accent
  highlightLast?: boolean;
}

export default function Sparkline({ values, height = 40, stroke, highlightLast = true }: Props) {
  const w = 200;
  const h = height;
  const pad = 2;

  if (values.length < 2) {
    return (
      <div
        className="flex items-center justify-center text-[10px] text-rb-textMuted/60"
        style={{ height: h }}
      >
        not enough data yet
      </div>
    );
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(1, max - min);

  const points = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / range) * (h - pad * 2);
    return [x, y] as const;
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${points[points.length-1][0].toFixed(1)},${h} L${points[0][0].toFixed(1)},${h} Z`;
  const lastPoint = points[points.length - 1];
  const accent = stroke || 'var(--rb-primary)';
  const gradId = `rb-spark-${Math.random().toString(36).slice(2, 7)}`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="block w-full"
      style={{ height: h, overflow: 'visible' }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0.4" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} className="animate-rb-fade" style={{ animationDuration: '500ms' }} />
      <path
        d={linePath}
        stroke={accent}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        pathLength={1}
        className="animate-rb-draw"
        style={{ strokeDasharray: 1 }}
      />
      {highlightLast && (
        <g className="animate-rb-fade" style={{ animationDuration: '600ms', animationDelay: '300ms' }}>
          <circle cx={lastPoint[0]} cy={lastPoint[1]} r="6" fill={accent} fillOpacity="0.18">
            <animate attributeName="r" values="3;7;5" dur="2.4s" repeatCount="indefinite" />
            <animate attributeName="fill-opacity" values="0.3;0;0.3" dur="2.4s" repeatCount="indefinite" />
          </circle>
          <circle cx={lastPoint[0]} cy={lastPoint[1]} r="2.4" fill={accent} />
        </g>
      )}
    </svg>
  );
}
