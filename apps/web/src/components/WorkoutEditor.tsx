import { useMemo, useState } from 'react';
import { Dumbbell, Plus, Trash2 } from 'lucide-react';
import { exerciseLike, latestPerformances, mapExercise, type Workout } from '@perstiva/core';
import { useData } from '../lib/data';
import { Button, Card, Empty } from '../ui';
import { ExercisePicker } from './ExerciseBrowser';
import { ExerciseCard } from './ExerciseCard';

/** The exercises and sets of a workout that's already over. Shows what came before it, not since. */
export function WorkoutEditor({
  workout: w,
  startedAt,
  onChange,
}: {
  workout: Workout;
  /** In milliseconds. */
  startedAt: number;
  onChange: (fn: (w: Workout) => Workout) => void;
}) {
  const { history, settings } = useData();
  const [picking, setPicking] = useState(false);
  const previous = useMemo(
    () => latestPerformances(history.filter((x) => x.id !== w.id && Date.parse(x.completedAt!) <= startedAt)),
    [history, w.id, startedAt],
  );
  const add = (
    <Button className="w-full" onClick={() => setPicking(true)}>
      <Plus className="size-4" />
      Add exercises
    </Button>
  );
  return (
    <>
      <div className="space-y-3">
        {w.exercises.map((e) => (
          <ExerciseCard
            key={e.id}
            exercise={e}
            unit={settings.unit}
            previous={previous.get(e.exerciseId)}
            title={e.name}
            onChange={(fn) => onChange((x) => mapExercise(x, e.id, fn))}
            menu={[
              {
                label: 'Remove exercise',
                icon: <Trash2 />,
                danger: true,
                onSelect: () =>
                  onChange((x) => ({ ...x, exercises: x.exercises.filter((y) => y.id !== e.id) })),
              },
            ]}
          />
        ))}
        {w.exercises.length ? (
          add
        ) : (
          <Card>
            <Empty icon={<Dumbbell />} title="What did you train?" action={add}>
              Pick as many as you like, or choose a routine above.
            </Empty>
          </Card>
        )}
      </div>
      {picking && (
        <ExercisePicker
          onClose={() => setPicking(false)}
          onPick={(list) =>
            onChange((x) => ({
              ...x,
              exercises: [...x.exercises, ...list.map((e) => exerciseLike(e, previous.get(e.id)))],
            }))
          }
        />
      )}
    </>
  );
}
