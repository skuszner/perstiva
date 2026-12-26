import {
  createContext,
  use,
  useCallback,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { Dialog as RDialog, DropdownMenu } from 'radix-ui';
import { Link, type LinkProps } from 'react-router';
import { Loader2, X } from 'lucide-react';

export const cx = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const button = (variant: Variant = 'secondary', size: 'md' | 'sm' | 'lg' = 'md', className?: string) =>
  cx(
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap select-none disabled:opacity-50',
    variant === 'primary' ? 'on-plate' : 'transition-colors',
    size === 'sm' ? 'h-9 px-3 text-sm [--depth:3px]' : size === 'lg' ? 'h-12 px-5' : 'h-11 px-4 text-[15px]',
    variant === 'primary' && 'bg-accent text-accent-ink hover:brightness-110',
    variant === 'secondary' && 'border border-line bg-surface text-ink hover:bg-raised',
    variant === 'ghost' && 'text-ink-2 hover:bg-raised hover:text-ink',
    variant === 'danger' && 'bg-danger-soft text-danger hover:brightness-95',
    className,
  );
interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant;
  size?: 'md' | 'sm' | 'lg';
  busy?: boolean;
}
export function Button({ variant, size, busy, className, children, disabled, ...p }: ButtonProps) {
  return (
    <button
      type="button"
      {...p}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={button(variant, size, className)}
    >
      {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
export function ButtonLink({
  variant,
  size,
  className,
  ...p
}: LinkProps & { variant?: Variant; size?: 'md' | 'sm' | 'lg' }) {
  return <Link {...p} className={button(variant, size, className)} />;
}
export function IconButton({ label, className, ...p }: ComponentProps<'button'> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...p}
      className={cx(
        'grid size-11 shrink-0 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-raised hover:text-ink disabled:opacity-30',
        className,
      )}
    />
  );
}

export const Card = ({ className, ...p }: ComponentProps<'section'>) => (
  <section {...p} className={cx('rounded-xl bg-surface', className)} />
);

export function PageHeader({
  title,
  children,
  back,
}: {
  title: ReactNode;
  children?: ReactNode;
  back?: ReactNode;
}) {
  return (
    <header className="mb-6">
      {back}
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 cast text-[1.75rem] break-words uppercase sm:text-4xl">{title}</h1>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </header>
  );
}
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="cast text-xl">{children}</h2>
      {action}
    </div>
  );
}
export const TextLink = ({ className, ...p }: LinkProps) => (
  <Link
    {...p}
    className={cx('text-sm font-medium text-accent-text underline-offset-4 hover:underline', className)}
  />
);

export function Empty({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 text-ink-3 [&>svg]:size-7">{icon}</div>
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-ink-2">{children}</p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: ReactNode;
  children: (a11y: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': note ? `${id}-note` : undefined,
      })}
      {note && (
        <p id={`${id}-note`} className={cx('mt-1.5 text-sm', error ? 'text-danger' : 'text-ink-2')}>
          {note}
        </p>
      )}
    </div>
  );
}
export const Input = ({ className, ...p }: ComponentProps<'input'>) => (
  <input {...p} className={cx('field', className)} />
);
export const Textarea = ({ className, ...p }: ComponentProps<'textarea'>) => (
  <textarea rows={3} {...p} className={cx('field h-auto resize-y py-2.5', className)} />
);
export const Select = ({ className, ...p }: ComponentProps<'select'>) => (
  <select {...p} className={cx('field pr-8', className)} />
);

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full overflow-x-auto rounded-lg bg-raised p-1"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'h-9 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors',
            o.value === value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="-m-2 p-2"
    >
      <span
        className={cx(
          'flex h-7 w-12 items-center rounded-full p-1 transition-colors',
          checked ? 'bg-accent' : 'bg-ink-3',
        )}
      >
        <span
          className={cx('size-5 rounded-full bg-surface transition-transform', checked && 'translate-x-5')}
        />
      </span>
    </button>
  );
}
export function Progress({ value, label, className }: { value: number; label: string; className?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cx('h-1.5 overflow-hidden rounded-full bg-accent-soft', className)}
    >
      <div
        className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Bottom sheet on phones, centred dialog on larger screens. `tall` fills the phone screen. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  tall,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  tall?: boolean;
}) {
  return (
    <RDialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-50 animate-fade bg-black/50" />
        <RDialog.Content
          aria-describedby={undefined}
          className={cx(
            'fixed inset-x-0 bottom-0 z-50 flex animate-rise flex-col rounded-t-2xl border border-line bg-surface shadow-pop outline-none',
            'sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[min(32rem,calc(100vw-3rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl',
            tall
              ? 'h-[calc(100dvh-env(safe-area-inset-top)-12px)] sm:h-[min(42rem,calc(100dvh-4rem))]'
              : 'max-h-[calc(100dvh-3rem)]',
          )}
        >
          <div className="flex items-center justify-between gap-3 py-2 pr-2 pl-5">
            <RDialog.Title className="cast text-xl">{title}</RDialog.Title>
            <RDialog.Close asChild>
              <IconButton label="Close">
                <X className="size-5" />
              </IconButton>
            </RDialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
          {footer && (
            <div className="flex justify-end gap-2 border-t border-line px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+12px)] sm:pb-3">
              {footer}
            </div>
          )}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
}
export function Menu({
  trigger,
  items,
  label,
  align = 'end',
}: {
  trigger: ReactNode;
  items: (MenuItem | null | false)[];
  label?: string;
  align?: 'start' | 'end';
}) {
  const [open, setOpen] = useState(false);
  /** What lifting the finger should do. Null when it's a mouse, which Radix handles. */
  const tap = useRef<'open' | 'close' | null>(null);
  return (
    <DropdownMenu.Root modal={false} open={open} onOpenChange={setOpen}>
      {/* Menus normally open the moment they're pressed. With a finger that could be the start of a scroll, so wait for a tap. */}
      <DropdownMenu.Trigger
        asChild
        onPointerDown={(e) => {
          tap.current = e.pointerType === 'mouse' ? null : open ? 'close' : 'open';
          if (tap.current) e.preventDefault();
        }}
        onClick={() => {
          if (tap.current) setOpen(tap.current === 'open');
        }}
      >
        {trigger}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={4}
          collisionPadding={12}
          className="z-50 min-w-48 animate-fade rounded-xl border border-line bg-surface p-1 shadow-pop"
        >
          {label && (
            <DropdownMenu.Label className="px-3 pt-2 pb-1 text-xs text-ink-3">{label}</DropdownMenu.Label>
          )}
          {items
            .filter((i) => !!i)
            .map((i) => (
              <DropdownMenu.Item
                key={i.label}
                disabled={i.disabled}
                onSelect={i.onSelect}
                aria-current={i.checked || undefined}
                className={cx(
                  'flex h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-[15px] outline-none data-disabled:opacity-40 data-highlighted:bg-raised sm:h-9 sm:text-sm [&_svg]:size-4',
                  i.danger ? 'text-danger' : 'text-ink',
                  i.checked && 'font-semibold',
                )}
              >
                {i.icon}
                {i.label}
              </DropdownMenu.Item>
            ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

interface ConfirmOptions {
  title: string;
  body: ReactNode;
  confirm: string;
  cancel?: string;
  danger?: boolean;
}
const ConfirmContext = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false);
export const useConfirm = () => use(ConfirmContext);
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolve = useRef<(ok: boolean) => void>(undefined);
  const ask = useCallback(
    (o: ConfirmOptions) =>
      new Promise<boolean>((r) => {
        resolve.current?.(false);
        resolve.current = r;
        setOptions(o);
      }),
    [],
  );
  const answer = (ok: boolean) => {
    resolve.current?.(ok);
    resolve.current = undefined;
    setOptions(null);
  };
  return (
    <ConfirmContext value={ask}>
      {children}
      <Dialog
        open={!!options}
        onClose={() => answer(false)}
        title={options?.title ?? ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => answer(false)}>
              {options?.cancel ?? 'Cancel'}
            </Button>
            <Button variant={options?.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>
              {options?.confirm}
            </Button>
          </>
        }
      >
        <div className="text-ink-2">{options?.body}</div>
      </Dialog>
    </ConfirmContext>
  );
}
