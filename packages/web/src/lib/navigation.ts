import { ArrowRightLeft, Home, Landmark, Target, type LucideIcon } from 'lucide-react';

interface SectionTab {
  to: string;
  label: string;
  /** Other paths that belong to this tab; their children are always included. */
  also?: string[];
}

export interface Section {
  label: string;
  icon: LucideIcon;
  /** The first tab is where the section opens. */
  tabs: [SectionTab, ...SectionTab[]];
}

/** The four destinations of the app. Everything else hangs from one of them or from Ajustes. */
export const SECTIONS: Section[] = [
  { label: 'Inicio', icon: Home, tabs: [{ to: '/dashboard', label: 'Inicio' }] },
  {
    label: 'Movimientos',
    icon: ArrowRightLeft,
    tabs: [
      { to: '/transactions', label: 'Lista' },
      { to: '/reports', label: 'En qué se va' },
    ],
  },
  {
    label: 'Plan',
    icon: Target,
    tabs: [
      { to: '/budgets', label: 'Presupuesto' },
      { to: '/goals', label: 'Metas' },
      { to: '/debts', label: 'Deudas' },
      { to: '/transactions/recurring', label: 'Pagos fijos', also: ['/transactions/calendar'] },
      { to: '/simulators', label: 'Simular' },
    ],
  },
  {
    label: 'Patrimonio',
    icon: Landmark,
    tabs: [
      { to: '/accounts', label: 'Cuentas' },
      { to: '/holdings', label: 'Inversiones' },
    ],
  },
];

function isUnder(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

/** The section and tab a path belongs to. The longest match wins: /transactions/recurring is Plan. */
export function findLocation(pathname: string): { section?: Section; tab?: SectionTab } {
  let best: { section?: Section; tab?: SectionTab } = {};
  let bestLength = 0;
  for (const section of SECTIONS) {
    for (const tab of section.tabs) {
      for (const base of [tab.to, ...(tab.also ?? [])]) {
        if (base.length > bestLength && isUnder(pathname, base)) {
          best = { section, tab };
          bestLength = base.length;
        }
      }
    }
  }
  return best;
}
