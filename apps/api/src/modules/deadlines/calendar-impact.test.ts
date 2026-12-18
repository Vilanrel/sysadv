import { expect, it, vi } from 'vitest';
import { recordCalendarChange } from './calendar-coverage-validity.js';

it('limits invalidation by tenant, exact municipality and inclusive calculation interval, including early preparation', async () => {
  const create = vi.fn();
  const findMany = vi.fn().mockResolvedValue([]);
  const tx = { auditEvent: { create }, deadlineCase: { findMany } };
  await recordCalendarChange(
    tx as any,
    { organizationId: 'org', userId: 'editor' },
    'CourtHoliday',
    'h',
    {
      state: 'SP',
      tribunalCode: 'TJSP',
      city: 'CAMPINAS',
      from: '2026-11-10',
      to: '2026-11-11',
    },
  );
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        organizationId: 'org',
        state: 'SP',
        tribunalCode: 'TJSP',
        city: 'CAMPINAS',
        legalDueOn: { gte: new Date('2026-11-10') },
        OR: [
          { anchorDate: { lte: new Date('2026-11-11') } },
          { internalDueOn: { lte: new Date('2026-11-11') } },
        ],
      }),
    }),
  );
});
