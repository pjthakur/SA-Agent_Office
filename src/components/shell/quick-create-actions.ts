import {
  BookOpen,
  FolderPlus,
  ListTodo,
  Network,
  UserRoundPlus,
  type LucideIcon,
} from "lucide-react";
import type { WorkspaceForm } from "@/lib/workspace-search";

/** These shortcuts open the existing forms; they never submit a record. */
export const quickCreateActions: readonly {
  form: WorkspaceForm;
  label: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    form: "task",
    label: "Create assignment",
    description: "Give work to an employee or team",
    icon: ListTodo,
  },
  {
    form: "project",
    label: "New project",
    description: "Set an objective and organize the work",
    icon: FolderPlus,
  },
  {
    form: "hire",
    label: "Hire employees",
    description: "Provision people from approved roles",
    icon: UserRoundPlus,
  },
  {
    form: "department",
    label: "New department",
    description: "Create a home for a team",
    icon: Network,
  },
  {
    form: "knowledge",
    label: "Add company knowledge",
    description: "Save guidance for future assignments",
    icon: BookOpen,
  },
];
