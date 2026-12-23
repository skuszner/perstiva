import { useMemo, useState, type CSSProperties } from 'react';
import { Check, Flame, Minus, Moon } from 'lucide-react';
import {
  ACHIEVEMENTS,
  PROGRESSION,
  TIERS,
  addDays,
  canRest,
  evaluateProgression,
  localDay,
  rankAt,
  weekOf,
  type AchievementGroup,
  type WeekSummary,
} from '@perstiva/core';
import { saveSettings, useData } from '../lib/data';
import { fmtDay, fmtShort, plural } from '../lib/format';
import { AchievementBadge, RARITY_LABEL, RankEmblem, TIER_COLOR } from '../components/Emblems';
import { RankWarning } from '../components/RankDecay';
import { RankProgress } from '../components/RankProgress';
import { XP_LABEL } from '../components/RewardSummary';
import { TargetPicker } from '../components/TargetPicker';
import { Button, Card, PageHeader, Progress, SectionTitle, cx } from '../ui';
import { toastError } from '../ui/toast';

export function Progression() {
  const {
    standing: { level, rank },
    xp,
    today,
  } = useData();
  const [shown, setShown] = useState(12);
  return (
    <>
      <PageHeader title="Progression" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <Card className="rank-tint p-4 sm:p-6" style={{ '--tier': TIER_COLOR[rank.tier] } as CSSProperties}>
            <div className="flex items-center gap-5">
              <RankEmblem rank={rank} className="size-20 sm:size-24" />
              <div className="min-w-0 flex-1">
                <p className="text-2xl font-semibold tracking-tight">{rank.name}</p>
                <RankProgress rank={rank} />
              </div>
            </div>
            <RankWarning className="mt-4" />
            <ol className="mt-5 grid grid-cols-6 gap-1 border-t border-line pt-4">
              {TIERS.map((t, i) => {
                const reached = Math.floor(rank.index / 3) >= i;
                return (
                  <li
                    key={t}
                    className={cx(
                      'flex flex-col items-center gap-1 text-[10.5px] sm:text-xs',
                      reached ? 'text-ink' : 'text-ink-3',
                    )}
                  >
                    <RankEmblem
                      rank={
                        Math.floor(rank.index / 3) === i ? rank : rankAt(PROGRESSION.rank.thresholds[i * 3]!)
                      }
                      className={cx('size-9', !reached && 'opacity-35 grayscale')}
                    />
                    {t}
                  </li>
                );
              })}
            </ol>
            <p className="mt-4 text-sm text-ink-2">
              Miss one week and your rank holds. Miss two in a row and it slips a little each week until
              you’re back. Planned rest weeks are safe, and your level never drops.
            </p>
          </Card>
          <Card className="p-4 sm:p-6">
            <SectionTitle
              action={
                <span className="text-sm text-ink-2 tabular-nums">
                  {level.xp.toLocaleString('en')} XP in total
                </span>
              }
            >
              Level {level.level}
            </SectionTitle>
            <Progress value={level.progress} label={`Progress to level ${level.level + 1}`} />
            <p className="mt-2 text-sm text-ink-2 tabular-nums">
              {level.into} of {level.needed} XP to level {level.level + 1}
            </p>
          </Card>
          <Achievements />
        </div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <Streak />
          <Card className="overflow-hidden">
            <div className="px-4 pt-4 sm:px-5">
              <SectionTitle>XP history</SectionTitle>
            </div>
            {!xp.length ? (
              <p className="px-5 pb-5 text-sm text-ink-2">
                Finish a workout to earn your first XP. One session a day counts, so extra sessions never put
                you ahead.
              </p>
            ) : (
              <>
                <ul className="divide-y divide-line border-t border-line">
                  {xp.slice(0, shown).map((e) => (
                    <li key={e.key} className="flex items-center justify-between gap-4 px-4 py-2.5 sm:px-5">
                      <span className="min-w-0">
                        <span className="block truncate text-[15px]">{e.label}</span>
                        <span className="block text-sm text-ink-2">
                          {XP_LABEL[e.kind]} · {fmtDay(e.day, today)}
                        </span>
                      </span>
                      <span className="font-medium tabular-nums">+{e.amount}</span>
                    </li>
                  ))}
                </ul>
                {xp.length > shown && (
                  <Button
                    variant="ghost"
                    className="w-full rounded-none border-t border-line"
                    onClick={() => setShown(shown + 30)}
                  >
                    Show older
                  </Button>
                )}
              </>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

const WEEK: Record<WeekSummary['status'], { text: string; cls: string }> = {
  met: { text: 'Target met', cls: 'bg-accent text-accent-ink' },
  missed: { text: 'Below target', cls: 'bg-raised text-ink-3' },
  rest: { text: 'Rest week', cls: 'border border-dashed border-ink-3 text-ink-2' },
  open: { text: 'In progress', cls: 'border-2 border-accent text-ink' },
  none: { text: 'No target', cls: 'bg-raised text-ink-3' },
};

function Streak() {
  const {
    db,
    settings,
    standing: { streak },
    today,
  } = useData();
  const thisWeek = weekOf(today);
  const weeks = streak.weeks.slice(-12);
  const toggle = (week: string) =>
    saveSettings(db, settings, {
      restWeeks: settings.restWeeks.includes(week)
        ? settings.restWeeks.filter((w) => w !== week)
        : [...settings.restWeeks, week],
    }).catch(toastError);
  // Last week stays available: illness and travel are often only marked afterwards.
  const restable = [
    { week: thisWeek, label: 'this week' },
    { week: addDays(thisWeek, -7), label: 'last week' },
  ].filter(({ week }) => {
    const s = streak.weeks.find((w) => w.week === week);
    return s && s.target && s.status !== 'met';
  });

  return (
    <Card className="p-4 sm:p-5">
      <SectionTitle>Weekly streak</SectionTitle>
      <div className="mb-4 flex gap-8">
        <div>
          <p className="flex items-center gap-1.5 text-2xl font-semibold">
            <Flame className={cx('size-5', streak.current ? 'text-brass' : 'text-ink-3')} aria-hidden />
            {streak.current}
          </p>
          <p className="text-sm text-ink-2">Current</p>
        </div>
        <div>
          <p className="text-2xl font-semibold">{streak.longest}</p>
          <p className="text-sm text-ink-2">Longest</p>
        </div>
      </div>
      <ol className="mb-5 grid grid-cols-6 gap-1.5 sm:grid-cols-12 lg:grid-cols-6">
        {weeks.map((w) => {
          const s = WEEK[w.status];
          const text = `Week of ${fmtShort(w.week)}: ${plural(w.days, 'day')}${w.target ? ` of ${w.target}` : ''}. ${s.text}`;
          return (
            <li
              key={w.week}
              title={text}
              aria-label={text}
              className={cx('grid h-9 place-items-center rounded-lg text-sm font-medium', s.cls)}
            >
              {w.status === 'met' ? (
                <Check className="size-4" strokeWidth={3} />
              ) : w.status === 'rest' ? (
                <Moon className="size-4" />
              ) : w.status === 'none' && !w.days ? (
                <Minus className="size-4" />
              ) : (
                w.days
              )}
            </li>
          );
        })}
      </ol>
      <p className="mb-2 text-sm font-medium">Fewest training days a week</p>
      <TargetPicker value={streak.thisWeek.target} />
      <p className="mt-2 text-sm text-ink-2">
        {streak.thisWeek.target
          ? 'Reach this many in a Monday to Sunday week and your streak grows. Extra days are fine. Tap your number again to turn it off.'
          : 'Optional. Setting up a repeating cycle on the Routines page picks this for you.'}
      </p>
      {restable.length > 0 && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-sm text-ink-2">
            Deload, holiday or ill? A rest week keeps your streak and rank safe. Up to{' '}
            {PROGRESSION.rest.maxWeeks} in any {PROGRESSION.rest.windowWeeks} weeks.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {restable.map(({ week, label }) => {
              const on = settings.restWeeks.includes(week);
              return (
                <Button
                  key={week}
                  size="sm"
                  disabled={!on && !canRest(settings, week)}
                  aria-pressed={on}
                  onClick={() => toggle(week)}
                >
                  {on ? `Undo rest ${label}` : `Rest ${label}`}
                </Button>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}

const GROUPS: [AchievementGroup, string][] = [
  ['workouts', 'Workouts'],
  ['consistency', 'Consistency'],
  ['strength', 'Strength'],
  ['volume', 'Volume'],
];

function Achievements() {
  const { unlocks, history, settings } = useData();
  const held = new Map(unlocks.map((u) => [u.id, u.at]));
  const metrics = useMemo(
    () => evaluateProgression({ workouts: history, settings, xp: [], unlocks: [] }).metrics,
    [history, settings],
  );
  return (
    <Card className="p-4 sm:p-6">
      <SectionTitle
        action={
          <span className="text-sm text-ink-2">
            {held.size} of {ACHIEVEMENTS.length}
          </span>
        }
      >
        Achievements
      </SectionTitle>
      <div className="space-y-6">
        {GROUPS.map(([g, label]) => (
          <section key={g}>
            <h3 className="mb-3 text-sm text-ink-2">{label}</h3>
            <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {ACHIEVEMENTS.filter((a) => a.group === g).map((a) => {
                const at = held.get(a.id);
                const now = Math.min(a.goal, Math.floor(metrics[a.metric]));
                return (
                  <li key={a.id} className="flex gap-3">
                    <AchievementBadge achievement={a} locked={!at} />
                    <div className="min-w-0 flex-1">
                      <p className={cx('font-medium', !at && 'text-ink-2')}>{a.name}</p>
                      <p className="text-sm text-ink-2">{a.description}</p>
                      {at ? (
                        <p className="mt-0.5 text-sm text-accent-text">
                          Unlocked {fmtDay(localDay(new Date(at)))}
                        </p>
                      ) : (
                        <div className="mt-2 flex items-center gap-2">
                          <Progress value={now / a.goal} label={`${a.name} progress`} className="flex-1" />
                          <span className="text-xs text-ink-3 tabular-nums">
                            {Math.floor((now / a.goal) * 100)}%
                          </span>
                        </div>
                      )}
                      <p className="mt-0.5 text-xs text-ink-3">
                        {RARITY_LABEL[a.rarity]} · {a.xp} XP
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </Card>
  );
}
