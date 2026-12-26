import { describe, expect, it } from 'vitest';
import { applyEdit } from '../src';

describe('carrying an edit over to a newer copy', () => {
  const before = { name: 'Push', notes: '', sets: [{ kg: 60, reps: 5 }] };
  it('keeps what another device changed in the meantime', () =>
    expect(
      applyEdit(before, { ...before, sets: [{ kg: 60, reps: 6 }] }, { ...before, notes: 'Easy' }),
    ).toEqual({ name: 'Push', notes: 'Easy', sets: [{ kg: 60, reps: 6 }] }));
  it('does not mistake a different key order for a change', () =>
    expect(
      applyEdit(
        before,
        { ...before, name: 'Pull', sets: [{ reps: 5, kg: 60 }] },
        { ...before, sets: [{ kg: 70, reps: 5 }] },
      ),
    ).toEqual({ name: 'Pull', notes: '', sets: [{ kg: 70, reps: 5 }] }));
  it('lets the edit win when both changed the same thing', () =>
    expect(applyEdit(before, { ...before, name: 'Mine' }, { ...before, name: 'Theirs' }).name).toBe('Mine'));
});
