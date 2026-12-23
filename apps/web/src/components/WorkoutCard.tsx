import { Link } from 'react-router';
import { formatVolume, musclesWorked, workingSets, workoutVolume, type Workout } from '@perstiva/core';
import { useData } from '../lib/data';
import { fmtDay, fmtDuration, plural } from '../lib/format';
import { WorkedThumb } from './MuscleMap';

export function WorkoutRow({ workout: w, records = 0 }: { workout: Workout; records?: number }) {
  const { settings, today } = useData();
  const volume = workoutVolume(w);
  return (
    <Link
      to={`/history/${w.id}`}
      className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-raised sm:px-5"
    >
      <WorkedThumb worked={musclesWorked([w])} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="truncate font-medium">{w.name}</h3>
          <span className="shrink-0 text-sm text-ink-2">{fmtDay(w.localDate, today)}</span>
        </div>
        <p className="mt-0.5 truncate text-sm text-ink-2">
          {w.exercises.map((e) => e.name).join(', ') || 'No exercises'}
        </p>
        <p className="mt-1.5 flex flex-wrap gap-x-4 text-sm text-ink-2 tabular-nums">
          <span>{fmtDuration(w.durationSec ?? 0)}</span>
          <span>{plural(workingSets(w), 'set')}</span>
          {volume > 0 && (
            <span>
              {formatVolume(volume, settings.unit)} {settings.unit}
            </span>
          )}
          {records > 0 && <span className="font-medium text-brass">{plural(records, 'record')}</span>}
        </p>
      </div>
    </Link>
  );
}
