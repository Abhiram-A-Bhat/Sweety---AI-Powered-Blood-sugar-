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
  morning_fasting: '#2E4BC6',
  after_breakfast: '#7A8CA3',
  after_lunch: '#B97A1E',
  after_dinner: '#7C3A8E',
};

/** Line chart of readings over a month: one line per slot and the daily average. */
export default function GlucoseChart({ series, height = 300 }) {
  const data = series.map((p) => ({ ...p, label: formatDate(p.date, { day: 'numeric', month: 'short' }) }));
  return (
    <figure className="chart" aria-label="Line chart of glucose readings by day">
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="#D9E0E8" vertical={false} />
          {/* Shaded band: 70–180 mg/dl, the common "time in range" window */}
          <ReferenceArea y1={70} y2={180} fill="#2F7D5B" fillOpacity={0.07} ifOverflow="extendDomain" />
          <XAxis dataKey="label" tick={{ fontSize: 12 }} interval="preserveStartEnd" minTickGap={16} />
          <YAxis domain={[40, 'auto']} tick={{ fontSize: 12 }} />
          <Tooltip formatter={(v, name) => [`${v} mg/dl`, name]} />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          {SLOTS.map((slot) => (
            <Line
              key={slot.key}
              type="monotone"
              dataKey={slot.key}
              name={slot.label}
              stroke={SLOT_COLORS[slot.key]}
              strokeWidth={1.25}
              dot={{ r: 2 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
          <Line
            type="monotone"
            dataKey="average"
            name="Daily average"
            stroke="#1D2B36"
            strokeWidth={3}
            dot={false}
            connectNulls
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
      <figcaption className="muted">Shaded band: 70–180 mg/dl.</figcaption>
    </figure>
  );
}
