import { Suspense, lazy, useState, type ReactNode } from 'react';
import { Card, cx } from '../ui';
import type { Point } from './charts';

const Chart = lazy(() => import('./charts'));

interface Props {
  title: string;
  note?: ReactNode;
  kind: 'line' | 'bar';
  data: Point[];
  format: (n: number) => string;
  name: string;
  controls?: ReactNode;
  empty: string;
  minPoints?: number;
}

/** A chart with its title, controls and an equivalent table for anyone who'd rather read numbers. */
export function ChartCard({ title, note, kind, data, format, name, controls, empty, minPoints = 1 }: Props) {
  const [table, setTable] = useState(false);
  const usable = data.filter((d) => d.value > 0).length >= minPoints;
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {note && <p className="text-sm text-ink-2">{note}</p>}
        </div>
        <div className="flex max-w-full items-center gap-2">
          {controls}
          {usable && (
            <button
              type="button"
              aria-pressed={table}
              onClick={() => setTable(!table)}
              className="h-9 px-1 text-sm font-medium text-accent-text underline-offset-4 hover:underline"
            >
              {table ? 'Chart' : 'Table'}
            </button>
          )}
        </div>
      </div>
      {!usable ? (
        <p className="grid h-40 place-items-center px-6 text-center text-sm text-ink-2">{empty}</p>
      ) : table ? (
        <DataTable data={data} format={format} name={name} />
      ) : (
        <Suspense fallback={<div className="h-60 animate-pulse rounded-lg bg-raised" />}>
          <Chart kind={kind} data={data} format={format} name={name} />
        </Suspense>
      )}
    </Card>
  );
}
function DataTable({ data, format, name }: Pick<Props, 'data' | 'format' | 'name'>) {
  return (
    <div className="max-h-60 overflow-y-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-surface text-left text-ink-2">
          <tr>
            <th className="py-1.5 font-medium">Date</th>
            <th className="py-1.5 text-right font-medium">{name}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {[...data].reverse().map((d) => (
            <tr key={d.key}>
              <td className="py-1.5">
                {d.label}
                {d.detail && <span className="text-ink-2"> · {d.detail}</span>}
              </td>
              <td className={cx('py-1.5 text-right tabular-nums', !d.value && 'text-ink-3')}>
                {format(d.value)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
