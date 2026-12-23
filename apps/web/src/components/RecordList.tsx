import { Link } from 'react-router';
import type { PersonalRecord } from '@perstiva/core';
import { useData } from '../lib/data';
import { MuscleThumb } from './MuscleMap';
import { RECORD_LABEL, fmtDay, fmtGain, fmtRecord } from '../lib/format';

export function RecordList({
  records,
  showExercise = true,
}: {
  records: PersonalRecord[];
  showExercise?: boolean;
}) {
  const { exerciseById, settings, today } = useData();
  return (
    <ul className="divide-y divide-line">
      {records.map((r) => {
        const e = showExercise ? exerciseById.get(r.exerciseId) : undefined;
        return (
          <li key={r.id}>
            <Link
              to={`/history/${r.workoutId}`}
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-raised sm:px-5"
            >
              {e && <MuscleThumb {...e} size="size-11" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {showExercise ? r.exerciseName : RECORD_LABEL[r.kind]}
                </span>
                <span className="block text-sm text-ink-2">
                  {showExercise && `${RECORD_LABEL[r.kind]} · `}
                  {fmtDay(r.day, today)}
                </span>
              </span>
              <span className="shrink-0 text-right tabular-nums">
                <span className="block font-medium">{fmtRecord(r, settings.unit)}</span>
                <span className="block text-sm text-brass">
                  {fmtGain(r, settings.unit) ?? 'First result'}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
