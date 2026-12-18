import { describe, expect, it } from 'vitest';
import { pseudonymize } from './pseudonymize.js';

describe('pseudonimização pré-IA', () => {
  it('substitui CPF, CNPJ, e-mail, telefone, processo e OAB', () => {
    const input =
      'Cliente CPF 123.456.789-09, empresa CNPJ 12.345.678/0001-90, ' +
      'e-mail maria.exemplo@escritorio.adv.br, tel (11) 98765-4321, ' +
      'processo 1000001-11.2026.8.26.0100, advogado OAB/SP 123456.';
    const result = pseudonymize(input);
    expect(result.text).not.toContain('123.456.789-09');
    expect(result.text).not.toContain('12.345.678/0001-90');
    expect(result.text).not.toContain('maria.exemplo@escritorio.adv.br');
    expect(result.text).not.toContain('98765-4321');
    expect(result.text).not.toContain('1000001-11.2026.8.26.0100');
    expect(result.text).not.toContain('123456');
    expect(result.total).toBe(6);
    expect(result.counts).toMatchObject({
      CPF: 1,
      CNPJ: 1,
      EMAIL: 1,
      TELEFONE: 1,
      PROCESSO: 1,
      OAB: 1,
    });
  });

  it('mesmo valor gera o mesmo marcador e restaura na resposta', () => {
    const result = pseudonymize('CPF 123.456.789-09 e de novo 123.456.789-09');
    expect(result.text).toBe('CPF [CPF_1] e de novo [CPF_1]');
    expect(result.total).toBe(1);
    expect(result.restore('O cliente [CPF_1] deve comparecer.')).toBe(
      'O cliente 123.456.789-09 deve comparecer.',
    );
  });

  it('não altera texto sem identificadores', () => {
    const result = pseudonymize('Prazo de 15 dias úteis conforme o CPC.');
    expect(result.text).toBe('Prazo de 15 dias úteis conforme o CPC.');
    expect(result.total).toBe(0);
  });
});
