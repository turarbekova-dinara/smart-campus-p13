// Issue #2: regression tests for the 121-minute validation feedback (fictional data only).
import { describe, expect, it } from 'vitest';
import { evaluateBooking } from '@/lib/availability';
import type { Room } from '@/data/rooms';

const NOW = 540; // 09:00

function room(bookings: { start: number; end: number }[] = [], blocked = false): Room {
  return { id: 'test-room', name: 'Test room', capacity: 10, equipment: [], blocked, bookings };
}

describe('Issue #2 — duration boundary and feedback (AC2, AC6)', () => {
  it('0 min and negative durations are rejected as invalid-duration', () => {
    expect(evaluateBooking(600, 0, { now: NOW, room: room() })).toMatchObject({ kind: 'unavailable', reason: 'invalid-duration' });
    expect(evaluateBooking(600, -30, { now: NOW, room: room() })).toMatchObject({ kind: 'unavailable', reason: 'invalid-duration' });
  });

  it('1 min (lower boundary) and 120 min (upper boundary) are accepted', () => {
    expect(evaluateBooking(600, 1, { now: NOW, room: room() })).toMatchObject({ kind: 'available' });
    expect(evaluateBooking(600, 120, { now: NOW, room: room() })).toMatchObject({ kind: 'available' });
  });

  it('121 min is rejected with the same reason code as before', () => {
    expect(evaluateBooking(600, 121, { now: NOW, room: room() })).toMatchObject({ kind: 'unavailable', reason: 'duration-too-long' });
  });

  it('121 min message states the overrun, the limit and the next step', () => {
    const v = evaluateBooking(600, 121, { now: NOW, room: room() });
    expect(v.message).toContain('Duration of 121 min');
    expect(v.message).toContain('is 1 min over'); // stricter than '1 min over' (review comment)
    expect(v.message).toContain('120-minute (2-hour) limit'); // hour value derived from MAX_DURATION_MIN / 60
    expect(v.message).toContain('Choose 120 min or less.');
    expect(v.message).not.toMatch(/split/i); // split advice removed: it would bypass the 2-hour limit
  });

  it('150 min shows a calculated overrun, not a hard-coded one', () => {
    const v = evaluateBooking(600, 150, { now: NOW, room: room() });
    expect(v).toMatchObject({ reason: 'duration-too-long' });
    expect(v.message).toContain('is 30 min over');
  });

  it('duration check wins over overlap and blocked (decision order unchanged)', () => {
    const busy = room([{ start: 600, end: 660 }], true);
    expect(evaluateBooking(600, 121, { now: NOW, room: busy })).toMatchObject({ reason: 'duration-too-long' });
  });

  it('existing bookings are not mutated by rejected requests (AC5)', () => {
    const bookings = Object.freeze([Object.freeze({ start: 600, end: 660 })]) as unknown as { start: number; end: number }[];
    const before = JSON.stringify(bookings);
    // 121 min is rejected before the bookings are read ...
    evaluateBooking(600, 121, { now: NOW, room: room(bookings) });
    // ... so also run a valid-length overlapping request that DOES reach the overlap loop (AI review finding).
    expect(evaluateBooking(630, 60, { now: NOW, room: room(bookings) })).toMatchObject({ reason: 'overlap' });
    expect(JSON.stringify(bookings)).toBe(before);
  });
});
