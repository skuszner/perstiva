import { TrendingDown } from 'lucide-react';
import { weekdayOf } from '@perstiva/core';
import { useData } from '../lib/data';
import { plural } from '../lib/format';

/** Warns while there's still time to act this week. Shows nothing when the rank is safe. */
export function RankWarning({ className = '' }: { className?: string }) {
  const { standing, today } = useData();
  const { rank, streak } = standing;
  if (rank.decay === 'none') return null;
  const { days, target } = streak.thisWeek;
  const needed = target ? target - days : 1;
  const inTime = needed <= 7 - weekdayOf(today);
  const action = !target
    ? 'Train once'
    : days
      ? `Train ${plural(needed, 'more day')}`
      : `Train ${plural(needed, 'day')}`;
  return (
    <p className={`flex gap-2.5 rounded-lg bg-brass-soft px-3 py-2.5 text-sm ${className}`}>
      <TrendingDown className="mt-0.5 size-4 shrink-0 text-brass" aria-hidden />
      <span>
        <span className="font-semibold">
          {rank.decay === 'soon' ? 'Your rank could slip this week.' : 'Your rank is slipping.'}
        </span>{' '}
        {inTime
          ? `${action} by Sunday to ${rank.decay === 'soon' ? 'keep it steady' : 'stop it'}.`
          : 'Each day you train this week makes the drop smaller.'}
      </span>
    </p>
  );
}
