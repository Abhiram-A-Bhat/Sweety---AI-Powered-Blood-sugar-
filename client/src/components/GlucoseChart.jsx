import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SLOTS, formatDate } from '../lib/slots';

const SLOT_COLORS = {
  morning_fasting: '#1F6FB2',
  after_breakfast: '#7D93A3',
  after_lunch: '#C27A12',
  after_dinner: '#7B3F9E',
};

const TOOLTIP = {
  contentStyle: {
    background: 'rgba(255,255,255,0.82)',
    backdropFilter: 'blur(12px)',
    border: '1px solid rgba(255,255,255,0.9)',
    borderRadius: 14,
    boxShadow: '0 12px 28px rgba(15,42,54,0.16)',
    fontSize: 13,
  },
  cursor: { stroke: '#0b7a86', strokeWidth: 1, strokeDasharray: '4 4' },
};

/** Line chart of readings over a month: one line per slot and the daily average. */
export default function GlucoseChart({ series, height = 300 }) {
  const data = series.map((p) => ({ ...p, label: formatDate(p.date, { day: 'numeric', month: 'short' }) }));
  // Y axis from 40 mg/dl in steps of 40, tall enough for the highest value.
  const highest = Math.max(0, ...data.flatMap((p) => [...SLOTS.map((sl) => p[sl.key] ?? 0), p.average ?? 0]));
  const yMax = Math.max(240, Math.ceil(highest / 40) * 40);
  const yTicks = Array.from({ length: (yMax - 40) / 40 + 1 }, (_, i) => 40 + i * 40);
  return (
    <figure className="chart glass" aria-label="Line chart of glucose readings by day">
      <ResponsiveContainer width="100%" height={height}>
        {/* Lines sweep in from the left, one slot after another, like a monitor trace (styles.css). */}
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="rgba(15,42,54,0.09)" vertical={false} />
          {/* Shaded band: 70–180 mg/dl, the common "time in range" window */}
          <ReferenceArea y1={70} y2={180} fill="#178257" fillOpacity={0.08} />
          <XAxis dataKey="label" tick={{ fontSize: 12 }} interval="preserveStartEnd" minTickGap={16} />
          <YAxis
            type="number"
            domain={[40, yMax]}
            ticks={yTicks}
            allowDataOverflow={false}
            tick={{ fontSize: 12 }}
          />
          <Tooltip formatter={(v, name) => [`${v} mg/dl`, name]} {...TOOLTIP} />
          {/* Keep the legend in slot order (Recharts sorts it by name otherwise). */}
          <Legend wrapperStyle={{ fontSize: 13 }} itemSorter={null} />
          {SLOTS.map((slot) => (
            <Line
              key={slot.key}
              type="monotone"
              dataKey={slot.key}
              name={slot.label}
              stroke={SLOT_COLORS[slot.key]}
              strokeWidth={1.25}
              dot={{ r: 2 }}
              activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
          <Line
            type="monotone"
            dataKey="average"
            name="Daily average"
            stroke="#0F2A36"
            strokeWidth={3}
            dot={false}
            activeDot={{ r: 6, strokeWidth: 2, stroke: '#fff' }}
            connectNulls
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
      <figcaption className="muted">Shaded band: 70–180 mg/dl.</figcaption>
    </figure>
  );
}
