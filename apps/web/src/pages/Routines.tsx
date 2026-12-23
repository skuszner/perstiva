import { useNavigate } from 'react-router';
import { ClipboardList, Copy, MoreHorizontal, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { ROUTINE_TEMPLATES, duplicateRoutine, musclesPlanned, type Routine } from '@perstiva/core';
import { routineFromTemplate, useStartWorkout } from '../lib/actions';
import { useData } from '../lib/data';
import { remove, save } from '../lib/db';
import { plural } from '../lib/format';
import { Button, ButtonLink, Card, Empty, IconButton, Menu, PageHeader } from '../ui';
import { toast, toastError } from '../ui/toast';
import { DayMap } from '../components/MuscleMap';
import { PlanCard } from '../components/PlanCard';

export function Routines() {
  const { db, routines, exerciseById } = useData();
  const navigate = useNavigate();
  const start = useStartWorkout();

  const del = async (r: Routine) => {
    await remove(db, 'routine', r.id);
    toast(`${r.name} deleted. Past workouts are unaffected.`, {
      action: { label: 'Undo', run: () => void save(db, 'routine', r).catch(toastError) },
    });
  };

  return (
    <>
      <PageHeader title="Routines">
        <ButtonLink to="/routines/new" variant="primary">
          <Plus className="size-4" />
          New routine
        </ButtonLink>
      </PageHeader>
      {!routines.length ? (
        <Card>
          <Empty
            icon={<ClipboardList />}
            title="No routines yet"
            action={ROUTINE_TEMPLATES.map((t) => (
              <Button
                key={t.name}
                size="sm"
                onClick={() => save(db, 'routine', routineFromTemplate(t)).catch(toastError)}
              >
                {t.name}
              </Button>
            ))}
          >
            Save the sessions you repeat, then start one with a tap. Try one of these to begin with.
          </Empty>
        </Card>
      ) : (
        <>
          <PlanCard />
          <ul className="grid gap-4 sm:grid-cols-2">
            {routines.map((r) => (
              <li key={r.id}>
                <Card className="flex h-full flex-col p-4 sm:p-5">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold break-words">{r.name}</h2>
                      <p className="text-sm text-ink-2">
                        {plural(r.exercises.length, 'exercise')} ·{' '}
                        {plural(
                          r.exercises.reduce((t, e) => t + e.targetSets, 0),
                          'set',
                        )}
                      </p>
                    </div>
                    <Menu
                      trigger={
                        <IconButton label={`Options for ${r.name}`} className="-mt-2 -mr-2">
                          <MoreHorizontal className="size-5" />
                        </IconButton>
                      }
                      items={[
                        { label: 'Edit', icon: <Pencil />, onSelect: () => navigate(`/routines/${r.id}`) },
                        {
                          label: 'Duplicate',
                          icon: <Copy />,
                          onSelect: () =>
                            void save(db, 'routine', duplicateRoutine(r)).then(
                              () => toast('Routine duplicated'),
                              toastError,
                            ),
                        },
                        {
                          label: 'Delete',
                          icon: <Trash2 />,
                          danger: true,
                          onSelect: () => void del(r).catch(toastError),
                        },
                      ]}
                    />
                  </div>
                  <div className="mt-3 mb-4 flex flex-1 items-center gap-4">
                    <DayMap worked={musclesPlanned(r.exercises, exerciseById)} verb="Trains" size="h-28" />
                    <p className="line-clamp-5 min-w-0 flex-1 text-sm text-ink-2">
                      {r.exercises
                        .map((e) => exerciseById.get(e.exerciseId)?.name)
                        .filter(Boolean)
                        .join(', ') || 'No exercises yet'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button className="flex-1" onClick={() => start(r).catch(toastError)}>
                      <Play className="size-4" />
                      Start
                    </Button>
                    <ButtonLink to={`/routines/${r.id}`} variant="ghost">
                      Edit
                    </ButtonLink>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
