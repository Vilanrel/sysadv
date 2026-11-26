export function displayPublicationDate(civilDate?: string | null, timestamp?: string | null) {
  if (civilDate) return civilDate.split('-').reverse().join('/');
  return timestamp ? new Date(timestamp).toLocaleString('pt-BR') : '—';
}
