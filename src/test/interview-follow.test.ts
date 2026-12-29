import { describe, expect, it } from 'vitest';
import { arrivingRecordIndex, followsRecord, fullyVisibleRecord, responseArrivalAction, scrollForRecord } from '@/lib/interview-follow';

describe('following the actual current witness record', () => {
  it('marks only a genuine same-witness append, never old history on initial mount, switch or rewind', () => {
    expect(arrivingRecordIndex({ witness: 'arthur', count: 3 }, { witness: 'arthur', count: 3 })).toBe(-1);
    expect(arrivingRecordIndex({ witness: 'arthur', count: 3 }, { witness: 'arthur', count: 4 })).toBe(3);
    expect(arrivingRecordIndex({ witness: 'arthur', count: 1 }, { witness: 'june', count: 5 })).toBe(-1);
    expect(arrivingRecordIndex({ witness: 'sato', count: 4 }, { witness: 'sato', count: 1 })).toBe(-1);
  });

  it('follows a reader at the last record instead of the bottom of the suggestion list', () => {
    const viewport = { top: 100, bottom: 400 };
    expect(followsRecord(viewport, null)).toBe(true);
    expect(followsRecord(viewport, { top: 220, bottom: 390 })).toBe(true);
    expect(followsRecord(viewport, { top: 270, bottom: 450 })).toBe(true);
    expect(followsRecord(viewport, { top: 30, bottom: 90 })).toBe(true);
    expect(followsRecord(viewport, { top: 650, bottom: 900 })).toBe(false);
    expect(fullyVisibleRecord(viewport, { top: 220, bottom: 390 })).toBe(true);
    expect(fullyVisibleRecord(viewport, { top: 250, bottom: 550 })).toBe(false);
  });

  it('scrolls to the actual article rather than the panel end, without moving already visible content', () => {
    const viewport = { top: 100, bottom: 400 };
    expect(scrollForRecord(500, 1200, viewport, { top: 220, bottom: 390 })).toBe(500);
    expect(scrollForRecord(500, 1200, viewport, { top: 450, bottom: 650 })).toBe(842);
    expect(scrollForRecord(20, 1000, viewport, { top: 0, bottom: 180 })).toBe(0);
    expect(scrollForRecord(900, 1000, viewport, { top: 500, bottom: 850 })).toBe(1000);
  });
});

it('follows only a genuine current response when appropriate, otherwise offers a non-disruptive jump', () => {
  expect(responseArrivalAction(false, true, true, true, false)).toBe('none');
  expect(responseArrivalAction(true, true, true, false, false)).toBe('follow');
  expect(responseArrivalAction(true, true, false, false, false)).toBe('notify');
  expect(responseArrivalAction(true, false, true, false, false)).toBe('notify');
  expect(responseArrivalAction(true, true, false, true, false)).toBe('follow');
  expect(responseArrivalAction(true, true, true, true, true)).toBe('notify');
});
