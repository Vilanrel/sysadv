/** Paginação padrão das listagens: page/pageSize com teto de 100. */
export interface Pagination {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

export function parsePagination(query: Record<string, unknown> | undefined): Pagination {
  const page = Math.max(1, Math.min(1000, Number(query?.page) || 1));
  const pageSize = Math.max(1, Math.min(100, Number(query?.pageSize) || 50));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}
