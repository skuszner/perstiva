import { useState, type ReactNode } from 'react';
import { Share, SquarePlus } from 'lucide-react';
import { askToInstall, useInstallWay } from '../lib/install';
import { session } from '../lib/session';
import { Dialog } from '../ui';
import { toastError } from '../ui/toast';

/** `install` is missing when the app is already installed, or this browser can't install it. */
export function useInstall(): { install?: () => void; steps: ReactNode } {
  const way = useInstallWay();
  const guest = !session.use();
  const [shown, setShown] = useState(false);
  if (!way) return { steps: null };
  return {
    install: () => (way === 'ask' ? void askToInstall().catch(toastError) : setShown(true)),
    steps: (
      <Dialog open={shown} onClose={() => setShown(false)} title="Install Perstiva">
        <ol className="space-y-4">
          <Step icon={<Share />} title="Tap Share" hint="In your browser’s bar, or under its ••• button" />
          <Step icon={<SquarePlus />} title="Choose Add to Home Screen" hint="You may need to scroll down" />
          <Step
            icon={<img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" className="rounded-lg" />}
            title="Tap Add"
            hint="Then open Perstiva from your home screen"
          />
        </ol>
        {guest && (
          <p className="mt-5 rounded-lg bg-raised p-3 text-sm text-ink-2">
            The installed app keeps its own data, so workouts saved here won’t show up in it. Create an
            account first, or export a backup in Settings and import it there.
          </p>
        )}
      </Dialog>
    ),
  };
}

const Step = ({ icon, title, hint }: { icon: ReactNode; title: string; hint: string }) => (
  <li className="flex items-center gap-4">
    <span
      className="grid size-11 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-text [&>svg]:size-5"
      aria-hidden
    >
      {icon}
    </span>
    <span>
      <span className="block font-medium">{title}</span>
      <span className="block text-sm text-ink-2">{hint}</span>
    </span>
  </li>
);
