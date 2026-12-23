import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

/** Loaded on demand: the charting library is large and most visits don't need it. */
export interface Point {
  key: string;
  label: string;
  value: number;
  detail?: string;
}
interface Props {
  data: Point[];
  format: (n: number) => string;
  name: string;
}

const axis = {
  stroke: 'var(--line)',
  tick: { fill: 'var(--ink-3)', fontSize: 12 },
  tickLine: false,
} as const;
/** Round tick values covering the data. Bars must start at zero; lines may zoom in on the change. */
export function niceTicks(values: number[], fromZero: boolean): number[] {
  const max = Math.max(...values);
  const min = fromZero ? 0 : Math.min(...values);
  const rough = Math.max((max - min) / 4, max / 50, fromZero ? 1 : 0.5);
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10]
    .map((m) => m * mag)
    .find((s) => s >= rough && (!fromZero || max > 50 || Number.isInteger(s)))!;
  const ticks: number[] = [];
  for (let t = Math.floor(min / step) * step; ; t += step) {
    ticks.push(Math.round(t * 100) / 100);
    if (t >= max) return ticks;
  }
}

function Tip({
  active,
  payload,
  format,
  name,
}: {
  active?: boolean;
  payload?: readonly { payload?: Point }[];
  format: (n: number) => string;
  name: string;
}) {
  const p = active ? payload?.[0]?.payload : undefined;
  if (!p) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-pop">
      <div className="font-semibold tabular-nums">{format(p.value)}</div>
      <div className="text-ink-2">{name}</div>
      <div className="text-ink-2">
        {p.label}
        {p.detail && ` · ${p.detail}`}
      </div>
    </div>
  );
}

export default function Chart({ kind, data, format, name }: Props & { kind: 'line' | 'bar' }) {
  const shared = {
    data,
    margin: { top: 12, right: 12, bottom: 0, left: 0 },
    accessibilityLayer: true,
  } as const;
  const ticks = niceTicks(
    data.map((d) => d.value),
    kind === 'bar',
  );
  const compact = ticks.at(-1)! >= 10_000;
  const parts = [
    <CartesianGrid key="g" vertical={false} stroke="var(--line)" />,
    <XAxis key="x" dataKey="label" {...axis} minTickGap={28} interval="preserveStartEnd" />,
    <YAxis
      key="y"
      {...axis}
      axisLine={false}
      width={48}
      ticks={ticks}
      domain={[ticks[0]!, ticks.at(-1)!]}
      interval={0}
      tickFormatter={(n: number) =>
        n.toLocaleString('en', compact ? { notation: 'compact', maximumFractionDigits: 1 } : {})
      }
    />,
  ];
  return (
    <ResponsiveContainer width="100%" height={240}>
      {kind === 'bar' ? (
        <BarChart {...shared}>
          {parts}
          <Tooltip
            cursor={{ fill: 'var(--raised)' }}
            content={(p) => <Tip {...p} format={format} name={name} />}
          />
          <Bar
            dataKey="value"
            fill="var(--chart)"
            maxBarSize={24}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      ) : (
        <LineChart {...shared}>
          {parts}
          <Tooltip
            cursor={{ stroke: 'var(--ink-3)' }}
            content={(p) => <Tip {...p} format={format} name={name} />}
          />
          <Line
            dataKey="value"
            stroke="var(--chart)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            isAnimationActive={false}
            dot={
              data.length <= 30
                ? { r: 4, fill: 'var(--chart)', stroke: 'var(--surface)', strokeWidth: 2 }
                : false
            }
            activeDot={{ r: 5, fill: 'var(--chart)', stroke: 'var(--surface)', strokeWidth: 2 }}
          />
        </LineChart>
      )}
    </ResponsiveContainer>
  );
}
