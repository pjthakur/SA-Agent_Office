"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { action, useCompany, type Perform } from "@/lib/client";
import { observeWorkspaceUpdates } from "@/lib/client-observer";
import { canAssignWork } from "@/lib/assignment-matching";
import { currentWork } from "@/lib/finished-work";
import { useArrival } from "@/lib/use-arrival";
import {
  recordHref,
  recordIdFromPath,
  type WorkspaceForm,
} from "@/lib/workspace-search";
import { Button } from "@/components/ui/button";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Spinner } from "@/components/ui/spinner";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { BrandWordmark } from "./brand-mark";
import { EmptyState } from "./common/layout";
import Login from "./login";
import AppSidebar from "./shell/app-sidebar";
import { useAppearance } from "./shell/appearance";
import TopBar from "./shell/top-bar";
import { approvalsPage, searchPages, sectionAliases } from "./shell/navigation";
import { StopNotice } from "./operations/emergency-stop";
import WorkspaceSearch from "./workspace-search";
import Overview from "./dashboard/company-overview";
import OfficeWorkspace from "./office/office-workspace";
import Workforce from "./people/workforce";
import EmployeeProfile from "./people/employee-profile";
import Organization from "./people/organization";
import Projects from "./projects/projects";
import TaskBoard from "./tasks/task-board";
import Workflows from "./workflows/workflows";
import QualityCenter from "./quality/quality-center";
import Deliverables from "./deliverables/deliverables";
import DeliverableDetail from "./deliverables/deliverable-detail";
import RunArchive from "./archive/run-archive";
import Knowledge from "./company/knowledge";
import CooPortal from "./company/coo-portal";
import ModelIntelligence from "./company/model-intelligence";
import CompanySettings from "./company/company-settings";
import CompanyForm from "./forms/company-form";
import { ConfirmHost } from "./common/confirm";

const OperationsConsole = dynamic(
  () => import("./console/operations-console"),
  {
    loading: () => (
      <p className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
        <Spinner /> Opening the console
      </p>
    ),
  },
);

/** Screens that keep their long lists inside the window on a desktop. */
const fittedSections = new Set([
  "/console",
  "/archive",
  "/tasks",
  "/workflows",
  "/reviews",
  "/deliverables",
]);

export default function Headquarters() {
  const { data, health, authenticated, error, refresh, checkHealth } =
    useCompany();
  const path = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const [form, setForm] = useState<WorkspaceForm | null>(null);
  const [assignmentProject, setAssignmentProject] = useState<string>();
  const [searchOpen, setSearchOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const appearance = useAppearance();
  const [loginError, setLoginError] = useState("");
  // Finished work leaves the screens about today. Its records stay in `data`.
  const current = useMemo(() => data && currentWork(data), [data]);

  const section = sectionAliases[path] ?? "/" + (path.split("/")[1] || "");
  const activePage = searchPages.find((item) => item.href === section);
  const artifactId = recordIdFromPath(path, "deliverables");
  const deliverable = artifactId
    ? data?.artifacts.find((item) => item.id === artifactId)
    : undefined;
  const person = data?.employees.find(
    (employee) => recordHref("person", employee.id) === path,
  );
  const focused = path === "/console" && params.get("focus") === "1";
  const fitted = fittedSections.has(section) && !artifactId;
  const page =
    person?.name ??
    deliverable?.title ??
    activePage?.label ??
    "Page unavailable";

  useEffect(() => {
    document.title = authenticated
      ? `${page} | scalableAnnotations`
      : "scalableAnnotations operations";
  }, [authenticated, page]);

  useArrival(path);
  useEffect(() => {
    setForm(null);
    setAssignmentProject(undefined);
  }, [path]);

  const notify = useCallback((text: string) => toast(text), []);
  const perform = useCallback<Perform>(async (type, payload) => {
    setBusy(true);
    try {
      const result = await action(type, payload);
      toast.success(
        (payload as { emergencyStop?: boolean } | undefined)?.emergencyStop
          ? "Stop recorded"
          : "Changes saved",
      );
      return result;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Operation failed");
      throw e;
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    try {
      setSidebarOpen(localStorage.getItem("sa-compact-navigation") !== "true");
    } catch {
      // Storage is optional in private browsing.
    }
  }, [refresh]);
  useEffect(() => {
    if (!authenticated) return;
    void checkHealth();
    return observeWorkspaceUpdates(useCompany.getState());
  }, [authenticated, refresh, checkHealth]);
  useEffect(() => {
    const openSearch = (event: KeyboardEvent) => {
      if (
        !authenticated ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "k"
      )
        return;
      event.preventDefault();
      const blocked = document.querySelector(
        ':is([role="dialog"], [role="alertdialog"], [role="menu"])[data-state="open"]:not([data-mobile="true"])',
      );
      if (event.repeat || (!searchOpen && blocked)) return;
      setSearchOpen((open) => !open);
    };
    window.addEventListener("keydown", openSearch);
    return () => window.removeEventListener("keydown", openSearch);
  }, [authenticated, searchOpen]);

  if (authenticated === false)
    return (
      <Login
        appearance={appearance}
        busy={busy}
        error={loginError}
        onSubmit={async (code) => {
          setBusy(true);
          setLoginError("");
          try {
            await action("login", code);
            await refresh();
          } catch (e) {
            setLoginError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    );
  if (!data || !current)
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-5 text-center text-sm text-muted-foreground">
        <BrandWordmark />
        {error ? (
          <>
            <p role="alert">{error}</p>
            <Button variant="outline" onClick={() => void refresh()}>
              Try again
            </Button>
          </>
        ) : (
          <p className="flex items-center gap-2">
            <Spinner /> Loading your workspace
          </p>
        )}
      </main>
    );

  const pending = data.approvals.filter(
    (approval) => approval.status === "pending",
  ).length;
  const counts: Record<string, number> = {
    "/employees": data.employees.filter(
      (employee) =>
        employee.kind === "claude" && employee.status !== "archived",
    ).length,
    "/reviews": pending,
  };
  const openPerson = (id: string) => router.push(recordHref("person", id));

  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider
        className="isolate"
        open={sidebarOpen}
        onOpenChange={(open) => {
          try {
            localStorage.setItem("sa-compact-navigation", String(!open));
          } catch {
            /* Keep navigation usable without storage. */
          }
          setSidebarOpen(open);
        }}
      >
        <div className="workspace-atmosphere" aria-hidden="true" />
        <a
          href="#workspace-content"
          onClick={(event) => {
            // A plain hash adds a history entry that the router does not know.
            event.preventDefault();
            document.getElementById("workspace-content")?.focus();
          }}
          className="fixed top-2 left-3 z-100 -translate-y-16 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground focus:translate-y-0"
        >
          Skip to content
        </a>
        {!focused && (
          <AppSidebar
            section={section}
            counts={counts}
            appearance={appearance}
          />
        )}
        <div
          className={cn(
            "flex min-h-dvh min-w-0 flex-1 flex-col",
            fitted && "fit:h-dvh fit:overflow-hidden",
          )}
        >
          {!focused && (
            <TopBar
              appearance={appearance}
              workerOnline={data.workerOnline === true}
              pending={pending}
              onSearch={() => setSearchOpen(true)}
              onApprovals={() => router.push(approvalsPage.href)}
              onCreate={() => setForm("task")}
              onQuickCreate={setForm}
            />
          )}
          {error && (
            <p
              role="status"
              className="border-b bg-warning-muted px-gutter py-2 text-sm wrap-anywhere text-warning"
            >
              {error}. Reconnecting to your local workspace.
            </p>
          )}
          <StopNotice data={data} perform={perform} />
          <main
            id="workspace-content"
            tabIndex={-1}
            className={cn(
              "flex w-full min-w-0 flex-1 flex-col focus:outline-none",
              section !== "/console" && "px-gutter py-5",
              fitted
                ? "fit:min-h-0 fit:overflow-y-auto"
                : "mx-auto max-w-400 4xl:max-w-[225rem]",
            )}
          >
            {person ? (
              <EmployeeProfile
                key={person.id}
                employee={person}
                data={data}
                perform={perform}
                onTask={() => setForm("task")}
              />
            ) : path === "/" ? (
              <Overview
                data={current}
                records={data}
                onSelect={openPerson}
                onCreate={setForm}
              />
            ) : path === "/console" ? (
              <OperationsConsole
                data={data}
                perform={perform}
                focused={focused}
              />
            ) : section === "/archive" ? (
              <RunArchive data={data} perform={perform} />
            ) : section === "/office" ? (
              <OfficeWorkspace
                data={current}
                editing={path === "/office/editor"}
                onOpenProfile={openPerson}
                onMove={(id, x, y) =>
                  void perform("employee.update", {
                    id,
                    workstation: { x, y },
                  }).catch(() => {})
                }
              />
            ) : path === "/employees" || path === "/employees/new" ? (
              <Workforce data={data} onHire={() => setForm("hire")} />
            ) : section === "/organization" ? (
              <Organization
                data={data}
                perform={perform}
                onCreate={() => setForm("department")}
              />
            ) : section === "/projects" ? (
              <Projects
                data={data}
                onCreate={() => setForm("project")}
                onTask={(projectId) => {
                  setAssignmentProject(projectId);
                  setForm("task");
                }}
              />
            ) : section === "/tasks" ? (
              <TaskBoard
                data={data}
                current={current}
                onCreate={() => setForm("task")}
                perform={perform}
              />
            ) : section === "/workflows" ? (
              <Workflows data={data} perform={perform} />
            ) : section === "/reviews" ? (
              <QualityCenter data={current} />
            ) : deliverable ? (
              <DeliverableDetail
                key={deliverable.id}
                data={data}
                artifact={deliverable}
              />
            ) : path === "/deliverables" ? (
              <Deliverables data={data} />
            ) : path === "/knowledge" ? (
              <Knowledge data={data} onCreate={() => setForm("knowledge")} />
            ) : path === "/coo" ? (
              <CooPortal data={data} notify={notify} />
            ) : section === "/intelligence" ? (
              <ModelIntelligence data={data} perform={perform} />
            ) : path === "/settings" ? (
              <CompanySettings
                data={data}
                health={health}
                refreshHealth={checkHealth}
                perform={perform}
                appearance={appearance}
              />
            ) : (
              <EmptyState
                icon={Search}
                title="Page unavailable"
                description="This address does not match a workspace page."
              >
                <Button asChild variant="outline">
                  <Link href={activePage?.href ?? "/"}>
                    Back to {activePage?.label.toLowerCase() ?? "overview"}
                  </Link>
                </Button>
              </EmptyState>
            )}
          </main>
        </div>
        {form && (
          <CompanyForm
            kind={form}
            employeeId={person && canAssignWork(person) ? person.id : undefined}
            projectId={
              assignmentProject ??
              recordIdFromPath(path, "projects") ??
              undefined
            }
            data={data}
            onClose={() => {
              setForm(null);
              setAssignmentProject(undefined);
            }}
            perform={perform}
          />
        )}
        <WorkspaceSearch
          open={searchOpen}
          onOpenChange={setSearchOpen}
          data={data}
          pages={searchPages}
          onCreate={setForm}
        />
        <ConfirmHost />
      </SidebarProvider>
      {/* Outside the workspace layer, so both show above an open dialog. */}
      <Toaster position="top-center" theme={appearance.theme} />
      {busy && (
        <div className="fixed inset-x-0 top-0 z-100 h-0.5 animate-saving bg-ring" />
      )}
    </TooltipProvider>
  );
}
