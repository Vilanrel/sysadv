import { describe, expect, it } from 'vitest';
import {
  forensicCalendarEntries,
  forensicCalendarTribunals,
  selectForensicEntries,
} from './forensic-calendars-data.js';

describe('calendários forenses importados', () => {
  it('traz 9 tribunais com fonte e data de conferência em toda linha', () => {
    expect(forensicCalendarTribunals).toHaveLength(9);
    expect(forensicCalendarEntries.length).toBeGreaterThan(350);
    for (const entry of forensicCalendarEntries) {
      expect(entry.sourceUrl).toMatch(/^https:\/\//);
      expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(entry.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(forensicCalendarTribunals).toContain(entry.tribunal);
    }
  });

  it('filtra por tribunal e ano', () => {
    const tjsp2026 = selectForensicEntries({
      tribunals: ['TJSP'],
      years: [2026],
    });
    expect(tjsp2026.length).toBeGreaterThan(20);
    expect(tjsp2026.every((e) => e.tribunal === 'tjsp' && e.date.startsWith('2026'))).toBe(true);
    expect(selectForensicEntries({ tribunals: ['tjxx'] })).toHaveLength(0);
  });

  it('ponto facultativo é minoria e não se confunde com feriado', () => {
    const facultativos = forensicCalendarEntries.filter((e) => e.kind === 'ponto_facultativo');
    expect(facultativos.length).toBeGreaterThan(0);
    expect(facultativos.length).toBeLessThan(forensicCalendarEntries.length / 10);
  });
});
