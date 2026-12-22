import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useFeedback } from '../../components/feedback';
import { Link } from 'react-router-dom';
import { apiFetch } from '../auth/api';
import { useAuth } from '../auth/AuthProvider';
import {
  Rule,
  Preview,
  Deadline,
  Alert,
  Process,
  HolidayScope,
  Holiday,
  Suspension,
  CalendarCoverage,
  holidayScopeLabels,
  jsonRequest,
  holidaySource,
  PublicationReference,
  Form,
  defaultForm,
  display,
  labels,
  explain,
  errorText,
  encodeBody,
} from './deadlines-model';
import { deadlinePreviewSchema } from '@sysadv/contracts';
import { DeadlineAlertsSection } from './DeadlineAlertsSection';
import { DeadlineCoverageSection } from './DeadlineCoverageSection';
import { DeadlineSuspensionsSection } from './DeadlineSuspensionsSection';
import { DeadlineHolidaysSection } from './DeadlineHolidaysSection';
import { DeadlineRulesSection } from './DeadlineRulesSection';
import { DeadlineCasesSection } from './DeadlineCasesSection';
import { DeadlinePreviewSection } from './DeadlinePreviewSection';
import { DeadlineCalculateSection } from './DeadlineCalculateSection';

export function DeadlinesPage() {
  const fb = useFeedback();
  const { has } = useAuth();
  const [tab, setTab] = useState<'calculate' | 'cases' | 'rules' | 'alerts'>('calculate');
  const [rules, setRules] = useState<Rule[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [caseStatus, setCaseStatus] = useState('');
  const [cases, setCases] = useState<Deadline[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [form, setForm] = useState<Form>(defaultForm);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [holidayYear, setHolidayYear] = useState(new Date().getFullYear());
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [suspensionYear, setSuspensionYear] = useState(new Date().getFullYear());
  const [suspensions, setSuspensions] = useState<Suspension[]>([]);
  const [calendarCoverages, setCalendarCoverages] = useState<CalendarCoverage[]>([]);
  const [suspensionForm, setSuspensionForm] = useState({
    tribunalCode: 'TJSP',
    state: 'SP',
    city: '',
    from: '',
    to: '',
    reason: '',
    sourceUrl: '',
    evidence: '',
  });
  const [holidayForm, setHolidayForm] = useState({
    scope: 'CITY' as HolidayScope,
    name: '',
    date: '',
    tribunalCode: 'TJSP',
    state: 'SP',
    city: '',
    sourceUrl: '',
    evidence: '',
  });
  const [publicationReferences, setPublicationReferences] = useState<PublicationReference[]>([]);
  const [publicationLoading, setPublicationLoading] = useState(false);
  const [publicationError, setPublicationError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const selected = useMemo(
    () =>
      rules.find((r) => r.code === form.ruleCode && r.approved) ||
      rules.find((r) => r.code === form.ruleCode),
    [rules, form.ruleCode],
  );
  const reload = useCallback(async () => {
    const requests = [
      jsonRequest('/deadlines/rules'),
      jsonRequest('/deadlines' + (caseStatus ? '?status=' + caseStatus : '')),
      jsonRequest('/deadlines/alerts'),
      has('process.read') ? jsonRequest('/processes') : Promise.resolve([]),
      jsonRequest('/deadlines/holidays?year=' + holidayYear),
      jsonRequest('/deadlines/suspensions?year=' + suspensionYear),
      jsonRequest('/deadlines/calendar-coverage'),
    ];
    const [r, d, a, p, h, susp, calendar] = await Promise.all(requests);
    setRules(r.rules ?? []);
    setCases(d.items ?? []);
    setAlerts(a.items ?? []);
    setProcesses(Array.isArray(p) ? p : Array.isArray(p.items) ? p.items : []);
    setHolidays(h.items ?? []);
    setSuspensions(susp.items ?? []);
    setCalendarCoverages(calendar.items ?? []);
  }, [has, holidayYear, suspensionYear, caseStatus]);
  useEffect(() => {
    void reload().catch((e) =>
      setError(e instanceof Error ? e.message : 'Não foi possível carregar os prazos.'),
    );
  }, [reload]);
  useEffect(() => {
    let active = true;
    setPublicationReferences([]);
    setPublicationError('');
    if (!form.processId || !has('publication.read')) {
      setPublicationLoading(false);
      return;
    }
    setPublicationLoading(true);
    void jsonRequest('/deadlines/publications?processId=' + encodeURIComponent(form.processId))
      .then((data) => {
        if (active) setPublicationReferences(Array.isArray(data.items) ? data.items : []);
      })
      .catch((e) => {
        if (active)
          setPublicationError(e instanceof Error ? e.message : 'Falha ao consultar publicações.');
      })
      .finally(() => {
        if (active) setPublicationLoading(false);
      });
    return () => {
      active = false;
    };
  }, [form.processId, has]);
  const update = (key: keyof Form, value: string | number | boolean) => {
    setForm((v) => ({ ...v, [key]: value }));
    setPreview(null);
    setError('');
  };
  const payload = () => ({
    ruleCode: form.ruleCode,
    processId: form.processId || null,
    anchorDate: form.anchorDate,
    anchorEvidence: form.anchorEvidence,
    tribunalCode: form.tribunalCode,
    state: form.state,
    city: form.city,
    fileFormat: form.fileFormat,
    doubleBasis: form.doubleBasis,
    natureConfirmation: form.natureConfirmation,
    natureAcknowledged: form.natureAcknowledged,
    doubleJustification: form.doubleJustification || undefined,
    fixedDueAt: form.fixedDueAt ? `${form.fixedDueAt}:00${form.fixedOffset}` : undefined,
    internalBusinessDays: form.internalBusinessDays,
  });
  async function perform(task: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await task();
      setNotice(success);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha na operação.');
    } finally {
      setBusy(false);
    }
  }
  const calculate = (e: FormEvent) => {
    e.preventDefault();
    void perform(async () => {
      const out = await jsonRequest('/deadlines/preview', 'POST', payload());
      setPreview(deadlinePreviewSchema.parse(out.preview));
    }, 'Prévia gerada. Confira todos os avisos antes de salvar.');
  };
  const store = () =>
    void perform(async () => {
      await jsonRequest('/deadlines', 'POST', payload());
      setTab('cases');
      setPreview(null);
    }, 'Rascunho salvo. Outra pessoa com permissão de gestão deve aprovar.');
  const recalculate = (item: Deadline) =>
    void perform(
      () => jsonRequest(`/deadlines/${item.id}/recalculate`, 'POST'),
      'Recálculo registrado. Outra pessoa deve revisar as datas antes da retomada dos alertas.',
    );
  const approve = async (item: Deadline) => {
    const text = await fb.prompt({
      title: `Validação jurídica — ${item.ruleCode}. Informe a evidência revisada (mínimo 12 caracteres).`,
      input: { label: 'Texto', required: true },
    });
    if (!text) return;
    void perform(
      () => jsonRequest(`/deadlines/${item.id}/approve`, 'POST', { reviewNotes: text }),
      'Prazo validado; alertas internos registrados.',
    );
  };
  const cancel = async (item: Deadline) => {
    const text = await fb.prompt({
      title: 'Motivo do cancelamento (mínimo 12 caracteres):',
      input: { label: 'Texto', required: true },
    });
    if (!text) return;
    void perform(
      () => jsonRequest(`/deadlines/${item.id}/cancel`, 'POST', { reason: text }),
      'Prazo cancelado; histórico preservado.',
    );
  };
  const approveRule = async (rule: Rule) => {
    if (
      !rule.id ||
      !(await fb.confirm({
        title: `Homologar versão ${rule.version} de ${rule.code}?`,
        tone: 'danger',
      }))
    )
      return;
    void perform(
      () => jsonRequest(`/deadlines/rules/${rule.id}/approve`, 'POST'),
      'Regra aprovada para uso no escritório.',
    );
  };
  const acknowledge = (id: string) =>
    void perform(
      () => jsonRequest(`/deadlines/alerts/${id}/ack`, 'POST'),
      'Alerta marcado como lido.',
    );
  const addHoliday = (e: FormEvent) => {
    e.preventDefault();
    const scope = holidayForm.scope;
    const body = {
      scope,
      name: holidayForm.name,
      date: holidayForm.date,
      sourceUrl: holidayForm.sourceUrl,
      evidence: holidayForm.evidence,
      ...(scope !== 'NATIONAL' ? { state: holidayForm.state } : {}),
      ...(scope === 'TRIBUNAL' || scope === 'CITY'
        ? { tribunalCode: holidayForm.tribunalCode }
        : {}),
      ...(scope === 'CITY' ? { city: holidayForm.city } : {}),
    };
    const entryYear = Number(holidayForm.date.slice(0, 4));
    void perform(async () => {
      await jsonRequest('/deadlines/holidays', 'POST', body);
      setHolidayForm((v) => ({ ...v, name: '', date: '', sourceUrl: '', evidence: '' }));
      if (entryYear >= 2000 && entryYear <= 2100) setHolidayYear(entryYear);
    }, 'Feriado cadastrado com fonte documental. Confira a cobertura anual antes de aprovar prazos.');
  };
  const registerSuspension = (e: FormEvent) => {
    e.preventDefault();
    const entryYear = Number(suspensionForm.from.slice(0, 4));
    void perform(async () => {
      await jsonRequest('/deadlines/suspensions', 'POST', suspensionForm);
      setSuspensionForm((v) => ({
        ...v,
        from: '',
        to: '',
        reason: '',
        sourceUrl: '',
        evidence: '',
      }));
      if (entryYear >= 2000 && entryYear <= 2100) setSuspensionYear(entryYear);
    }, 'Suspensão registrada. A validação do calendário correspondente precisará ser refeita.');
  };
  const revokeSuspension = async (item: Suspension) => {
    const reason = await fb.prompt({
      title: 'Revogar suspensão de expediente',
      input: { label: 'Motivo documentado (mínimo 12 caracteres)', required: true },
    });
    if (!reason) return;
    void perform(
      () =>
        jsonRequest('/deadlines/suspensions/' + encodeURIComponent(item.id) + '/revoke', 'POST', {
          reason,
        }),
      'Suspensão revogada com auditoria. Os prazos afetados exigem nova revisão.',
    );
  };
  const deactivateHoliday = async (item: Holiday) => {
    const reason = await fb.prompt({
      title: 'Desativar feriado ' + item.name + '? Informe o motivo com pelo menos 12 caracteres.',
      input: { label: 'Motivo da correção', required: true },
    });
    if (!reason) return;
    void perform(
      () =>
        jsonRequest(`/deadlines/holidays/${encodeURIComponent(item.id)}/deactivate`, 'POST', {
          reason,
        }),
      'Feriado desativado, mantendo o histórico de auditoria. Pré-calculos existentes deverão ser revistos.',
    );
  };
  return (
    <div className="deadline-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Gestão jurídica · motor de contagem versionado</span>
          <h1>Gerenciador de prazos</h1>
          <p>Contagem por matéria, datas jurídicas auditáveis e revisão antes da confirmação.</p>
        </div>
        <span className="deadline-safety">Prévia não substitui conferência profissional</span>
      </div>
      <div className="deadline-nav" role="tablist" aria-label="Gerenciamento de prazos">
        {(
          [
            ['calculate', 'Calcular prazo'],
            ['cases', 'Prazos do escritório'],
            ['rules', 'Regras e calendários'],
            ['alerts', `Alertas (${alerts.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            className={tab === key ? 'active' : ''}
            role="tab"
            aria-selected={tab === key}
            onClick={() => {
              setTab(key);
              setError('');
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <div role="alert" className="alert">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="notice-success">
          {notice}
        </div>
      )}
      {tab === 'calculate' && (
        <DeadlineCalculateSection
          form={form}
          setForm={setForm}
          update={update}
          rules={rules}
          selected={selected}
          processes={processes}
          preview={preview}
          setPreview={setPreview}
          display={display}
          busy={busy}
          canWrite={has('calendar.write')}
          canReadPublications={has('publication.read')}
          publicationReferences={publicationReferences}
          publicationLoading={publicationLoading}
          publicationError={publicationError}
          onCalculate={calculate}
          onStore={store}
        />
      )}
      {tab === 'cases' && (
        <DeadlineCasesSection
          cases={cases}
          caseStatus={caseStatus}
          onCaseStatusChange={setCaseStatus}
          labels={labels}
          display={display}
          canWrite={has('calendar.write')}
          canManage={has('calendar.manage')}
          busy={busy}
          onReload={() => void reload()}
          onRecalculate={recalculate}
          onApprove={(item) => void approve(item)}
          onCancel={(item) => void cancel(item)}
        />
      )}
      {tab === 'rules' && (
        <>
          <DeadlineRulesSection
            rules={rules}
            labels={labels}
            canManage={has('calendar.manage')}
            busy={busy}
            onCreate={(ruleForm) =>
              void perform(
                () => jsonRequest('/deadlines/rules', 'POST', ruleForm),
                'Versão da regra criada. Ela precisa ser aprovada antes de uso.',
              )
            }
            onApprove={(rule) => void approveRule(rule)}
          />
          <DeadlineHolidaysSection
            holidays={holidays}
            holidayYear={holidayYear}
            onHolidayYearChange={setHolidayYear}
            holidayForm={holidayForm}
            setHolidayForm={setHolidayForm}
            display={display}
            canManage={has('calendar.manage')}
            busy={busy}
            onRegister={addHoliday}
            onDeactivate={(item) => void deactivateHoliday(item)}
          />
          <DeadlineSuspensionsSection
            suspensions={suspensions}
            suspensionYear={suspensionYear}
            onSuspensionYearChange={setSuspensionYear}
            suspensionForm={suspensionForm}
            setSuspensionForm={setSuspensionForm}
            display={display}
            canManage={has('calendar.manage')}
            busy={busy}
            onRegister={registerSuspension}
            onRevoke={(item) => void revokeSuspension(item)}
          />
          <DeadlineCoverageSection
            calendarCoverages={calendarCoverages}
            display={display}
            canManage={has('calendar.manage')}
            busy={busy}
            onRegister={(coverage, resetAcknowledgement) =>
              void perform(async () => {
                await jsonRequest('/deadlines/calendar-coverage', 'POST', coverage);
                resetAcknowledgement();
              }, 'Cobertura conferida e registrada. Alterações posteriores exigirão nova verificação.')
            }
          />
        </>
      )}
      {tab === 'alerts' && (
        <DeadlineAlertsSection
          alerts={alerts}
          labels={labels}
          display={display}
          canWrite={has('calendar.write')}
          busy={busy}
          onReload={() => void reload()}
          onAcknowledge={(id) => void acknowledge(id)}
        />
      )}
    </div>
  );
}
