import { isValidCnjNpu, processSchema } from '@sysadv/contracts';
import { describe, expect, it, vi } from 'vitest';
import { ProcessesService } from './processes.service.js';

const database = vi.hoisted(() => ({
  findFirst: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
  createMany: vi.fn(),
}));

vi.mock('../../db/prisma.js', () => ({
  prisma: {
    legalProcess: {
      findFirst: database.findFirst,
      update: database.update,
      create: database.create,
    },
    processFieldEvidence: { createMany: database.createMany },
  },
}));
vi.mock('../../config/env.js', () => ({ env: {} }));

describe('NPU', () => {
  it.each(['0001234-71.2025.5.02.0030', '00012347120255020030'])(
    'accepts the valid CNJ number %s',
    (npu) => {
      expect(isValidCnjNpu(npu)).toBe(true);
      expect(processSchema.safeParse({ npu }).success).toBe(true);
      expect(processSchema.partial().safeParse({ npu }).success).toBe(true);
    },
  );

  it.each([
    '123',
    '0001234-56.2025.5.02.0030',
    '00012345620255020030',
    'A00012347120255020030',
    '0001234/71.2025.5.02.0030',
    ' 0001234-71.2025.5.02.0030',
    '00012347120255020030\n',
  ])('rejects the invalid CNJ number %j', (npu) => {
    expect(isValidCnjNpu(npu)).toBe(false);
    expect(processSchema.safeParse({ npu }).success).toBe(false);
    expect(processSchema.partial().safeParse({ npu }).success).toBe(false);
  });

  it('keeps NPU optional in updates', () => {
    expect(processSchema.partial().safeParse({ claimant: 'Example' }).success).toBe(true);
  });
});

describe('Process writes', () => {
  it('rejects a bad checksum in direct creation before reading or writing a process', async () => {
    database.findFirst.mockClear();
    await expect(
      new ProcessesService().create('org', 'user', { npu: '0001234-56.2025.5.02.0030' }),
    ).rejects.toThrow('INVALID_NPU');
    expect(database.findFirst).not.toHaveBeenCalled();
  });

  it('rejects a malformed NPU in direct editing before reading or writing a process', async () => {
    database.findFirst.mockClear();
    await expect(
      new ProcessesService().update('p1', 'org', 'user', { npu: 'X10515285720248260053' }),
    ).rejects.toThrow('INVALID_NPU');
    expect(database.findFirst).not.toHaveBeenCalled();
  });

  it('checks duplicate creation against the canonical format for a digits-only NPU', async () => {
    database.findFirst.mockResolvedValueOnce({ id: 'p1', deletedAt: null });
    await expect(
      new ProcessesService().create('org', 'user', { npu: '10515285720248260053' }),
    ).rejects.toThrow('DUPLICATE_NPU');
    expect(database.findFirst).toHaveBeenLastCalledWith({
      where: { organizationId: 'org', npu: '1051528-57.2024.8.26.0053' },
    });
  });

  it('writes the canonical format when an edit supplies a digits-only NPU', async () => {
    database.findFirst.mockResolvedValueOnce({ id: 'p1', deletedAt: null });
    database.update.mockResolvedValueOnce({ id: 'p1', npu: '1051528-57.2024.8.26.0053' });
    await new ProcessesService().update('p1', 'org', 'user', { npu: '10515285720248260053' });
    expect(database.update).toHaveBeenLastCalledWith({
      where: { id: 'p1' },
      data: expect.objectContaining({ npu: '1051528-57.2024.8.26.0053' }),
    });
  });
});
