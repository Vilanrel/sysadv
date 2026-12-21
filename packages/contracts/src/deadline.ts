import { z } from 'zod';

/** Contrato da prévia de prazo (POST /deadlines/preview), compartilhado API/web (R1). */
export const deadlinePreviewSchema = z.object({
  dueDate: z.string().nullable(),
  internalDate: z.string().nullable(),
  fixedDueAt: z.string().nullable(),
  calendarCoverage: z.string(),
  warnings: z.array(z.string()),
  alertDates: z.array(z.object({ kind: z.string(), on: z.string() })),
  quantityApplied: z.number(),
  countMode: z.string(),
  state: z.string(),
});

export type DeadlinePreview = z.infer<typeof deadlinePreviewSchema>;
