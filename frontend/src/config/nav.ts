// nav.ts — registro de navegação do cockpit (enxuto: home + curadoria + docs).
import { LayoutGrid, Map, Stamp, type LucideIcon } from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** chave de badge dinâmico calculado na sidebar */
  badge?: "runs" | "decisions" | "curation";
  end?: boolean;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const NAV: NavSection[] = [
  {
    title: "Cockpit",
    items: [
      { to: "/", label: "Visão Geral", icon: LayoutGrid, end: true },
      { to: "/curation", label: "Curadoria", icon: Stamp, badge: "curation" },
      { to: "/flow", label: "Como Funciona", icon: Map },
    ],
  },
];
