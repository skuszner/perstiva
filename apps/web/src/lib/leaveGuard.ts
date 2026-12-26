import { useCallback, useEffect, useRef } from 'react';
import { useBlocker } from 'react-router';
import { useConfirm } from '../ui';

/**
 * Asks before leaving a page with unsaved changes. Set `dirtyRef` to true once there are some.
 * `mayLeave` asks the same for a button that closes an editor without changing page.
 */
export function useLeaveGuard(body: string) {
  const confirm = useConfirm();
  const dirtyRef = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirtyRef.current && currentLocation.pathname !== nextLocation.pathname,
  );
  const mayLeave = useCallback(
    async () =>
      !dirtyRef.current ||
      confirm({
        title: 'Leave without saving?',
        body,
        confirm: 'Discard changes',
        cancel: 'Keep editing',
        danger: true,
      }),
    [confirm, body],
  );
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    void mayLeave().then((ok) => (ok ? blocker.proceed() : blocker.reset()));
  }, [blocker, mayLeave]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  return { dirtyRef, mayLeave };
}
