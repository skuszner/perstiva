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
  LO = 'var(--lo)';
const times = <T,>(n: number, fn: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => fn(i));
/** Centres `n` items `gap` apart around the middle of the emblem. */
const spread = (n: number, gap: number, i: number) => 32 + (i - (n - 1) / 2) * gap;
/** A star with `points` tips, or a four-pointed glint. */
const star = (x: number, y: number, r: number, points = 5, inner = 0.45) =>
  times(points * 2, (i) => {
    const a = (i * Math.PI) / points - Math.PI / 2;
    const d = i % 2 ? r * inner : r;
    return `${(x + d * Math.cos(a)).toFixed(2)},${(y + d * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
const bothSides = (half: ReactNode) => (
  <>
    {half}
    <g transform="matrix(-1 0 0 1 64 0)">{half}</g>
  </>
);

/** The fire under the kettlebell, taller at each step. */
const FIRE = [
  'M32 63C14 63 5 53 5 41C5 33 10 30 10 22C16 26 19 31 20 36H44C45 31 48 26 54 22C54 30 59 33 59 41C59 53 50 63 32 63Z',
  'M32 63C12 63 2 52 3 38C4 29 10 25 8 12C15 16 19 21 21 28C23 25 23 21 22 16C27 19 31 23 32 27C33 23 37 19 42 16C41 21 41 25 43 28C45 21 49 16 56 12C54 25 60 29 61 38C62 52 52 63 32 63Z',
  'M32 63C12 63 1 52 2 37C3 27 9 23 6 8C14 12 18 17 20 22C25 18 30 11 30 0C38 6 42 14 44 22C46 17 50 12 58 8C55 23 61 27 62 37C63 52 52 63 32 63Z',
];

/** Each tier is its own object, and `n` (1 to 3) adds to it on the way from III to I. */
const EMBLEMS: Record<Tier, (n: number) => ReactNode> = {
  // Kettlebell in the fire: the flames climb.
  Bronze: (n) => (
    <>
      <path d={FIRE[n - 1]} fill="#d9702f" />
      <path d={FIRE[n - 1]} fill="#f2b257" transform="translate(32 61) scale(.84 .8) translate(-32 -61)" />
      <path d="M22.5 33C17 11 47 11 41.5 33" fill="none" stroke={LO} strokeWidth="5.5" />
      <path
        d="M24.5 23C27 17.5 33 17 36 18.5"
        fill="none"
        stroke={MID}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M32 25.5a17.5 17.5 0 0 1 11.5 30.7Q42 60 38 60H26Q22 60 20.5 56.2A17.5 17.5 0 0 1 32 25.5Z"
        fill={MID}
      />
      <path
        d="M37 26.3a17.5 17.5 0 0 1 6.5 29.9Q42 60 38 60H31C42 53 44 36 37 26.3Z"
        fill={LO}
        opacity=".6"
      />
      <path
        d="M18.5 41C19 35.5 22 32 25.5 30.5"
        fill="none"
        stroke={HI}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <polygon points={star(31, 43.5, 8)} fill={HI} />
    </>
  ),
  // Crossed dumbbells on a shield: a star per step.
  Silver: (n) => (
    <>
      <path d="M32 2L56 9V30C56 46 46 57 32 62C18 57 8 46 8 30V9Z" fill={HI} />
      <path d="M32 5L53 11V30C53 44.5 44 54 32 58.8C20 54 11 44.5 11 30V11Z" fill={LO} />
      <path d="M32 5L53 11V30C53 44.5 44 54 32 58.8Z" fill="black" opacity=".2" />
      {[45, -45].map((a) => (
        <g key={a} transform={`rotate(${a} 32 37)`} stroke="#3c464b" strokeWidth="1.4">
          <rect x="6" y="34.5" width="52" height="5" rx="2.5" fill={HI} />
          {bothSides(
            <>
              <rect x="7.5" y="30" width="5" height="14" rx="1.6" fill={MID} />
              <rect x="12.5" y="26" width="6.5" height="22" rx="2" fill={HI} />
            </>,
          )}
        </g>
      ))}
      {times(n, (i) => (
        <polygon key={i} points={star(spread(n, 11, i), 15.5, 5)} fill={HI} />
      ))}
    </>
  ),
  // Trophy in a sunburst, with a ribbon: a star per step.
  Gold: (n) => (
    <>
      {times(16, (i) => (
        <path
          key={i}
          d="M29.6 32L30.8 1H33.2L34.4 32Z"
          fill={i % 2 ? HI : MID}
          opacity={i % 2 ? 0.75 : 0.45}
          transform={`rotate(${i * 22.5} 32 30) translate(0 ${i % 2 ? 5 : 0})`}
        />
      ))}
      {bothSides(
        <path
          d="M20 17H12C11 27 15 32 23 33"
          fill="none"
          stroke={LO}
          strokeWidth="3.5"
          strokeLinejoin="round"
        />,
      )}
      <path d="M29 40H35L36.5 49H27.5Z" fill={LO} />
      <path d="M17.5 12H46.5V24C46.5 35 40.5 41.5 32 41.5S17.5 35 17.5 24Z" fill={MID} />
      <path d="M38 12H46.5V24C46.5 35 40.5 41.5 32 41.5C37 37 38 30 38 12Z" fill={LO} opacity=".5" />
      <path
        d="M21 16V25C21 28.5 22 31.5 23.5 33.5"
        fill="none"
        stroke={HI}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <rect x="15.5" y="9.5" width="33" height="4.5" rx="2.2" fill={HI} />
      {bothSides(<path d="M14 49L3 51L7 56L4 61L17 59.5Z" fill={LO} />)}
      <path d="M11 47.5Q32 52 53 47.5V57Q32 61.5 11 57Z" fill={MID} />
      <path d="M11 47.5Q32 52 53 47.5V49.3Q32 53.8 11 49.3Z" fill={HI} />
      {times(n, (i) => (
        <polygon
          key={i}
          points={star(spread(n, 9, i), n === 3 && i !== 1 ? 22 : 25.5, n === 1 ? 7.5 : 4.8)}
          fill={HI}
        />
      ))}
    </>
  ),
  // Winged plate: a longer fan of feathers.
  Platinum: (n) => (
    <>
      {bothSides(
        <>
          {times(n + 2, (i) => (
            <path
              key={i}
              d="M29 37C17 37 5 27 1.5 9C10 20 19 25 30 27Z"
              fill={i % 2 ? MID : LO}
              stroke={HI}
              strokeWidth=".9"
              transform={`rotate(${-i * 17} 29 33) translate(${i * 1.7} ${i})  scale(${1 - i * 0.06})`}
            />
          )).reverse()}
          {times(3, (i) => (
            <path
              key={i}
              d="M28 35C21 35 15 30 13 21C18 26 22 28 29 28Z"
              fill={HI}
              stroke={LO}
              strokeWidth=".7"
              transform={`rotate(${-i * 24} 28 33)`}
            />
          )).reverse()}
        </>,
      )}
      <circle cx="32" cy="35" r="14.5" fill={LO} />
      <circle cx="32" cy="35" r="12.7" fill="none" stroke={HI} strokeWidth="1.8" strokeDasharray="2.6 1.39" />
      <circle cx="32" cy="35" r="10" fill={MID} />
      <polygon points={star(32, 35.4, 8)} fill={HI} />
      <polygon points="32,8 36,13.5 32,19 28,13.5" fill={HI} stroke={LO} strokeWidth=".8" />
    </>
  ),
  // Diamond bursting out of crystal: another ring of shards.
  Diamond: (n) => (
    <>
      {times(4 * n, (i) => {
        const long = i % n === 0;
        return (
          <g key={i} transform={`rotate(${45 + (i * 90) / n} 32 32) translate(32 ${long ? 1 : 5})`}>
            <path d="M0 0L-4.2 9L-3 30H0Z" fill={long ? HI : MID} />
            <path d="M0 0L4.2 9L3 30H0Z" fill={long ? MID : LO} />
          </g>
        );
      })}
      <path
        d="M19 17H45L55 28.5L32 55L9 28.5Z"
        fill={MID}
        stroke={LO}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M19 17L9 28.5H22ZM32 17L22 28.5H42Z" fill={HI} />
      <path d="M22 28.5H42L32 55Z" fill={HI} opacity=".75" />
      <path d="M45 17L55 28.5H42ZM42 28.5H55L32 55Z" fill={LO} opacity=".8" />
      <path d="M9 28.5H55" stroke={LO} strokeWidth=".9" />
      <polygon points={star(21, 22.5, 7, 4, 0.25)} fill="white" />
    </>
  ),
  // Crown in a laurel wreath. The top rank is a single one, so it always has all its jewels.
  Master: () => (
    <>
      {bothSides(
        times(6, (i) => {
          return (
            <ellipse
              key={i}
              rx="6"
              ry="2.8"
              fill={i % 2 ? MID : LO}
              transform={`translate(32 32) rotate(${103 + i * 19}) translate(27.5 0) rotate(68)`}
            />
          );
        }),
      )}
      <path d="M18 40L15.5 20L25 28L32 12L39 28L48.5 20L46 40Z" fill={MID} />
      <rect x="18" y="42" width="28" height="5.5" rx="1.5" fill={LO} />
      {[
        [15.5, 19],
        [32, 10],
        [48.5, 19],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="3" fill={HI} />
      ))}
      {times(3, (i) => (
        <polygon key={i} points={star(spread(3, 8.5, i), 34, 4, 4, 0.7)} fill={HI} />
      ))}
    </>
  ),
};

export function RankEmblem({
  rank,
  className,
}: {
  rank: Pick<RankInfo, 'tier' | 'index' | 'name'>;
  className?: string;
}) {
  const c = TIER_COLOR[rank.tier];
  const shades = {
    '--mid': c,
    '--hi': `color-mix(in oklab, ${c}, white 55%)`,
    '--lo': `color-mix(in oklab, ${c}, black 28%)`,
  } as CSSProperties;
  return (
    <svg viewBox="0 0 64 64" className={className} style={shades} role="img" aria-label={rank.name}>
      {EMBLEMS[rank.tier]((rank.index % 3) + 1)}
    </svg>
  );
}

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
