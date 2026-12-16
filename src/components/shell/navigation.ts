import {
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CircleUserRound,
  FolderOpen,
  Gauge,
  LayoutDashboard,
  LayoutGrid,
  LibraryBig,
  ListTodo,
  Network,
  PanelsTopLeft,
  Settings2,
  ShieldCheck,
  Users,
  Workflow,
} from "lucide-react";

export const navigationGroups = [
  {
    label: "Workspace",
    links: [
      { label: "Overview", href: "/", icon: LayoutDashboard },
      { label: "Operations console", href: "/console", icon: PanelsTopLeft },
      { label: "Virtual office", href: "/office", icon: LayoutGrid },
      { label: "Workforce", href: "/employees", icon: Users },
      { label: "Organization", href: "/organization", icon: Network },
    ],
  },
  {
    label: "Work",
    links: [
      { label: "Projects", href: "/projects", icon: BriefcaseBusiness },
      { label: "Task board", href: "/tasks", icon: ListTodo },
      { label: "Workflow studio", href: "/workflows", icon: Workflow },
      { label: "Quality center", href: "/reviews", icon: ShieldCheck },
      { label: "Deliverables", href: "/deliverables", icon: FolderOpen },
      { label: "Work library", href: "/archive", icon: LibraryBig },
    ],
  },
  {
    label: "Company",
    links: [
      { label: "Company knowledge", href: "/knowledge", icon: BookOpen },
      { label: "COO executive portal", href: "/coo", icon: CircleUserRound },
      { label: "Model intelligence", href: "/intelligence", icon: Gauge },
    ],
  },
];

export const settingsPage = {
  label: "Company settings",
  href: "/settings",
  icon: Settings2,
};

export const approvalsPage = {
  label: "Founder approvals",
  href: "/approvals#founder-approvals",
  icon: Bell,
};

export const searchPages = [
  ...navigationGroups.flatMap((group) => group.links),
  settingsPage,
  approvalsPage,
];

/** Older addresses that keep opening the page that now holds their content. */
export const sectionAliases: Record<string, string> = {
  "/departments": "/organization",
  "/approvals": "/reviews",
  "/runs": "/workflows",
  "/analytics": "/intelligence",
};
