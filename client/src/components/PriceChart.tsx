import { useId } from "react";

interface PriceChartProps { values: number[]; positive?: boolean; labels?: string[]; }

export default function PriceChart({ values, positive = true, labels = ["1M", "3W", "2W", "Now"] }: PriceChartProps) {
  const gradientId = useId().replace(/:/g, "");
  const width = 700;
  const height = 230;
  const padX = 8;
  const padY = 16;
  const chartValues = values.length > 1 ? values : [values[0] ?? 0, values[0] ?? 0];
  const min = Math.min(...chartValues) - 12;
  const max = Math.max(...chartValues) + 12;
  const points = chartValues.map((value, index) => {
    const x = padX + (index / (chartValues.length - 1)) * (width - padX * 2);
    const y = height - padY - ((value - min) / (max - min)) * (height - padY * 2);
    return `${x},${y}`;
  });
  const line = points.join(" ");
  const area = `${points[0]} ${points[points.length - 1].split(",")[0]},${height} ${points[0].split(",")[0]},${height}`;
  const color = positive ? "#62d8c0" : "#f18c82";
  return (
    <div className="chart-wrap" aria-label="Live market price trend chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Live market trend">
        <defs><linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity=".25" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        <line x1="0" y1="54" x2={width} y2="54" className="chart-grid" /><line x1="0" y1="116" x2={width} y2="116" className="chart-grid" /><line x1="0" y1="178" x2={width} y2="178" className="chart-grid" />
        <polygon points={area} fill={`url(#${gradientId})`} />
        <polyline points={line} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((point, index) => { const [cx, cy] = point.split(","); return index === points.length - 1 ? <circle key={point} cx={cx} cy={cy} r="5" fill={color} stroke="#101b27" strokeWidth="3" /> : null; })}
      </svg>
      <div className="chart-labels">{labels.map((label) => <span key={label}>{label}</span>)}</div>
    </div>
  );
}
