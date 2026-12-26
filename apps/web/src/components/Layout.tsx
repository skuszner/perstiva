import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import {
  ChartColumn,
  ClipboardList,
  CloudOff,
  Download,
  Dumbbell,
  History,
  House,
  Menu as MenuIcon,
  Milestone,
  Play,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { useActiveWorkout, useData } from '../lib/data';
import { useWorkoutDue } from '../lib/plan';
import { rest } from '../lib/restTimer';
import { session } from '../lib/session';
import { syncStatus } from '../lib/sync';
import { Button, ButtonLink, Dialog, cx } from '../ui';
import { Wordmark } from './Brand';
import { ElapsedTime } from './ElapsedTime';
import { useInstall } from './Install';
import { RestCountdown } from './RestBar';
import { StartDisc } from './StartDisc';
import { useStartMenu } from './StartMenu';

const NAV: { to: string; label: string; icon: ReactNode }[] = [
  { to: '/', label: 'Home', icon: <House /> },
  { to: '/routines', label: 'Routines', icon: <ClipboardList /> },
  { to: '/exercises', label: 'Exercises', icon: <Dumbbell /> },
  { to: '/history', label: 'History', icon: <History /> },
  { to: '/analytics', label: 'Analytics', icon: <ChartColumn /> },
  { to: '/progression', label: 'Progression', icon: <Milestone /> },
];
const SETTINGS = { to: '/settings', label: 'Settings', icon: <Settings /> };

export function Layout() {
  const { pathname } = useLocation();
  const logging = pathname === '/workout';
  return (
    <div className="pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] wide:pl-60">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-60 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-bg"
      >
        Skip to content
      </a>
      {/* Before the page, so a page that keeps its own place gets the last word. */}
      <ScrollRestoration />
      <Sidebar />
      <main
        id="main"
        className={cx(
          'mx-auto max-w-6xl px-4 sm:px-6',
          logging
            ? 'min-h-dvh pb-24 wide:pb-0'
            : 'pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-40 wide:py-8',
        )}
      >
        <Outlet />
      </main>
      <MobileBar />
    </div>
  );
}

const itemClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'flex h-10 items-center gap-3 rounded-lg px-3 text-[15px] transition-colors [&>svg]:size-[18px]',
    isActive ? 'bg-accent-soft font-medium text-accent-text' : 'text-ink-2 hover:bg-raised hover:text-ink',
  );

function Sidebar() {
  const active = useActiveWorkout();
  const { open, menu } = useStartMenu();
  const { install, steps } = useInstall();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface p-4 wide:flex">
      <Link to="/" className="mb-6 self-start rounded px-2 pt-1">
        <Wordmark />
      </Link>
      {active ? (
        <ButtonLink to="/workout" variant="primary" className="mb-4">
          {active.pausedAt ? 'Paused' : 'Continue'} · <ElapsedTime workout={active} />
        </ButtonLink>
      ) : (
        <Button variant="primary" className="mb-4" aria-haspopup={menu ? 'dialog' : undefined} onClick={open}>
          <Play className="size-4" />
          Start workout
        </Button>
      )}
      <nav aria-label="Main" className="space-y-0.5">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={itemClass}>
            {n.icon}
            {n.label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto space-y-0.5">
        {install && (
          <button type="button" className={cx(itemClass({ isActive: false }), 'w-full')} onClick={install}>
            <Download />
            Install app
          </button>
        )}
        <NavLink to="/settings" className={itemClass}>
          {SETTINGS.icon}Settings
        </NavLink>
        <StatusLine />
      </div>
      {menu}
      {steps}
    </aside>
  );
}

function StatusLine() {
  const s = session.use();
  const { state } = syncStatus.use();
  const trouble = !!s && (s.expired || state === 'offline' || state === 'error');
  const text = !s
    ? 'Guest. Saved on this device only'
    : s.expired
      ? 'Signed out. Sign in to sync'
      : state === 'offline'
        ? 'Offline. Saved on this device'
        : state === 'error'
          ? 'Sync problem. Will retry'
          : state === 'syncing'
            ? 'Syncing…'
            : s.user.email;
  return (
    <p className="flex items-center gap-2 px-3 pt-2 text-xs text-ink-3" title={text}>
      {trouble && <CloudOff className="size-3.5 shrink-0" aria-hidden />}
      {state === 'syncing' && !s?.expired && (
        <RefreshCw className="size-3.5 shrink-0 animate-spin" aria-hidden />
      )}
      <span className="truncate">{text}</span>
    </p>
  );
}

function MobileBar() {
  const active = useActiveWorkout();
  const resting = rest.use();
  const { open, menu } = useStartMenu();
  const { install, steps } = useInstall();
  const [more, setMore] = useState(false);
  const { pathname } = useLocation();
  const { standing } = useData();
  const due = useWorkoutDue();
  const tab = (on: boolean) =>
    cx(
      'flex flex-1 flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium [&>svg]:box-content [&>svg]:size-5 [&>svg]:rounded-full [&>svg]:px-3.5 [&>svg]:py-0.5 [&>svg]:transition-colors',
      on ? 'text-accent-text [&>svg]:bg-accent-soft' : 'text-ink-3',
    );
  // The main action sits in the middle and stands above the bar, whether that's starting or getting back.
  const middle =
    'group flex flex-1 flex-col items-center gap-1 pb-2 text-[11px] font-semibold text-ink outline-offset-0';
  const extra = [NAV[2]!, NAV[4]!, NAV[5]!, SETTINGS];
  const link = (n: (typeof NAV)[number]) => (
    <NavLink to={n.to} end={n.to === '/'} className={({ isActive }) => tab(isActive)}>
      {n.icon}
      {n.label}
    </NavLink>
  );
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] wide:hidden">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-2xl pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]"
      >
        {link(NAV[0]!)}
        {link(NAV[1]!)}
        {active ? (
          <NavLink to="/workout" className={cx(middle, 'text-accent-text')}>
            <StartDisc active={active} />
            {/* The workout page shows its own clocks. */}
            {pathname !== '/workout' && <span className="sr-only">Current workout,</span>}
            {pathname === '/workout' ? (
              'Workout'
            ) : resting ? (
              <span>
                Rest <RestCountdown />
              </span>
            ) : active.pausedAt ? (
              'Paused'
            ) : (
              <ElapsedTime workout={active} />
            )}
          </NavLink>
        ) : (
          <button type="button" aria-haspopup={menu ? 'dialog' : undefined} className={middle} onClick={open}>
            <StartDisc due={due} />
            Start
          </button>
        )}
        {link(NAV[3]!)}
        <button
          type="button"
          aria-haspopup="dialog"
          className={tab(extra.some((n) => pathname.startsWith(n.to)))}
          onClick={() => setMore(true)}
        >
          <MenuIcon />
          More
        </button>
      </nav>
      {menu}
      {steps}
      <Dialog open={more} onClose={() => setMore(false)} title="More">
        <nav aria-label="More" className="-mx-2 space-y-1">
          {extra.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              onClick={() => setMore(false)}
              className={(s) => cx(itemClass(s), 'h-12')}
            >
              {n.icon}
              <span className="flex-1">{n.label}</span>
              {n.to === '/progression' && <span className="text-sm text-ink-3">{standing.rank.name}</span>}
            </NavLink>
          ))}
        </nav>
        {install && (
          <button
            type="button"
            className={cx(itemClass({ isActive: false }), '-mx-2 mt-1 h-12 w-[calc(100%+1rem)]')}
            onClick={() => {
              setMore(false);
              install();
            }}
          >
            <Download />
            Install app
          </button>
        )}
        <StatusLine />
      </Dialog>
    </div>
  );
}
