import { useState } from 'react';
import { HardDrive } from 'lucide-react';
import { accountsAvailable } from '../lib/api';
import { useData } from '../lib/data';
import { local } from '../lib/store';
import { Button, ButtonLink, Card } from '../ui';

/** Shown to guests once they have something to lose. */
export function GuestNotice() {
  const { db, history } = useData();
  const [hidden, setHidden] = useState(() => local.get<boolean>('guestNoticeHidden') ?? false);
  if (!db.isGuest || hidden || !history.length) return null;
  return (
    <Card className="flex gap-3 p-4 sm:p-5">
      <HardDrive className="mt-0.5 size-5 shrink-0 text-ink-2" aria-hidden />
      <div>
        <p className="font-medium">Your training is saved in this browser only</p>
        <p className="mt-0.5 text-sm text-ink-2">
          Clearing browser data erases it, and some browsers do that on their own after a few weeks unused.{' '}
          {accountsAvailable
            ? 'A free account keeps a copy and syncs your devices.'
            : 'Export a backup from Settings now and then.'}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {accountsAvailable ? (
            <ButtonLink size="sm" variant="primary" to="/register">
              Create account
            </ButtonLink>
          ) : (
            <ButtonLink size="sm" variant="primary" to="/settings">
              Go to backups
            </ButtonLink>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              local.set('guestNoticeHidden', true);
              setHidden(true);
            }}
          >
            Not now
          </Button>
        </div>
      </div>
    </Card>
  );
}
