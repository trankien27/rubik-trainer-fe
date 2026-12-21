import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';

export interface SolveChartPoint {
  n: number;
  single: number | null;
  ao5: number | null;
}

export function SolveTrendChart({ data }: { data: SolveChartPoint[] }) {
  return (
    <div className="h-44 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis dataKey="n" tick={{ fontSize: 11, fontWeight: 700 }} />
          <YAxis tick={{ fontSize: 11, fontWeight: 700 }} width={36} unit="s" />
          <Tooltip
            contentStyle={{
              border: '2px solid #111827',
              borderRadius: '10px',
              fontWeight: 700,
              fontSize: '12px',
            }}
          />
          <Line
            type="monotone"
            dataKey="single"
            name="Single (s)"
            stroke="#3b82f6"
            strokeWidth={2.5}
            dot={{ r: 3, fill: '#3b82f6', stroke: '#111827', strokeWidth: 1.5 }}
            connectNulls
          />
          <Line
            type="monotone"
            dataKey="ao5"
            name="Ao5 (s)"
            stroke="#ef4444"
            strokeWidth={2.5}
            dot={false}
            connectNulls
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
