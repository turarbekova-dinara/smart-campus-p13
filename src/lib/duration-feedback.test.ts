// Issue #2: regression tests for the 121-minute validation feedback (fictional data only).
import { describe, expect, it } from 'vitest';
import { evaluateBooking } from '@/lib/availability';
import type { Room } from '@/data/rooms';

const NOW = 540; // 09:00

function room(bookings: { start: number; end: number }[] = [], blocked = false): Room {
  return { id: 'test-room', name: 'Test room', capacity: 10, equipment: [], blocked, bookings };
}

describe('Issue #2 — duration boundary and feedback (AC2, AC6)', () => {
  it('0 min is rejected as invalid-duration', () => {
    expect(evaluateBooking(600, 0, { now: NOW, room: room() })).toMatchObject({ kind: 'unavailable', reason: 'invalid-duration' });
  });

  it('120 min is still accepted (boundary unchanged)', () => {
    expect(evaluateBooking(600, 120, { now: NOW, room: room() })).toMatchObject({ kind: 'available' });
  });

  it('121 min is rejected with the same reason code as before', () => {
    expect(evaluateBooking(600, 121, { now: NOW, room: room() })).toMatchObject({ kind: 'unavailable', reason: 'duration-too-long' });
  });

  it('121 min message states the overrun, the limit and the next step', () => {
    const v = evaluateBooking(600, 121, { now: NOW, room: room() });
    expect(v.message).toContain('121 min');
    expect(v.message).toContain('1 min over');
    expect(v.message).toContain('120-minute');
    expect(v.message).toMatch(/Choose 120 min or less/);
    expect(v.message).toContain('(2-hour)'); // derived from MAX_DURATION_MIN / 60, not hard-coded
  });

  it('duration check wins over overlap and blocked (decision order unchanged)', () => {
    const busy = room([{ start: 600, end: 660 }], true);
    expect(evaluateBooking(600, 121, { now: NOW, room: busy })).toMatchObject({ reason: 'duration-too-long' });
  });

  it('existing bookings are not mutated by a rejected 121-min request (AC5)', () => {
    const bookings = Object.freeze([Object.freeze({ start: 600, end: 660 })]) as unknown as { start: number; end: number }[];
    const before = JSON.stringify(bookings);
    evaluateBooking(600, 121, { now: NOW, room: room(bookings) });
    expect(JSON.stringify(bookings)).toBe(before);
  });
});
