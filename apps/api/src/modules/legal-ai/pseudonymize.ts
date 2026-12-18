/**
 * Pseudonimização pré-IA (I1, ideia do Rito/MIT reimplementada):
 * antes de qualquer texto sair para o provedor externo, identificadores
 * pessoais são substituídos por marcadores estáveis ([CPF_1], [EMAIL_2]…)
 * e restaurados na resposta. O mapa nunca sai do servidor nem é persistido.
 *
 * Cobertura: CPF, CNPJ, e-mail, telefone brasileiro, número de processo
 * CNJ/NPU e OAB. Nomes próprios livres não são detectáveis por padrão —
 * a revisão humana e a autorização explícita continuam obrigatórias.
 */

export type PseudonymizationKind = 'CPF' | 'CNPJ' | 'EMAIL' | 'TELEFONE' | 'PROCESSO' | 'OAB';

export interface PseudonymizationResult {
  text: string;
  counts: Record<PseudonymizationKind, number>;
  total: number;
  restore: (text: string) => string;
}

const PATTERNS: Array<{ kind: PseudonymizationKind; regex: RegExp }> = [
  // Processo CNJ: 0000000-00.0000.0.00.0000 (antes de CPF/telefone)
  { kind: 'PROCESSO', regex: /\b\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}\b/g },
  { kind: 'CNPJ', regex: /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g },
  { kind: 'CPF', regex: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g },
  { kind: 'EMAIL', regex: /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g },
  // Telefone BR com DDD, com ou sem +55 e máscara
  { kind: 'TELEFONE', regex: /(?:\+55[\s-]?)?(?:\(\d{2}\)|\b\d{2})[\s-]?9?\d{4}[\s-]?\d{4}\b/g },
  { kind: 'OAB', regex: /\bOAB(?:\/[A-Z]{2})?[\s:]*\d{3,7}\b/gi },
];

export interface Pseudonymizer {
  apply: (text: string) => string;
  counts: () => Record<PseudonymizationKind, number>;
  total: () => number;
  restore: (text: string) => string;
}

/** Um pseudonimizador por requisição: marcadores consistentes entre campos. */
export function createPseudonymizer(): Pseudonymizer {
  const placeholders = new Map<string, string>(); // valor original -> marcador
  const originals = new Map<string, string>(); // marcador -> valor original
  const counters = new Map<PseudonymizationKind, number>();

  const apply = (text: string): string => {
    let result = text;
    for (const { kind, regex } of PATTERNS) {
      result = result.replace(regex, (match) => {
        const key = `${kind}:${match.toLowerCase()}`;
        const existing = placeholders.get(key);
        if (existing) return existing;
        const next = (counters.get(kind) ?? 0) + 1;
        counters.set(kind, next);
        const placeholder = `[${kind}_${next}]`;
        placeholders.set(key, placeholder);
        originals.set(placeholder, match);
        return placeholder;
      });
    }
    return result;
  };

  return {
    apply,
    counts: () =>
      Object.fromEntries(PATTERNS.map(({ kind }) => [kind, counters.get(kind) ?? 0])) as Record<
        PseudonymizationKind,
        number
      >,
    total: () => originals.size,
    restore: (value: string) => {
      let restored = value;
      for (const [placeholder, original] of originals) {
        restored = restored.split(placeholder).join(original);
      }
      return restored;
    },
  };
}

export function pseudonymize(text: string): PseudonymizationResult {
  const pseudonymizer = createPseudonymizer();
  return {
    text: pseudonymizer.apply(text),
    counts: pseudonymizer.counts(),
    total: pseudonymizer.total(),
    restore: pseudonymizer.restore,
  };
}
