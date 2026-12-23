import type { RankInfo } from '@perstiva/core';
import { Progress } from '../ui';

/** Goes beside a rank emblem, so it always measures the rank and never the level. */
export function RankProgress({ rank }: { rank: RankInfo }) {
  if (!rank.next) return <span className="mt-0.5 block text-sm text-ink-2">The highest rank there is</span>;
  return (
    <span className="block">
      <Progress value={rank.progress} label={`Progress to ${rank.next.name}`} className="my-2" />
      <span className="block text-sm text-ink-2 tabular-nums">
        {(rank.next.at - rank.points).toLocaleString('en')} XP to {rank.next.name}
      </span>
    </span>
  );
}
