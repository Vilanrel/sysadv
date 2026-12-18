-- I2: RLS como segunda camada de isolamento entre organizações.
-- Políticas por organizationId guiadas por current_setting('app.organization_id').
-- Sem FORCE e com fallback permissivo quando o contexto não está definido:
-- a aplicação atual (role owner no Neon) não quebra, e os caminhos que
-- definirem o contexto via withOrganizationContext já ficam isolados no banco.
-- Endurecimento futuro (docs/operations/RLS.md): role própria da aplicação,
-- FORCE ROW LEVEL SECURITY e remoção do fallback.

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'User',
    'Role',
    'LegalProcess',
    'Document',
    'DocumentTemplate',
    'DocumentBlock',
    'AuditEvent',
    'IntegrationRequest',
    'Calculation',
    'PjeCalcAgent',
    'DataSource',
    'OfficialPublication',
    'UserSecurityEvent',
    'Person',
    'WorkTask',
    'KanbanBoard',
    'CalendarEvent',
    'CourtHoliday',
    'JudicialConnection',
    'JudicialJob',
    'JudicialRecordVersion',
    'JudicialResearchResult',
    'JudicialInternalRead',
    'JudicialOutbox',
    'JudicialQuarantine',
    'OfficeIntake',
    'FeeAgreement',
    'FinancialEntry',
    'FinancialPayment',
    'TimeEntry',
    'OfficeSettings',
    'DeadlineRule',
    'CourtCalendarCoverage',
    'CourtSuspension',
    'DeadlineCase',
    'DeadlineAlert',
    'CrmOpportunity',
    'Diligence',
    'WorkflowRule',
    'WorkflowRun',
    'NotificationInbox',
    'AssetResearchRequest',
    'OfficeSubscription',
    'NotificationEmailDelivery',
    'CrmInteraction',
    'UserOnboardingProgress',
    'LegalCitationAttestation',
    'LegalAiSettings',
    'ProcessTag',
    'LegalProcessTag'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS org_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY org_isolation ON %I '
      'USING (current_setting(''app.organization_id'', true) IS NULL '
      'OR current_setting(''app.organization_id'', true) = '''' '
      'OR "organizationId" = current_setting(''app.organization_id'', true)) '
      'WITH CHECK (current_setting(''app.organization_id'', true) IS NULL '
      'OR current_setting(''app.organization_id'', true) = '''' '
      'OR "organizationId" = current_setting(''app.organization_id'', true))',
      t
    );
  END LOOP;
END
$$;
