import { describe, expect, it } from 'vitest';
import { ALL_SLOT_IDS, NAV_ITEMS, NAV_ROUTES, routeForShortcut, slotDescription, TIMELINE_HINTS, WITNESS_NAME } from '@/lib/constants';
import { LEAD_GROUP_MAP, LEAD_GATES } from '@/lib/lead-gates';

describe('case presentation metadata', () => {
  it('preserves navigation order and every explicit keyboard shortcut', () => {
    expect(NAV_ROUTES).toEqual(['establishing', 'leads', 'evidence', 'board', 'witness', 'compare', 'timeline', 'report', 'cast']);
    expect(NAV_ITEMS.map(({ key }) => key)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8']);
    expect(NAV_ITEMS.map(({ key }) => routeForShortcut(key))).toEqual(NAV_ROUTES);
    expect(routeForShortcut('9')).toBeUndefined();
  });

  it('keeps all nine reconstruction targets and their exact time anchors', () => {
    expect(ALL_SLOT_IDS).toHaveLength(9);
    expect(new Set(ALL_SLOT_IDS).size).toBe(9);
    expect(slotDescription('1844-operator')).toEqual({
      time: { short: '18:44', precise: '18:44:30' },
      subject: { label: 'Operator', spoken: 'panel operator' },
    });
    expect(WITNESS_NAME).toEqual({ arthur: 'Arthur Bell', june: 'June Bell', sato: 'Mina Sato' });
  });

  it('orders the evening, overnight and morning records independently of display copy', () => {
    expect(TIMELINE_HINTS.transfer.chronology).toBeLessThan(TIMELINE_HINTS['apprentice-key'].chronology);
    expect(TIMELINE_HINTS.door.chronology).toBe(TIMELINE_HINTS.alley.chronology);
    expect(TIMELINE_HINTS.runner.chronology).toBeLessThan(TIMELINE_HINTS.panel.chronology);
    expect(TIMELINE_HINTS.overnight.chronology).toBeLessThan(TIMELINE_HINTS.handoff.chronology);
    expect(TIMELINE_HINTS['reyes-draft'].chronology).toBeLessThan(TIMELINE_HINTS.bulletin.chronology);
  });

  it('keeps all lead groups and the six remaining deduction prompt definitions', () => {
    expect(Object.keys(LEAD_GROUP_MAP)).toHaveLength(14);
    expect(Object.keys(LEAD_GATES).sort()).toEqual(['archive', 'clerk', 'coat-rack', 'crate-11', 'roster', 'runner']);
    expect(LEAD_GROUP_MAP['runner-tip']).toBe('door');
    expect(LEAD_GROUP_MAP['crate-11']).toBe('capsule');
    expect(LEAD_GROUP_MAP.clerk).toBe('custody');
    for (const gate of Object.values(LEAD_GATES)) {
      expect(gate.options).toHaveLength(3);
      expect(new Set(gate.options.map(({ id }) => id)).size).toBe(3);
    }
  });
});
