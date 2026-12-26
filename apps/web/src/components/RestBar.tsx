import { useEffect, useState } from 'react';
import { adjustRest, finishRest, rest, stopRest, type Rest } from '../lib/restTimer';
import { fmtClock } from '../lib/format';
import { Button, cx } from '../ui';
import { useNow } from './ElapsedTime';

/** Mounted once for the whole app, so the timer still ends if you've wandered off to another page. */
export function RestWatcher() {
  const r = rest.use();
  useEffect(() => {
    if (!r) return;
    // Checks the clock rather than scheduling the end: phones pause timers while asleep, so one set
    // for the end would go off late and leave the bar at 0:00.
    const t = setInterval(() => {
      if (Date.now() >= r.endsAt) finishRest();
    }, 200);
    return () => clearInterval(t);
  }, [r]);
  return null;
}
export function RestCountdown() {
  const r = rest.use();
  const now = useNow(250, !!r);
  return r ? <span className="tabular-nums">{fmtClock(Math.max(0, r.endsAt - now) + 999)}</span> : null;
}

export function RestBar() {
  const r = rest.use();
  return r && <Bar rest={r} />;
}
function Bar({ rest: r }: { rest: Rest }) {
  const now = useNow(250);
  // Slides in when a rest starts, but not each time you come back to the page.
  const [starting] = useState(() => Date.now() - (r.startedAt ?? 0) < 500);
  const left = Math.max(0, r.endsAt - now) / (r.totalSec * 1000);
  return (
    <div
      role="timer"
      aria-label="Rest timer"
      className={cx(
        'overflow-hidden rounded-xl border border-line bg-surface shadow-pop',
        starting && 'animate-rise',
      )}
    >
      <div className="h-1 bg-accent-soft">
        <div
          className="h-full bg-accent transition-[width] duration-300 ease-linear"
          style={{ width: `${Math.min(1, left) * 100}%` }}
        />
      </div>
      <div className="flex items-center gap-1 p-2 pl-4">
        <div className="min-w-0 flex-1">
          <div className="cast text-2xl">
            <RestCountdown />
          </div>
          <div className="truncate text-xs text-ink-2">Rest after {r.label}</div>
        </div>
        <Button variant="ghost" className="px-3" aria-label="15 seconds less" onClick={() => adjustRest(-15)}>
          −15
        </Button>
        <Button variant="ghost" className="px-3" aria-label="15 seconds more" onClick={() => adjustRest(15)}>
          +15
        </Button>
        <Button onClick={stopRest}>Skip</Button>
      </div>
    </div>
  );
}
