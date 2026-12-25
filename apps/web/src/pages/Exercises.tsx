import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ChevronLeft, Dumbbell, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { MUSCLES, exerciseHistory, formatVolume, formatWeight, type Muscle } from '@perstiva/core';
import { useData } from '../lib/data';
import { remove, save } from '../lib/db';
import { cap, fmtDay, fmtSet, plural } from '../lib/format';
import { ExerciseMeta, useExerciseSearch } from '../components/ExerciseBrowser';
import { ExerciseForm } from '../components/ExerciseForm';
import { ExerciseTrend } from '../components/ExerciseTrend';
import { MuscleMap, MuscleThumb } from '../components/MuscleMap';
import { RecordList } from '../components/RecordList';
import { Button, Card, Empty, IconButton, Menu, PageHeader, SectionTitle } from '../ui';
import { toast, toastError } from '../ui/toast';
import { NotFound } from './NotFound';

export function Exercises() {
  const { customIds, previous } = useData();
  // Kept in the address, so other pages can link to a muscle and going back returns to it.
  const [params, setParams] = useSearchParams();
  const muscle = MUSCLES.find((m) => m === params.get('muscle')) ?? null;
  const setMuscle = (m: Muscle | null) => setParams(m ? { muscle: m } : {}, { replace: true });
  const { results, controls, reset } = useExerciseSearch([muscle, setMuscle]);
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader title="Exercises">
        <Button variant="primary" onClick={() => setCreating(true)}>
          <Plus className="size-4" />
          New exercise
        </Button>
      </PageHeader>
      <div className="mb-4">{controls}</div>
      <p className="mb-2 text-sm text-ink-2" aria-live="polite">
        {plural(results.length, 'exercise')}
      </p>
      <Card className="overflow-hidden">
        {!results.length ? (
          <Empty
            icon={<Dumbbell />}
            title="Nothing matches"
            action={
              <>
                <Button onClick={reset}>Clear filters</Button>
                <Button variant="primary" onClick={() => setCreating(true)}>
                  Create an exercise
                </Button>
              </>
            }
          >
            Try a different word or fewer filters.
          </Empty>
        ) : (
          <ul className="divide-y divide-line">
            {results.map((e) => {
              const last = previous.get(e.id);
              return (
                <li key={e.id}>
                  <Link
                    to={`/exercises/${e.id}`}
                    className="group flex items-center gap-4 px-4 py-2 transition-colors hover:bg-raised/60 sm:px-5"
                  >
                    <MuscleThumb {...e} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{e.name}</span>
                      <span className="block text-sm text-ink-2">
                        <ExerciseMeta e={e} />
                        {customIds.has(e.id) && ' · Yours'}
                      </span>
                    </span>
                    {last && <span className="shrink-0 text-sm text-ink-2">{fmtDay(last.localDate)}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {creating && <ExerciseForm onClose={() => setCreating(false)} />}
    </>
  );
}

export function ExerciseDetail() {
  const { id = '' } = useParams();
  const { db, exerciseById, customIds, history, records, bests, settings, today, routines } = useData();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const e = exerciseById.get(id);
  if (!e) return <NotFound what="exercise" />;
  const sessions = exerciseHistory(history, id).reverse();
  const own = records.filter((r) => r.exerciseId === id).reverse();
  const best = bests.get(id);
  const bodyweight = e.tracking === 'bodyweight';

  const del = async () => {
    await remove(db, 'exercise', id);
    const used = routines.filter((r) => r.exercises.some((x) => x.exerciseId === id)).length;
    await navigate('/exercises');
    toast(`${e.name} deleted${used ? `. It will be skipped in ${plural(used, 'routine')}` : ''}.`, {
      action: { label: 'Undo', run: () => void save(db, 'exercise', e).catch(toastError) },
    });
  };

  return (
    <>
      <PageHeader
        title={e.name}
        back={
          <Link
            to="/exercises"
            className="mb-1 -ml-1 inline-flex items-center text-sm text-ink-2 hover:text-ink"
          >
            <ChevronLeft className="size-4" />
            Exercises
          </Link>
        }
      >
        {customIds.has(id) && (
          <Menu
            trigger={
              <IconButton label="Exercise options">
                <MoreHorizontal className="size-5" />
              </IconButton>
            }
            items={[
              { label: 'Edit', icon: <Pencil />, onSelect: () => setEditing(true) },
              {
                label: 'Delete',
                icon: <Trash2 />,
                danger: true,
                onSelect: () => void del().catch(toastError),
              },
            ]}
          />
        )}
      </PageHeader>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        {/* On phones the columns interleave: trend, muscles and records, then the long history list. */}
        <div className="min-w-0 grid-cols-[minmax(0,1fr)] gap-4 max-lg:contents lg:grid">
          {sessions.length > 0 && <ExerciseTrend exercise={e} points={[...sessions].reverse()} />}
          <Card className="overflow-hidden max-lg:order-last">
            <div className="px-4 pt-4 sm:px-5">
              <SectionTitle>History</SectionTitle>
            </div>
            {!sessions.length ? (
              <p className="px-4 pb-5 text-sm text-ink-2 sm:px-5">
                Your sets will appear here once you log this exercise.
              </p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {sessions.slice(0, 30).map((s) => {
                  const sets = history
                    .find((w) => w.id === s.workoutId)!
                    .exercises.filter((x) => x.exerciseId === id)
                    .flatMap((x) => x.sets)
                    .filter((x) => x.type !== 'warmup');
                  return (
                    <li key={s.workoutId}>
                      <Link
                        to={`/history/${s.workoutId}`}
                        className="block px-4 py-3 hover:bg-raised sm:px-5"
                      >
                        <span className="flex justify-between gap-3">
                          <span className="font-medium">{fmtDay(s.day, today)}</span>
                          {s.volumeKg > 0 && (
                            <span className="text-sm text-ink-2 tabular-nums">
                              {formatVolume(s.volumeKg, settings.unit)} {settings.unit}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-sm text-ink-2 tabular-nums">
                          {sets.map((x) => fmtSet(x, settings.unit, bodyweight)).join(', ')}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <Card className="p-4 sm:p-5">
            {e.imageUrl && (
              <img
                src={e.imageUrl}
                alt={`${e.name} demonstration`}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="mb-4 max-h-64 w-full rounded-lg object-cover"
              />
            )}
            <MuscleMap {...e} />
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-line pt-4 text-sm">
              <dt className="text-ink-2">Equipment</dt>
              <dd>{cap(e.equipment)}</dd>
              <dt className="text-ink-2">Type</dt>
              <dd>
                {cap(e.category)}
                {bodyweight && ', bodyweight'}
              </dd>
            </dl>
            {e.description && (
              <p className="mt-4 border-t border-line pt-4 whitespace-pre-line text-ink-2">{e.description}</p>
            )}
          </Card>
          {best && (
            <Card className="overflow-hidden">
              <dl className="grid grid-cols-2 gap-4 p-4 sm:p-5">
                {best.weight > 0 && (
                  <div>
                    <dt className="text-sm text-ink-2">Heaviest</dt>
                    <dd className="text-xl font-semibold">
                      {formatWeight(best.weight, settings.unit)} {settings.unit}
                    </dd>
                  </div>
                )}
                {best.e1rm > 0 && !bodyweight && (
                  <div>
                    <dt className="text-sm text-ink-2">Estimated 1RM</dt>
                    <dd className="text-xl font-semibold">
                      {formatWeight(best.e1rm, settings.unit, 1)} {settings.unit}
                    </dd>
                  </div>
                )}
                {bodyweight && (
                  <div>
                    <dt className="text-sm text-ink-2">Most reps</dt>
                    <dd className="text-xl font-semibold">{Math.max(...best.repsAt.values())}</dd>
                  </div>
                )}
              </dl>
              {own.length > 0 && (
                <>
                  <h2 className="px-4 pb-3 font-semibold sm:px-5">Records</h2>
                  <div className="max-h-96 overflow-y-auto border-t border-line">
                    <RecordList records={own} showExercise={false} />
                  </div>
                </>
              )}
            </Card>
          )}
        </div>
      </div>
      {editing && <ExerciseForm exercise={e} onClose={() => setEditing(false)} />}
    </>
  );
}
