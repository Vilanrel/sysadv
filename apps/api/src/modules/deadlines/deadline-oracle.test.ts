import { describe, expect, it } from 'vitest';
import {
  calculateDeadline,
  type CalendarInfo,
  type LegalRule,
  type PreviewInput,
} from './deadline-engine.js';
import fixtures from './deadline-oracle.fixtures.json' with { type: 'json' };

/**
 * Oráculo de prazos (I1): casos calculados à mão com fundamento legal em
 * deadline-oracle.fixtures.json. Se uma mudança no motor alterar qualquer
 * resultado, este teste quebra — e o caso só muda com revisão jurídica
 * explícita registrada no fixture, nunca ajustando o esperado ao código.
 */
describe('oráculo de prazos', () => {
  for (const oracleCase of fixtures.cases) {
    it(`${oracleCase.id}: ${oracleCase.basis.split('.')[0]}`, () => {
      const result = calculateDeadline(
        oracleCase.rule as LegalRule,
        oracleCase.input as PreviewInput,
        oracleCase.calendar as CalendarInfo,
      );
      expect(result.dueDate, oracleCase.basis).toBe(oracleCase.expected.dueDate);
      expect(result.quantityApplied).toBe(oracleCase.expected.quantityApplied);
      if ('internalDate' in oracleCase.expected) {
        expect(result.internalDate).toBe(oracleCase.expected.internalDate);
      }
      if ('calendarCoverage' in oracleCase.expected) {
        expect(result.calendarCoverage).toBe(oracleCase.expected.calendarCoverage);
      }
      for (const warning of oracleCase.expected.warningsInclude ?? []) {
        expect(result.warnings).toContain(warning);
      }
      expect(result.reviewed).toBe(false);
      expect(result.state).toBe('PENDING_REVIEW');
    });
  }
});
