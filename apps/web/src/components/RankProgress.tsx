import type { RankInfo } from '@perstiva/core';
import { TIER_COLOR } from './Emblems';
import { Barbell } from './Plates';

/** Goes beside a rank emblem, so it always measures the rank and never the level. */
export function RankProgress({ rank, plates }: { rank: RankInfo; plates?: number }) {
  if (!rank.next) return <span className="mt-0.5 block text-sm text-ink-2">The highest rank there is</span>;
  return (
    <span className="block">
      <Barbell
        value={rank.progress}
        label={`Progress to ${rank.next.name}`}
        plates={plates}
        colour={TIER_COLOR[rank.tier]}
        className="my-1.5"
      />
      <span className="block text-sm text-ink-2 tabular-nums">
        {(rank.next.at - rank.points).toLocaleString('en')} XP to {rank.next.name}
      </span>
    </span>
  );
}
