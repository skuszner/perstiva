import type { CSSProperties } from 'react';
import { ArrowRight } from 'lucide-react';
import { PROGRESSION, achievementById, rankAt, type Unlock, type XpEvent } from '@perstiva/core';
import type { Rewards } from '../lib/progression';
import { Card, cx } from '../ui';
import { RankProgress } from './RankProgress';
import { AchievementBadge, RankEmblem, TIER_COLOR } from './Emblems';

export interface RewardSummaryData {
  xp: XpEvent[];
  unlocks: Unlock[];
  level: { before: number; after: number };
  rank: { before: number } & Rewards['after']['rank'];
}
export const summariseRewards = (r: Rewards): RewardSummaryData => ({
  xp: r.xp,
  unlocks: r.unlocks,
  level: { before: r.before.level.level, after: r.after.level.level },
  rank: { before: r.before.rank.index, ...r.after.rank },
});

export const XP_LABEL: Record<XpEvent['kind'], string> = {
  workout: 'Workout',
  record: 'Record',
  week: 'Weekly target',
  achievement: 'Achievement',
};

const PlateRings = () => (
  <span
    aria-hidden
    className="absolute top-1/2 left-1/2 -z-10 size-64 -translate-1/2 animate-pop plate-rings [--at:center]"
  />
);

/** The old rank steps aside, then the new one lands beside it. */
function RankUp({ rank }: { rank: RewardSummaryData['rank'] }) {
  const old = rankAt(PROGRESSION.rank.thresholds[rank.before]!);
  return (
    <div className="mb-4 text-center">
      <h2 className="text-sm font-medium text-ink-2">Rank up</h2>
      <p className="sr-only">
        You went from {old.name} to {rank.name}
      </p>
      {/* Equal columns keep each name centred under its emblem, and the arrow in the middle of the card. */}
      <div aria-hidden className="mt-2 grid grid-cols-[7.5rem_auto_7.5rem] justify-center gap-x-1 sm:gap-x-4">
        <span className="row-span-2 grid animate-rise grid-rows-subgrid justify-items-center gap-y-2">
          <RankEmblem rank={old} className="size-14 self-center opacity-60 sm:size-16" />
          <span className="self-center text-sm text-ink-2">{old.name}</span>
        </span>
        <ArrowRight
          className="size-6 animate-rise self-center text-ink-3"
          style={{ animationDelay: '250ms' }}
        />
        <span className="col-start-3 row-span-2 row-start-1 grid grid-rows-subgrid justify-items-center gap-y-2">
          <span className="relative">
            <PlateRings />
            <span className="block animate-pop" style={{ animationDelay: '500ms' }}>
              <RankEmblem rank={rank} className="size-24 sm:size-28" />
            </span>
          </span>
          <span
            className="animate-rise self-center text-lg font-semibold whitespace-nowrap"
            style={{ animationDelay: '600ms' }}
          >
            {rank.name}
          </span>
        </span>
      </div>
    </div>
  );
}

export function RewardSummary({ data: { xp, unlocks, level, rank } }: { data: RewardSummaryData }) {
  if (!xp.length) return null;
  const rankedUp = rank.index > rank.before;
  const levelledUp = level.after > level.before;
  const total = xp.reduce((t, e) => t + e.amount, 0);
  const lines = (['workout', 'record', 'week', 'achievement'] as const)
    .map((kind) => ({ kind, amount: xp.filter((e) => e.kind === kind).reduce((t, e) => t + e.amount, 0) }))
    .filter((l) => l.amount);
  return (
    <Card
      className={cx('relative isolate mb-4 animate-rise overflow-hidden p-4 sm:p-5', rankedUp && 'rank-tint')}
      style={{ '--tier': TIER_COLOR[rank.tier] } as CSSProperties}
    >
      {rankedUp && <RankUp rank={rank} />}
      <div className="flex items-center gap-4">
        {!rankedUp && (
          <span className="relative shrink-0">
            <PlateRings />
            <RankEmblem rank={rank} className="size-16" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{levelledUp ? `You reached level ${level.after}` : `+${total} XP`}</p>
          <RankProgress rank={rank} />
          <p className="mt-1 text-sm text-ink-2">
            {lines.map((l) => `${XP_LABEL[l.kind]} +${l.amount}`).join(' · ')}
          </p>
        </div>
      </div>
      {unlocks.length > 0 && (
        <ul className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
          {unlocks
            .flatMap((u) => achievementById.get(u.id) ?? [])
            .map((a, i) => (
              <li
                key={a.id}
                className="flex animate-rise items-center gap-3"
                style={{ animationDelay: `${150 + i * 80}ms` }}
              >
                <AchievementBadge achievement={a} />
                <span>
                  <span className="block font-medium">{a.name}</span>
                  <span className="block text-sm text-ink-2">{a.description}</span>
                </span>
              </li>
            ))}
        </ul>
      )}
    </Card>
  );
}
