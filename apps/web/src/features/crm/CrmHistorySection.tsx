import type { Dispatch, FormEvent, SetStateAction } from 'react';
import type { Interaction, Opportunity } from './crm-model';

/** Histórico de interações da oportunidade, separado da página (R3). */

type Props = {
  historyFor: Opportunity;
  interactions: Interaction[];
  canWrite: boolean;
  interactionChannel: string;
  setInteractionChannel: Dispatch<SetStateAction<string>>;
  interactionNextAt: string;
  setInteractionNextAt: Dispatch<SetStateAction<string>>;
  interactionSummary: string;
  setInteractionSummary: Dispatch<SetStateAction<string>>;
  busy: boolean;
  onClose: () => void;
  onSaveInteraction: (e: FormEvent) => void;
};

export function CrmHistorySection({
  historyFor,
  interactions,
  canWrite,
  interactionChannel,
  setInteractionChannel,
  interactionNextAt,
  setInteractionNextAt,
  interactionSummary,
  setInteractionSummary,
  busy,
  onClose,
  onSaveInteraction,
}: Props) {
  return (
    <section className="panel office-edit-panel">
      <div className="panel-head">
        <h2>Histórico · {historyFor.title}</h2>
        <button className="ghost" onClick={() => onClose()}>
          Fechar
        </button>
      </div>
      {interactions.length === 0 ? (
        <p className="muted">Nenhum contato registrado nesta oportunidade.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Canal</th>
                <th scope="col">Resumo</th>
                <th scope="col">Autor</th>
              </tr>
            </thead>
            <tbody>
              {interactions.map((x) => (
                <tr key={x.id}>
                  <td>{new Date(x.occurredAt).toLocaleString('pt-BR')}</td>
                  <td>{x.channel}</td>
                  <td>{x.summary}</td>
                  <td>{x.author.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {canWrite && (
        <form className="office-form" onSubmit={(e) => onSaveInteraction(e)}>
          <label>
            Canal
            <select
              value={interactionChannel}
              onChange={(e) => setInteractionChannel(e.target.value)}
            >
              <option value="OTHER">Outro</option>
              <option value="PHONE">Telefone</option>
              <option value="EMAIL">E-mail</option>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="IN_PERSON">Presencial</option>
              <option value="VIDEO">Vídeo</option>
            </select>
          </label>
          <label>
            Próximo contato
            <input
              type="datetime-local"
              value={interactionNextAt}
              onChange={(e) => setInteractionNextAt(e.target.value)}
            />
          </label>
          <label className="office-span-2">
            Resumo do atendimento
            <textarea
              required
              minLength={5}
              maxLength={4000}
              rows={3}
              value={interactionSummary}
              onChange={(e) => setInteractionSummary(e.target.value)}
            />
          </label>
          <div className="office-form-actions office-span-2">
            <button className="primary" type="submit" disabled={busy}>
              Registrar interação
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
