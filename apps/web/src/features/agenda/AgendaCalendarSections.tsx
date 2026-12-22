import { Link } from 'react-router-dom';
import { toDateInput, types } from './agenda-model';
import type { Item } from './agenda-model';

/** Grade mensal e lista de compromissos da agenda, separadas da página (R3). */

type MonthProps = {
  daysForMonth: Date[];
  monthStart: Date;
  day: string;
  counts: Map<string, number>;
  onPickDay: (key: string) => void;
};

export function AgendaMonthSection({
  daysForMonth,
  monthStart,
  day,
  counts,
  onPickDay,
}: MonthProps) {
  return (
    <section className="panel">
      <div
        className="calendar-scroll"
        role="region"
        aria-label="Calendário mensal — role horizontalmente para consultar todos os dias"
        tabIndex={0}
      >
        <div className="calendar-grid" aria-label="Calendário do mês">
          {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => (
            <div className="calendar-day-header" key={d}>
              {d}
            </div>
          ))}
          {daysForMonth.map((d) => {
            const key = toDateInput(d);
            const inMonth = d.getMonth() === monthStart.getMonth();
            return (
              <button
                key={key}
                className={`calendar-cell ${inMonth ? '' : 'off-month'} ${key === day ? 'focused' : ''}`}
                onClick={() => {
                  onPickDay(key);
                }}
              >
                <strong>{d.getDate()}</strong>
                {(counts.get(key) ?? 0) > 0 && <small>{counts.get(key)} evento(s)</small>}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

type ListProps = {
  items: Item[];
  grouped: [string, Item[]][];
  canWrite: boolean;
  onRefresh: () => void;
  onEdit: (item: Item) => void;
};

export function AgendaListSection({ items, grouped, canWrite, onRefresh, onEdit }: ListProps) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Compromissos do período</h2>
          <p>{items.length} registro(s) entre eventos, tarefas e feriados.</p>
        </div>
        <button className="ghost" onClick={() => onRefresh()}>
          Atualizar
        </button>
      </div>
      {grouped.length === 0 ? (
        <p className="muted">Sem compromissos ou prazos neste período.</p>
      ) : (
        <div className="agenda-list">
          {grouped.map(([date, list]) => (
            <div className="agenda-day" key={date}>
              <h3>
                {new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR', {
                  weekday: 'long',
                  day: '2-digit',
                  month: 'long',
                })}
              </h3>
              {list.map((item) => (
                <div className="agenda-row" key={`${item.kind}-${item.id}`}>
                  <span className={`agenda-tag agenda-${item.kind.toLowerCase()}`}>
                    {item.kind === 'TASK'
                      ? 'Tarefa'
                      : item.kind === 'HOLIDAY'
                        ? 'Feriado'
                        : item.kind === 'DEADLINE'
                          ? 'Prazo fatal aprovado'
                          : types[item.type ?? 'OTHER']}
                  </span>
                  <span className="agenda-row-content">
                    <strong>{item.kind === 'HOLIDAY' ? item.name : item.title}</strong>
                    <small>
                      {item.kind !== 'HOLIDAY' && item.kind !== 'DEADLINE'
                        ? new Date(item.at).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Dia inteiro'}{' '}
                      · {item.responsible?.name || item.assignedTo?.name || item.location || ''}
                    </small>
                  </span>
                  <span className="actions">
                    {item.process && <Link to={`/processes/${item.process.id}`}>Processo</Link>}
                    {item.kind === 'TASK' && <Link to="/tasks">Tarefa</Link>}
                    {item.kind === 'DEADLINE' && <Link to="/deadlines">Prazo</Link>}
                    {item.kind === 'EVENT' && canWrite && (
                      <button className="ghost" onClick={() => onEdit(item)}>
                        Editar
                      </button>
                    )}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
