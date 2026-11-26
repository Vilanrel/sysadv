import type { Prisma } from '@prisma/client';

// Acquire account locks before changing credentials or sessions.
export async function lockAccount(tx: Prisma.TransactionClient, userId: string) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
}
