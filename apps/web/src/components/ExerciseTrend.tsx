import { useState, type ReactNode } from 'react';
import { E1RM_MAX_REPS, formatWeight, fromKg, type ExercisePoint, type Tracking } from '@perstiva/core';
import { useData } from '../lib/data';
import { fmtShort, plural } from '../lib/format';
import { Segmented } from '../ui';
import { ChartCard } from './ChartCard';

type Metric = 'e1rm' | 'weight' | 'reps' | 'volume';
const NAME: Record<Metric, string> = {
  e1rm: 'Estimated 1RM',
  weight: 'Heaviest set',
  reps: 'Most reps',
  volume: 'Session volume',
};

export function ExerciseTrend({
  exercise,
  points,
  title,
}: {
  exercise: { name: string; tracking: Tracking };
  points: ExercisePoint[];
  title?: ReactNode;
}) {
  const {
    settings: { unit },
  } = useData();
  const options: Metric[] =
    exercise.tracking === 'bodyweight' ? ['reps', 'weight'] : ['e1rm', 'weight', 'volume'];
  const [chosen, setMetric] = useState<Metric>(options[0]!);
  const metric = options.includes(chosen) ? chosen : options[0]!;
  const raw = (p: ExercisePoint) =>
    metric === 'reps'
      ? p.topReps
      : metric === 'weight'
        ? fromKg(p.topWeightKg, unit)
        : metric === 'volume'
          ? fromKg(p.volumeKg, unit)
          : fromKg(p.e1rmKg ?? 0, unit);
  const data = points
    .filter((p) => metric !== 'e1rm' || p.e1rmKg)
    .map((p) => ({
      key: p.workoutId,
      label: fmtShort(p.day),
      value: Math.round(raw(p) * 10) / 10,
      detail: plural(p.sets, 'set'),
    }));
  const format = (n: number) =>
    metric === 'reps' ? plural(n, 'rep') : `${formatWeight(n, 'kg', 1)} ${unit}`;
  return (
    <ChartCard
      kind="line"
      title={typeof title === 'string' ? title : exercise.name}
      data={data}
      format={format}
      name={NAME[metric]}
      minPoints={2}
      note={metric === 'e1rm' ? `Estimated from sets of ${E1RM_MAX_REPS} reps or fewer` : undefined}
      empty={
        metric === 'weight' && exercise.tracking === 'bodyweight'
          ? 'No added weight logged in this period.'
          : 'Two sessions in this period are needed to show a trend.'
      }
      controls={
        <Segmented
          label="Measure"
          value={metric}
          onChange={setMetric}
          options={options.map((value) => ({
            value,
            label: {
              e1rm: '1RM',
              weight: exercise.tracking === 'bodyweight' ? 'Added weight' : 'Weight',
              reps: 'Reps',
              volume: 'Volume',
            }[value],
          }))}
        />
      }
    />
  );
}
