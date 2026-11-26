import { cnjNpuDigits } from '@sysadv/contracts';

export function formatCnjNpu(value: string): string | undefined {
  const digits = cnjNpuDigits(value);
  if (!digits) return undefined;
  const sequence = digits.slice(0, 7);
  const check = digits.slice(7, 9);
  const year = digits.slice(9, 13);
  const segment = digits.slice(13, 14);
  const court = digits.slice(14, 16);
  const origin = digits.slice(16);
  return `${sequence}-${check}.${year}.${segment}.${court}.${origin}`;
}
