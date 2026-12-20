import type { ReactNode } from 'react';

/** Ícones e tipos de navegação do shell, extraídos do componente (R3). */

export type IconName =
  | 'sun'
  | 'moon'
  | 'overview'
  | 'processes'
  | 'people'
  | 'tasks'
  | 'kanban'
  | 'agenda'
  | 'deadlines'
  | 'publications'
  | 'documents'
  | 'templates'
  | 'calculations'
  | 'sources'
  | 'integrations'
  | 'audit'
  | 'users'
  | 'intakes'
  | 'finance'
  | 'agreements'
  | 'timesheets'
  | 'reports'
  | 'admin'
  | 'settings'
  | 'menu'
  | 'chevrons'
  | 'search'
  | 'logout'
  | 'close'
  | 'arrow';
export type NavItem = { href: string; label: string; icon: IconName; allowed: boolean };
export type NavGroup = { heading: string; items: NavItem[] };

export function Glyph({ name, size = 19 }: { name: IconName; size?: number }) {
  const elements: Record<IconName, ReactNode> = {
    overview: (
      <>
        <rect x="3" y="3" width="7" height="9" rx="1" />
        <rect x="14" y="3" width="7" height="5" rx="1" />
        <rect x="14" y="12" width="7" height="9" rx="1" />
        <rect x="3" y="16" width="7" height="5" rx="1" />
      </>
    ),
    processes: (
      <>
        <path d="M8 3h9l4 4v14H3V3h5Z" />
        <path d="M17 3v5h4M7 12h10M7 16h10" />
      </>
    ),
    people: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 5" />
      </>
    ),
    tasks: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    kanban: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M9 4v16M15 4v16M5 8h2M11 8h2M17 8h2" />
      </>
    ),
    agenda: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M7 3v4M17 3v4M3 10h18M8 14h3M8 18h3" />
      </>
    ),
    deadlines: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M8 9h8M8 13h5M8 17h8" />
      </>
    ),
    publications: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5M3 6v12" />
      </>
    ),
    documents: (
      <>
        <path d="M7 3h8l5 5v13H7zM15 3v5h5M10 13h7M10 17h7" />
        <path d="M4 7H3v14" />
      </>
    ),
    templates: (
      <>
        <path d="M6 3h12a2 2 0 0 1 2 2v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2Z" />
        <path d="M8 9h8M8 13h8M8 17h4" />
      </>
    ),
    calculations: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <rect x="8" y="6" width="8" height="4" rx="1" />
        <path d="M8 14h2M14 14h2M8 18h2M14 18h2" />
      </>
    ),
    sources: (
      <>
        <ellipse cx="12" cy="5" rx="8" ry="3" />
        <path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" />
      </>
    ),
    integrations: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="2" />
        <rect x="14" y="14" width="7" height="7" rx="2" />
        <path d="M10 6h4a4 4 0 0 1 4 4v4M14 18h-4a4 4 0 0 1-4-4v-4" />
      </>
    ),
    audit: (
      <>
        <path d="M12 3 4 7v6c0 5 3.4 7.6 8 9 4.6-1.4 8-4 8-9V7z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    users: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20v-2a6 6 0 0 1 12 0v2M18 8v6M15 11h6" />
      </>
    ),
    intakes: (
      <>
        <path d="M4 5h16M4 10h16M4 15h10M4 20h8" />
        <circle cx="18" cy="17" r="3" />
      </>
    ),
    finance: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M15 9c-1-2-6-2-6 1 0 3 6 1 6 5 0 3-5 3-7 1M12 5v14" />
      </>
    ),
    agreements: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </>
    ),
    timesheets: (
      <>
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v5l3 2M9 2h6" />
      </>
    ),
    reports: (
      <>
        <path d="M5 20V10M10 20V5M15 20v-8M20 20V3" />
      </>
    ),
    admin: (
      <>
        <path d="M4 6h16M4 12h16M4 18h16" />
        <circle cx="9" cy="6" r="2" />
        <circle cx="16" cy="12" r="2" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3" />
      </>
    ),
    menu: <path d="M4 6h16M4 12h16M4 18h16" />,
    chevrons: <path d="m13 7-5 5 5 5m5-10-5 5 5 5" />,
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m16 16 5 5" />
      </>
    ),
    logout: (
      <>
        <path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M14 8l4 4-4 4M18 12H9" />
      </>
    ),
    close: <path d="M5 5l14 14M19 5 5 19" />,
    arrow: <path d="m5 12 14 0m-6-6 6 6-6 6" />,
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </>
    ),
    moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />,
  };
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {elements[name]}
    </svg>
  );
}

/**
 * Adds visible field names to stacked tables (mobile). Rows already labelled with the
 * same header set are skipped, so a re-render of a 200-row table no longer rewrites
 * every cell; only new or changed rows are touched.
 */
