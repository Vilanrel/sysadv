/** Tipos e helpers da tela de agenda, extraídos do componente (R3). */

export type Mode = 'day' | 'week' | 'month';
export type Kind = 'EVENT' | 'TASK' | 'HOLIDAY' | 'DEADLINE';
export type Item = {
  id: string;
  kind: Kind;
  at: string;
  title?: string;
  name?: string;
  type?: string;
  startsAt?: string;
  endsAt?: string | null;
  location?: string | null;
  meetingUrl?: string | null;
  notes?: string | null;
  process?: { id: string; npu: string } | null;
  responsible?: { id: string; name: string } | null;
  assignedTo?: { id: string; name: string } | null;
  active?: boolean;
};
export type EventForm = {
  title: string;
  type: string;
  startsAt: string;
  endsAt: string;
  responsibleId: string;
  processId: string;
  location: string;
  meetingUrl: string;
  notes: string;
};
export const today = new Date();
export const toDateInput = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const asLocalInput = (iso: string | null | undefined) =>
  iso
    ? `${new Date(iso).getFullYear()}-${String(new Date(iso).getMonth() + 1).padStart(2, '0')}-${String(new Date(iso).getDate()).padStart(2, '0')}T${String(new Date(iso).getHours()).padStart(2, '0')}:${String(new Date(iso).getMinutes()).padStart(2, '0')}`
    : '';
export const startOfDay = (day: string) => new Date(`${day}T00:00:00`);
export function bounds(day: string, mode: Mode) {
  const start = startOfDay(day);
  const end = new Date(start);
  if (mode === 'month') {
    start.setDate(1);
    end.setMonth(start.getMonth() + 1, 0);
  }
  if (mode === 'week') {
    const weekday = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - weekday);
    end.setTime(start.getTime());
    end.setDate(end.getDate() + 6);
  }
  end.setHours(23, 59, 59, 999);
  return { start, end };
}
export const newForm = (date: string): EventForm => ({
  title: '',
  type: 'HEARING',
  startsAt: `${date}T09:00`,
  endsAt: '',
  responsibleId: '',
  processId: '',
  location: '',
  meetingUrl: '',
  notes: '',
});
export const types: Record<string, string> = {
  HEARING: 'Audiência',
  MEETING: 'Compromisso',
  DEADLINE: 'Prazo',
  OTHER: 'Outro',
  TASK: 'Tarefa',
  HOLIDAY: 'Feriado',
};
