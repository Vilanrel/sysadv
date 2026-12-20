/** Tipos e constantes da tela de tarefas, extraídos do componente (R3). */

export type Status = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CANCELLED';
export type Priority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type Checklist = { id: string; title: string; completed: boolean; required: boolean };
export type Task = {
  id: string;
  title: string;
  description?: string | null;
  status: Status;
  priority: Priority;
  dueAt?: string | null;
  assignedToId?: string | null;
  assignedTo?: { id: string; name: string } | null;
  process?: { id: string; npu: string } | null;
  processId?: string | null;
  personId?: string | null;
  checklist: Checklist[];
};
export const STATUS: Record<Status, string> = {
  TODO: 'A fazer',
  IN_PROGRESS: 'Em andamento',
  REVIEW: 'Em revisão',
  DONE: 'Concluída',
  CANCELLED: 'Cancelada',
};
export const PRIORITY: Record<Priority, string> = {
  LOW: 'Baixa',
  NORMAL: 'Normal',
  HIGH: 'Alta',
  URGENT: 'Urgente',
};
export const blank = {
  title: '',
  description: '',
  priority: 'NORMAL' as Priority,
  dueAt: '',
  assignedToId: '',
  processId: '',
  personId: '',
};
