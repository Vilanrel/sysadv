import type { Prisma } from '@prisma/client';
import { recordCalendarChange } from './calendar-coverage-validity.js';
import {
  selectForensicEntries,
  TRIBUNAL_STATE,
  type ForensicCalendarEntry,
} from './forensic-calendars-data.js';

export {
  forensicCalendarEntries,
  forensicCalendarTribunals,
  selectForensicEntries,
  type ForensicCalendarEntry,
} from './forensic-calendars-data.js';

const dateOnly = (day: string) => new Date(`${day}T00:00:00.000Z`);

export async function importForensicCalendars(
  tx: Prisma.TransactionClient,
  auth: { organizationId: string; userId: string },
  filter: { tribunals?: string[]; years?: number[] },
) {
  const entries = selectForensicEntries(filter);
  const existing = await tx.courtHoliday.findMany({
    where: { organizationId: auth.organizationId },
    select: { name: true, date: true, tribunalCode: true, city: true },
  });
  const key = (name: string, date: string, tribunal: string, city: string | null) =>
    [name, date, tribunal.toUpperCase(), city?.toLocaleUpperCase('pt-BR') ?? ''].join('|');
  const seen = new Set(
    existing.map((row) =>
      key(row.name, row.date.toISOString().slice(0, 10), row.tribunalCode ?? '', row.city),
    ),
  );

  const toCreate = entries.filter(
    (entry) => !seen.has(key(entry.name, entry.date, entry.tribunal, entry.city)),
  );
  if (toCreate.length) {
    await tx.courtHoliday.createMany({
      data: toCreate.map((entry) => ({
        organizationId: auth.organizationId,
        name: entry.name.slice(0, 160),
        date: dateOnly(entry.date),
        tribunalCode: entry.tribunal.toUpperCase(),
        state: TRIBUNAL_STATE[entry.tribunal] ?? null,
        city: entry.city?.toLocaleUpperCase('pt-BR') ?? null,
        active: entry.kind !== 'ponto_facultativo',
        notes: JSON.stringify({
          scope: entry.city ? 'CITY' : 'TRIBUNAL',
          kind: entry.kind,
          sourceUrl: entry.sourceUrl,
          evidence: `Calendário forense ${entry.tribunal.toUpperCase()} importado (fonte conferida em ${entry.checkedAt})${entry.legalBasis ? ` — ${entry.legalBasis}` : ''}`,
          importedFrom: 'rito-mit',
        }),
      })),
    });

    // Uma mudança de calendário por tribunal/intervalo: invalida coberturas
    // verificadas e marca prazos aprovados afetados para revalidação.
    const byTribunal = new Map<string, ForensicCalendarEntry[]>();
    for (const entry of toCreate) {
      if (entry.kind === 'ponto_facultativo') continue;
      const list = byTribunal.get(entry.tribunal) ?? [];
      list.push(entry);
      byTribunal.set(entry.tribunal, list);
    }
    for (const [tribunal, list] of byTribunal) {
      const dates = list.map((entry) => entry.date).sort();
      await recordCalendarChange(tx, auth, 'CourtHoliday', `import:${tribunal}`, {
        from: dates[0],
        to: dates[dates.length - 1],
        reason: `Importação de calendário forense ${tribunal.toUpperCase()} (${list.length} dias)`,
        state: TRIBUNAL_STATE[tribunal] ?? null,
        tribunalCode: tribunal.toUpperCase(),
        city: null,
      });
    }
  }

  return {
    selected: entries.length,
    created: toCreate.length,
    skipped: entries.length - toCreate.length,
    tribunals: [...new Set(entries.map((entry) => entry.tribunal.toUpperCase()))].sort(),
    notice:
      'Confira no ato oficial do tribunal antes de aprovar prazos; ponto facultativo importado como inativo (aviso).',
  };
}
