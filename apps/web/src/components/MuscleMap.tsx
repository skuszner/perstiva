import { useState } from 'react';
import type { Muscle, MusclesWorked } from '@perstiva/core';
import { cap, plural } from '../lib/format';
import { cx } from '../ui';

type View = 'front' | 'back';
interface Worked {
  muscle: Muscle;
  secondary: readonly Muscle[];
}

/** Right half of the body on a 100 × 216 grid, centred on x = 50. The left half is its mirror image. */
const BODY =
  'M50 3C56 3 59 8 58.5 14C58 19 56 22 55 24L55.5 30C60 33 68 33 73 36C78 40 79 47 79 55C81 62 83 68 84 76C86 84 88.5 92 90 100C93 104 94 110 92 115C90 118 86 116 85.5 111L84 103C79 95 76 87 74.5 79C72.5 73 71 67 70.5 61C70 70 67.5 76 67 84C67 90 70 96 71 104C72 118 70.5 131 68.5 143C68.5 150 70 157 69 166C68 178 65 188 64.5 198C65 203 69 206 69 210C67 213 58 213 56 211C55 206 56 200 55.5 194C54.5 182 52.5 172 53 160C53.5 150 53 136 51 117L50 115Z';

const DELT = 'M69 36.5C75 37 78.5 42 78 50C78 53 77 55 75.5 56C72 53 70.5 46 67.5 40.5Z';
const UPPER_ARM =
  'M71.7 56.5C74 57.5 77 57.5 78.8 58C80.5 64 82 70 81 75C79 77 77 76.5 76 75C73.5 69 72 63 71.7 56.5Z';
const FOREARM = 'M77 79C78.5 77.5 81.5 77 83 78.5C85 86 87.5 93 88.5 100L85.3 101C81 94.5 78.5 87 77 79Z';

const SHAPES: Record<View, Partial<Record<Muscle, string[]>>> = {
  front: {
    chest: ['M51 38.5C56 36.5 62 36.5 66 40C69 45 69.5 50 66 53.5C61 57.5 54 56.5 51 53Z'],
    shoulders: [DELT],
    biceps: [UPPER_ARM],
    forearms: [FOREARM],
    core: [
      'M51 57.5C54 59 57 59 59.5 58.5L60 66.5L51 67.5Z',
      'M51 69.5L60 68.5L60 77.5L51 78.5Z',
      'M51 80.5L60 79.5C60 90 56.5 101 51 109Z',
      'M61.5 58.5C64.5 57.5 67 56 69 54C69.5 64 66.5 73 65.7 83L66 92L61.5 95C62.5 83 62 70 61.5 58.5Z',
    ],
    quadriceps: [
      'M52.5 112C55.5 106 60.5 100 63 98C61.5 112 61 128 60 142C56 138 53.5 126 52.5 112Z',
      'M65 97L68 95.5C70.5 106 70.5 122 68 134C67 141 65 144.5 62 144C63 128 63.5 112 65 97Z',
    ],
    calves: [
      'M65.5 150C68 156 68 166 66.3 175C65.5 181 63.8 187 63 191C61.8 178 62 162 65.5 150Z',
      'M55.5 152C58 160 59 174 58 188C55.5 178 54 164 55.5 152Z',
    ],
  },
  back: {
    back: [
      'M51 26L54 26.5C55 32 62 35 67 37C61 42 55 49 51 61Z',
      'M66 41.5C69 46 70 53 69.5 59C68 68 66 75 65 82C60 82 55 86 51 92L51 65C55 54 60 46 66 41.5Z',
    ],
    shoulders: [DELT],
    triceps: [UPPER_ARM],
    forearms: [FOREARM],
    glutes: ['M51 95C55 88 62 85 66 87C69.5 94 71 102 69.5 109C64 115 55 115 51 111Z'],
    hamstrings: [
      'M52.3 116C55 117.5 58 117.5 60.5 117C61 127 60.5 137 59.5 146C57.5 146.5 56 146 55 145C54 136 53 126 52.3 116Z',
      'M62.5 116.5C65.5 116 68 114.5 70 112.5C70.5 124 69 136 67 145.5C65 147 63.5 147 61.5 146.5C62.5 137 63 127 62.5 116.5Z',
    ],
    calves: [
      'M55 151C57 149.5 59 149 60.5 149L60.5 182C58 182 57 180 56.3 177C54.5 168 54 159 55 151Z',
      'M62.5 149C64.5 149 66.5 149.5 67.8 151C69.5 160 68 171 65.3 180C64.5 182 63.5 182.5 62.5 182.5Z',
    ],
  },
};

function Figure({
  view,
  main,
  secondary,
  strength,
  className,
  viewBox = '4 0 92 216',
}: {
  main: readonly Muscle[];
  secondary: readonly Muscle[];
  strength?: Partial<Record<Muscle, number>>;
  view: View;
  className?: string;
  viewBox?: string;
}) {
  const half = (
    <>
      <path d={BODY} className="fill-raised" />
      {(Object.entries(SHAPES[view]) as [Muscle, string[]][]).map(([m, paths]) => (
        <g
          key={m}
          data-muscle={m}
          fillOpacity={strength && main.includes(m) ? 0.2 + 0.8 * (strength[m] ?? 0) : undefined}
          className={
            main.includes(m) ? 'fill-accent' : secondary.includes(m) ? 'fill-accent/45' : 'fill-ink-3/30'
          }
        >
          {paths.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      ))}
    </>
  );
  return (
    <svg viewBox={viewBox} className={className} aria-hidden>
      {half}
      <g transform="matrix(-1 0 0 1 100 0)">{half}</g>
    </svg>
  );
}

const describe = ({ muscle, secondary }: Worked) =>
  `Mainly works ${muscle}${secondary.length ? `, and also ${secondary.join(', ')}` : ''}`;

/** Front and back views with a legend, so the muscles are always named as well as coloured. */
export function MuscleMap({ muscle, secondary, className }: Worked & { className?: string }) {
  return (
    <figure className={className}>
      <div role="img" aria-label={describe({ muscle, secondary })} className="flex justify-center gap-6">
        {(['front', 'back'] as const).map((view) => (
          <div key={view} className="text-center">
            <Figure view={view} main={[muscle]} secondary={secondary} className="h-52" />
            <span className="text-xs text-ink-3">{cap(view)}</span>
          </div>
        ))}
      </div>
      <figcaption className="mt-4 space-y-1.5 text-sm">
        <Key swatch="bg-accent" label="Main muscle" value={cap(muscle)} />
        {secondary.length > 0 && (
          <Key swatch="bg-accent/45" label="Also works" value={secondary.map(cap).join(', ')} />
        )}
      </figcaption>
    </figure>
  );
}
const Key = ({ swatch, label, value }: { swatch: string; label: string; value: string }) => (
  <p className="flex gap-2.5">
    <span aria-hidden className={cx('mt-1 size-3 shrink-0 rounded-sm', swatch)} />
    <span className="w-24 shrink-0 text-ink-2">{label}</span>
    <span>{value}</span>
  </p>
);

const LOWER: readonly Muscle[] = ['quadriceps', 'hamstrings', 'glutes', 'calves'];

/** The side that shows the main muscle best. Pulling work for the shoulders and forearms reads better from behind. */
function bestView({ muscle, secondary }: Worked): View {
  if (muscle === 'calves' || !SHAPES.front[muscle]) return 'back';
  return SHAPES.back[muscle] && secondary.includes('back') ? 'back' : 'front';
}

/** Small view for lists, cropped to the half of the body being worked. Rows also name the muscle in text. */
export function MuscleThumb({ size = 'size-14', ...worked }: Worked & { size?: string }) {
  return (
    <span aria-hidden className={cx('block shrink-0 overflow-hidden rounded-lg', size)}>
      <Figure
        main={[worked.muscle]}
        secondary={worked.secondary}
        view={bestView(worked)}
        viewBox={LOWER.includes(worked.muscle) ? '0 88 100 100' : '0 18 100 100'}
        className="size-full"
      />
    </span>
  );
}

/** One day's training at a glance: cropped to the half that was trained, or the whole body if both were. */
export function DayFigure({
  worked: { main, secondary },
  className,
}: {
  worked: MusclesWorked;
  className?: string;
}) {
  const muscles = main.map((m) => m.muscle);
  const setsOn = (view: View) => main.reduce((t, m) => t + (SHAPES[view][m.muscle] ? m.sets : 0), 0);
  const lower = muscles.filter((m) => LOWER.includes(m)).length;
  const viewBox = lower === 0 ? '0 18 100 100' : lower === muscles.length ? '0 88 100 100' : undefined;
  return (
    <Figure
      main={muscles}
      secondary={secondary}
      view={setsOn('back') > setsOn('front') ? 'back' : 'front'}
      viewBox={viewBox}
      className={className}
    />
  );
}

/** Front and back of everything trained in a day. Pair it with a written list of the muscles. */
export function DayMap({
  worked: { main, secondary },
  verb = 'Trained',
  size = 'h-34 sm:h-40',
}: {
  worked: MusclesWorked;
  verb?: 'Trained' | 'Trains';
  size?: string;
}) {
  const muscles = main.map((m) => m.muscle);
  if (!muscles.length) return null;
  return (
    <div
      role="img"
      aria-label={`${verb} ${muscles.join(', ')}${secondary.length ? `, with help from ${secondary.join(', ')}` : ''}`}
      className="flex shrink-0 gap-2 sm:gap-3"
    >
      {(['front', 'back'] as const).map((view) => (
        <Figure key={view} view={view} main={muscles} secondary={secondary} className={size} />
      ))}
    </div>
  );
}

/** A whole workout or routine as a small picture for lists. The rows beside it say what it was. */
export const WorkedThumb = ({ worked, size = 'size-14' }: { worked: MusclesWorked; size?: string }) => (
  <span aria-hidden className={cx('block shrink-0 overflow-hidden rounded-lg', size)}>
    <DayFigure worked={worked} className="size-full" />
  </span>
);

/** The written half of a muscle map: sets per muscle, then the ones that only helped. */
export function MuscleList({ worked }: { worked: MusclesWorked }) {
  return (
    <div className="text-sm">
      <ul className="space-y-0.5">
        {worked.main.map((m) => (
          <li key={m.muscle} data-muscle-row className="flex max-w-48 items-center gap-1.5">
            <span aria-hidden className="size-2.5 shrink-0 rounded-sm bg-accent" />
            <span className="min-w-0 flex-1 truncate">{cap(m.muscle)}</span>
            <span className="text-ink-2 tabular-nums">{plural(m.sets, 'set')}</span>
          </li>
        ))}
      </ul>
      {worked.secondary.length > 0 && (
        <p className="mt-1.5 flex gap-2 text-ink-2">
          <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-sm bg-accent/45" />
          <span>
            <span className="sr-only">Also worked: </span>
            {worked.secondary.map(cap).join(', ')}
          </span>
        </p>
      )}
    </div>
  );
}

const VIEWS = ['front', 'back'] as const;

/**
 * Where the work went over a period, to tap on: the stronger the colour, the more of it.
 * Hidden from screen readers and the keyboard, so always put real buttons for the same muscles beside it.
 */
export function BodyMap({
  values,
  selected,
  onSelect,
}: {
  values: { muscle: Muscle; value: number }[];
  selected: Muscle | null;
  onSelect: (m: Muscle | null) => void;
}) {
  const [hovered, setHovered] = useState<Muscle | null>(null);
  const max = Math.max(1, ...values.map((v) => v.value));
  const colour = (m: Muscle) => {
    const value = values.find((v) => v.muscle === m)?.value;
    if (value) return { className: 'fill-accent', fillOpacity: 0.2 + (0.8 * value) / max };
    return { className: 'fill-ink-3/30' };
  };
  const at = (e: { target: EventTarget }) =>
    ((e.target as Element).closest('[data-part]')?.getAttribute('data-part') ?? null) as Muscle | null;
  const named = hovered ?? selected;
  return (
    <div aria-hidden className="select-none">
      <div className="flex justify-center gap-6">
        {VIEWS.map((view) => {
          const parts = Object.entries(SHAPES[view]) as [Muscle, string[]][];
          const half = (
            <>
              <path d={BODY} className="fill-raised" />
              {/* Slim muscles are hard to hit with a thumb, so each one also catches taps just outside it. */}
              {parts.map(([m, paths]) => (
                <g
                  key={m}
                  data-part={m}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={9}
                  pointerEvents="stroke"
                >
                  {paths.map((d) => (
                    <path key={d} d={d} />
                  ))}
                </g>
              ))}
              {parts.map(([m, paths]) => {
                const { className, ...fill } = colour(m);
                return (
                  <g
                    key={m}
                    data-part={m}
                    {...fill}
                    strokeWidth={1.3}
                    strokeLinejoin="round"
                    className={cx(
                      'transition-[fill,fill-opacity,stroke] duration-200',
                      className,
                      selected === m ? 'stroke-ink' : hovered === m ? 'stroke-ink-3' : 'stroke-transparent',
                    )}
                  >
                    {paths.map((d) => (
                      <path key={d} d={d} />
                    ))}
                  </g>
                );
              })}
            </>
          );
          return (
            <div key={view} className="text-center">
              <svg
                viewBox="4 0 92 216"
                className={'h-56 [&_[data-part]]:cursor-pointer'}
                onClick={(e) => {
                  const m = at(e);
                  if (m) onSelect(m === selected ? null : m);
                }}
                onPointerOver={(e) => e.pointerType === 'mouse' && setHovered(at(e))}
                onPointerLeave={() => setHovered(null)}
              >
                {half}
                <g transform="matrix(-1 0 0 1 100 0)">{half}</g>
              </svg>
              <span className="text-xs text-ink-3">{cap(view)}</span>
            </div>
          );
        })}
      </div>
      <p className={cx('mt-1 text-center text-sm', named ? 'font-medium' : 'text-ink-2')}>
        {named ? cap(named) : 'Tap a muscle'}
      </p>
    </div>
  );
}
