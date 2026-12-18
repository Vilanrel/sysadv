import data from './forensic-calendars.json' with { type: 'json' };

/**
 * Calendários forenses por tribunal (2026/2027), dados do projeto Rito
 * (MIT, com atribuição em forensic-calendars.json). A importação grava em
 * CourtHoliday da organização: feriado/recesso/expediente suspenso entram
 * ativos (dia não útil); ponto facultativo entra inativo, como aviso,
 * porque não suspende prazo por si só.
 */

export interface ForensicCalendarEntry {
  tribunal: string;
  city: string | null;
  date: string;
  kind: 'feriado' | 'recesso' | 'expediente_suspenso' | 'ponto_facultativo';
  name: string;
  legalBasis: string | null;
  sourceUrl: string;
  checkedAt: string;
}

export const TRIBUNAL_STATE: Record<string, string> = {
  tjes: 'ES',
  tjsp: 'SP',
  tjmg: 'MG',
  tjpr: 'PR',
  tjba: 'BA',
  tjsc: 'SC',
  tjrs: 'RS',
  tjpe: 'PE',
  tjdft: 'DF',
};

export const forensicCalendarEntries = data.entries as ForensicCalendarEntry[];
export const forensicCalendarTribunals = Object.keys(TRIBUNAL_STATE);

export function selectForensicEntries(filter: {
  tribunals?: string[];
  years?: number[];
}): ForensicCalendarEntry[] {
  const tribunals = filter.tribunals?.map((t) => t.toLowerCase());
  return forensicCalendarEntries.filter(
    (entry) =>
      (!tribunals?.length || tribunals.includes(entry.tribunal)) &&
      (!filter.years?.length || filter.years.includes(Number(entry.date.slice(0, 4)))),
  );
}
