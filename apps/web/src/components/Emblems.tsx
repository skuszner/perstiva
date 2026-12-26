import type { CSSProperties, ReactNode } from 'react';
import {
  Award,
  BarChart3,
  CalendarCheck2,
  CalendarHeart,
  CalendarRange,
  Dumbbell,
  Flag,
  Footprints,
  Gauge,
  Layers,
  ListChecks,
  Milestone,
  Mountain,
  Scale,
  TrendingUp,
  Trophy,
  Weight,
  type LucideIcon,
} from 'lucide-react';
import type { Achievement, RankInfo, Rarity, Tier } from '@perstiva/core';
import { cx } from '../ui';

export const TIER_COLOR: Record<Tier, string> = {
  Bronze: '#b57d50',
  Silver: '#93a1a8',
  Gold: '#cfa038',
  Platinum: '#6fb3b0',
  Diamond: '#7ba3e0',
  Master: 'var(--accent)',
};

const HI = 'var(--hi)',
  MID = 'var(--mid)',
  LO = 'var(--lo)',
  DARK = 'var(--dark)';
const times = <T,>(n: number, fn: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => fn(i));
/** A point `r` from the middle of the emblem, `deg` clockwise from the right. */
const at = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(32 + r * Math.cos(a)).toFixed(2)} ${(32 + r * Math.sin(a)).toFixed(2)}`;
};
/** A curve of less than half a turn around the middle. */
const arc = (r: number, from: number, to: number) => `M${at(r, from)}A${r} ${r} 0 0 1 ${at(r, to)}`;
const polygon = (n: number, r: number, turn: number) =>
  times(n, (i) => at(r, turn + (i * 360) / n)).join(' ');
const star = (r: number, tips: number, inner: number) =>
  times(tips * 2, (i) => at(i % 2 ? r * inner : r, (i * 180) / tips - 90)).join(' ');
const around = (n: number, item: ReactNode) =>
  times(n, (i) => (
    <g key={i} transform={`rotate(${(i * 360) / n} 32 32)`}>
      {item}
    </g>
  ));
const disc = (r: number, fill: string) => <circle cx="32" cy="32" r={r} fill={fill} />;
const hub = (
  <>
    {disc(7.5, HI)}
    {disc(3.6, DARK)}
  </>
);

/** Each tier is a different weight plate. */
const PLATES: Record<Tier, ReactNode> = {
  // Plain cast iron.
  Bronze: (
    <>
      {disc(24.5, MID)}
      <circle cx="32" cy="32" r="20.5" fill="none" stroke={LO} strokeWidth="1.6" />
      {disc(16.5, LO)}
      {hub}
    </>
  ),
  // Three grip holes.
  Silver: (
    <>
      {disc(24.5, MID)}
      {around(
        3,
        <path d={arc(17, -122, -58)} fill="none" stroke={DARK} strokeWidth="6.5" strokeLinecap="round" />,
      )}
      {hub}
    </>
  ),
  // Five spokes.
  Gold: (
    <>
      {disc(24.5, MID)}
      {disc(19.5, DARK)}
      {around(5, <path d="M28.4 32L29.6 11.5H34.4L35.6 32Z" fill={MID} />)}
      {disc(11, MID)}
      {hub}
    </>
  ),
  // Notched edge and bolts.
  Platinum: (
    <>
      {disc(24.5, LO)}
      <circle cx="32" cy="32" r="22" fill="none" stroke={MID} strokeWidth="5" strokeDasharray="5.2 1.71" />
      {disc(17.5, MID)}
      {around(6, <circle cx="32" cy="18.7" r="2.5" fill={DARK} />)}
      {hub}
    </>
  ),
  // Cut like a gem.
  Diamond: (
    <>
      {[LO, LO, MID, MID, HI, HI, MID, LO].map((fill, i) => (
        <path key={i} d={`M32 32L${at(25.5, i * 45 - 22.5)}L${at(25.5, i * 45 + 22.5)}Z`} fill={fill} />
      ))}
      <polygon points={polygon(8, 15, 22.5)} fill={MID} />
      {hub}
    </>
  ),
  Master: (
    <>
      <polygon points={star(26, 12, 0.86)} fill={MID} />
      {disc(18.5, DARK)}
      <polygon points={star(15.5, 5, 0.5)} fill={HI} />
    </>
  ),
};

/** Lights up a third at each step from III to I. Master is a single rank, so its ring is whole. */
function StepRing({ tier, step }: { tier: Tier; step: number }) {
  const line = { fill: 'none', stroke: MID, strokeWidth: 3.6 };
  if (tier === 'Master') return <circle cx="32" cy="32" r="29" {...line} />;
  return times(3, (i) => (
    <path
      key={i}
      d={arc(29, i * 120 - 85, i * 120 + 25)}
      {...line}
      strokeLinecap="round"
      opacity={i < step ? 1 : 0.22}
    />
  ));
}

function Emblem({
  tier,
  step,
  label,
  className,
}: {
  tier: Tier;
  /** 1 to 3. Without it, only the plate is drawn. */
  step?: number;
  label?: string;
  className?: string;
}) {
  const c = TIER_COLOR[tier];
  const shades = {
    '--mid': c,
    '--hi': `color-mix(in oklab, ${c}, white 55%)`,
    '--lo': `color-mix(in oklab, ${c}, black 32%)`,
    '--dark': `color-mix(in oklab, ${c}, #0b0e0f 80%)`,
  } as CSSProperties;
  return (
    <svg
      viewBox={step ? '0 0 64 64' : '5 5 54 54'}
      className={className}
      style={shades}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {step && <StepRing tier={tier} step={step} />}
      {PLATES[tier]}
    </svg>
  );
}

export const RankEmblem = ({
  rank,
  className,
}: {
  rank: Pick<RankInfo, 'tier' | 'index' | 'name'>;
  className?: string;
}) => <Emblem tier={rank.tier} step={(rank.index % 3) + 1} label={rank.name} className={className} />;

/** The tier's plate without the ring, for places that show no particular step. */
export const TierEmblem = ({ tier, className }: { tier: Tier; className?: string }) => (
  <Emblem tier={tier} className={className} />
);

const ICONS: Record<string, LucideIcon> = {
  'workouts-1': Flag,
  'workouts-10': Footprints,
  'workouts-50': CalendarRange,
  'workouts-100': Milestone,
  'workouts-500': Mountain,
  'streak-7d': CalendarCheck2,
  'streak-30d': CalendarCheck2,
  'streak-100d': CalendarHeart,
  'streak-26w': CalendarHeart,
  'streak-52w': CalendarHeart,
  'records-1': Trophy,
  'records-25': Trophy,
  'records-100': Award,
  'gain-10': TrendingUp,
  'gain-25': TrendingUp,
  'gain-50': Gauge,
  'volume-10t': Weight,
  'volume-100t': Weight,
  'volume-500t': Scale,
  'volume-1000t': Scale,
  'sets-100': ListChecks,
  'sets-1000': Layers,
  'sets-5000': BarChart3,
};
export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

export function AchievementBadge({
  achievement: a,
  locked,
  className,
}: {
  achievement: Achievement;
  locked?: boolean;
  className?: string;
}): ReactNode {
  const Icon = ICONS[a.id] ?? Dumbbell;
  const special = a.rarity === 'rare' || a.rarity === 'epic' || a.rarity === 'legendary';
  return (
    <span
      aria-hidden
      className={cx(
        'grid size-11 shrink-0 place-items-center rounded-full [&>svg]:size-5',
        locked
          ? 'border border-dashed border-line text-ink-3'
          : special
            ? 'bg-brass-soft text-brass'
            : 'bg-accent-soft text-accent-text',
        className,
      )}
    >
      <Icon />
    </span>
  );
}
