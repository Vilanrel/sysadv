import type { NavGroup } from './icons';

/** Grupos de navegação do shell, separados do AppShell (R3). */

export function buildNavGroups(has: (permission: string) => boolean): NavGroup[] {
  return [
    {
      heading: 'Visão geral',
      items: [
        { href: '/', label: 'Dashboard', icon: 'overview', allowed: true },
        { href: '/onboarding', label: 'Primeiros passos', icon: 'overview', allowed: true },
      ],
    },
    {
      heading: 'Operação jurídica',
      items: [
        { href: '/intakes', label: 'Atendimentos', icon: 'intakes', allowed: has('intake.read') },
        {
          href: '/crm',
          label: 'CRM · Oportunidades',
          icon: 'intakes',
          allowed: has('intake.read'),
        },
        { href: '/diligences', label: 'Diligências', icon: 'tasks', allowed: has('task.read') },
        { href: '/workflows', label: 'Automações', icon: 'tasks', allowed: has('settings.read') },
        {
          href: '/notifications',
          label: 'Notificações',
          icon: 'tasks',
          allowed: has('task.read'),
        },
        {
          href: '/asset-research',
          label: 'Pesquisa patrimonial',
          icon: 'processes',
          allowed: has('process.read'),
        },
        {
          href: '/commercial-plans',
          label: 'Planos e módulos',
          icon: 'admin',
          allowed: has('settings.read'),
        },
        {
          href: '/people',
          label: 'Clientes e pessoas',
          icon: 'people',
          allowed: has('person.read'),
        },
        {
          href: '/processes',
          label: 'Processos',
          icon: 'processes',
          allowed: has('process.read'),
        },
        { href: '/tasks', label: 'Tarefas', icon: 'tasks', allowed: has('task.read') },
        { href: '/kanban', label: 'Kanban', icon: 'kanban', allowed: has('task.read') },
        { href: '/agenda', label: 'Agenda', icon: 'agenda', allowed: has('calendar.read') },
        {
          href: '/deadlines',
          label: 'Gerenciador de prazos',
          icon: 'deadlines',
          allowed: has('calendar.read'),
        },
        {
          href: '/publications',
          label: 'Publicações',
          icon: 'publications',
          allowed: has('publication.read'),
        },
      ],
    },
    {
      heading: 'Gestão do escritório',
      items: [
        { href: '/finance', label: 'Financeiro', icon: 'finance', allowed: has('finance.read') },
        {
          href: '/agreements',
          label: 'Contratos de honorários',
          icon: 'agreements',
          allowed: has('contract.read'),
        },
        {
          href: '/timesheets',
          label: 'Timesheet',
          icon: 'timesheets',
          allowed: has('timesheet.read'),
        },
        { href: '/reports', label: 'Relatórios', icon: 'reports', allowed: has('report.read') },
      ],
    },
    {
      heading: 'Conteúdo e cálculos',
      items: [
        { href: '/documents', label: 'Documentos', icon: 'documents', allowed: true },
        {
          href: '/templates',
          label: 'Modelos jurídicos',
          icon: 'templates',
          allowed: has('document.template.read'),
        },
        {
          href: '/legal-ai',
          label: 'Assistente jurídico IA',
          icon: 'templates',
          allowed: has('document.generate'),
        },
        { href: '/calculations', label: 'Cálculos', icon: 'calculations', allowed: true },
      ],
    },
    {
      heading: 'Integrações e administração',
      items: [
        {
          href: '/sources',
          label: 'Fontes de dados',
          icon: 'sources',
          allowed: has('source.manage'),
        },
        {
          href: '/integrations',
          label: 'Integrações judiciais',
          icon: 'integrations',
          allowed: has('publication.read'),
        },
        {
          href: '/admin',
          label: 'Administração',
          icon: 'admin',
          allowed: has('user.manage') || has('settings.read'),
        },
        {
          href: '/settings',
          label: 'Configurações',
          icon: 'settings',
          allowed: has('settings.read'),
        },
        { href: '/audit', label: 'Auditoria', icon: 'audit', allowed: has('audit.read') },
        { href: '/users', label: 'Usuários', icon: 'users', allowed: has('user.manage') },
      ],
    },
  ];
}
