import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { cx } from '.';

interface Props extends Omit<ComponentProps<'input'>, 'value' | 'onChange'> {
  value: number | null;
  onChange: (v: number | null) => void;
  decimals?: number;
  max?: number;
}

/**
 * Number entry that never fights the person typing: it keeps their raw text while focused, accepts
 * either decimal separator, and ignores keystrokes that can't be part of a valid number.
 */
export function NumberField({
  value,
  onChange,
  decimals = 0,
  max = 9999,
  className,
  onBlur,
  onFocus,
  ...p
}: Props) {
  const show = (v: number | null) => (v === null ? '' : String(v));
  const [text, setText] = useState(show(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(show(value));
  }, [value]);
  const pattern = decimals ? new RegExp(`^\\d*[.,]?\\d{0,${decimals}}$`) : /^\d*$/;

  return (
    <input
      {...p}
      type="text"
      inputMode={decimals ? 'decimal' : 'numeric'}
      autoComplete="off"
      enterKeyHint="done"
      value={text}
      onFocus={(e) => {
        focused.current = true;
        e.target.select();
        onFocus?.(e);
      }}
      onBlur={(e) => {
        focused.current = false;
        setText(show(value));
        onBlur?.(e);
      }}
      onChange={(e) => {
        const t = e.target.value.trim();
        if (!pattern.test(t)) return;
        const n = t === '' ? null : Number(t.replace(',', '.'));
        if (n !== null && (Number.isNaN(n) ? t.length > 1 : n > max)) return;
        setText(t);
        onChange(n === null || Number.isNaN(n) ? null : n);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      className={cx('tabular-nums', className)}
    />
  );
}
