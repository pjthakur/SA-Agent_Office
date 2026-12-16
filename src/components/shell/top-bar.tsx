"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { useSidebar } from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import type { WorkspaceForm } from "@/lib/workspace-search";
import QuickCreate from "./quick-create";
import { Appearance, type AppearanceSettings } from "./appearance";

function IconAction({
  label,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-10 rounded-full text-muted-foreground hover:text-foreground max-lg:size-11 touch:size-11 [&>svg]:size-[1.125rem]"
          aria-label={label}
          {...props}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function WorkspaceSearchButton({ onSearch }: { onSearch: () => void }) {
  const [shortcut, setShortcut] = useState("Ctrl K");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut("⌘ K");
  }, []);
  return (
    <Button
      variant="ghost"
      aria-label="Search the workspace"
      aria-keyshortcuts="Meta+K Control+K"
      title={`Search the workspace (${shortcut})`}
      onClick={onSearch}
      className="h-10 min-w-0 shrink justify-start gap-2.5 rounded-full font-normal text-muted-foreground hover:text-foreground max-md:size-11 max-md:shrink-0 max-md:justify-center max-md:p-0 max-lg:h-11 md:w-62 md:border-foreground/10 md:bg-foreground/[0.035] md:pr-2 md:pl-3.5 md:hover:bg-foreground/[0.065] xl:w-84 touch:h-11 [&>svg]:size-[1.125rem]"
    >
      <Search />
      <span className="truncate max-md:hidden">Search workspace</span>
      <Kbd className="ml-auto h-6 shrink-0 rounded-full border border-foreground/10 bg-card/70 px-2 max-md:hidden">
        {shortcut}
      </Kbd>
    </Button>
  );
}

export default function TopBar({
  appearance,
  workerOnline,
  pending,
  onSearch,
  onApprovals,
  onCreate,
  onQuickCreate,
}: {
  appearance: AppearanceSettings;
  workerOnline: boolean;
  pending: number;
  onSearch: () => void;
  onApprovals: () => void;
  onCreate: () => void;
  onQuickCreate: (kind: WorkspaceForm) => void;
}) {
  const { theme, toggleTheme } = appearance;
  const { isMobile, open, openMobile, toggleSidebar, triggerRef } =
    useSidebar();

  // Only register the shortcut while the navigation controls are on screen.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "b"
      )
        return;
      const target = event.target;
      if (
        (target instanceof HTMLElement &&
          (target.isContentEditable ||
            target.closest("input, textarea, select, [role=textbox]"))) ||
        document.querySelector(
          ':is([role="dialog"], [role="alertdialog"], [role="menu"])[data-state="open"]:not([data-mobile="true"])',
        )
      )
        return;
      event.preventDefault();
      toggleSidebar();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleSidebar]);

  return (
    <header className="sticky top-0 z-20 mt-2 h-14 shrink-0 px-2 lg:pl-0">
      <div className="glass-chrome flex h-full items-center justify-between gap-1 rounded-2xl border px-1.5 shadow-panel xs:gap-4 xs:px-2 lg:px-3">
        <div className="flex min-w-0 items-center gap-0.5 md:gap-2">
          <IconAction
            ref={triggerRef}
            label={
              isMobile
                ? "Open navigation"
                : open
                  ? "Collapse sidebar"
                  : "Expand sidebar"
            }
            aria-keyshortcuts="Meta+B Control+B"
            aria-expanded={isMobile ? openMobile : open}
            onClick={toggleSidebar}
          >
            {isMobile ? (
              <Menu />
            ) : open ? (
              <PanelLeftClose />
            ) : (
              <PanelLeftOpen />
            )}
          </IconAction>
          <WorkspaceSearchButton onSearch={onSearch} />
        </div>
        <div className="flex shrink-0 items-center gap-0.5 xl:gap-1">
          <div className="mr-2 hidden items-center gap-2.5 border-r border-foreground/15 py-1 pr-4 text-xs font-medium text-muted-foreground sm:flex xl:mr-3 xl:pr-5">
            <span
              aria-hidden="true"
              className={cn(
                "size-2 rounded-full ring-4",
                workerOnline
                  ? "bg-success ring-success/10"
                  : "border-2 border-muted-foreground ring-foreground/5",
              )}
            />
            {workerOnline ? "Worker online" : "Worker offline"}
          </div>
          <Appearance settings={appearance} />
          <IconAction
            label={
              theme === "dark"
                ? "Switch to light theme"
                : "Switch to dark theme"
            }
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun /> : <Moon />}
          </IconAction>
          <IconAction
            label="Open approvals"
            aria-description={`${pending} pending approval${pending === 1 ? "" : "s"}`}
            onClick={onApprovals}
          >
            <Bell />
            {pending > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-0.5 right-0 min-w-4 rounded-full bg-warning-muted px-1 text-center text-[0.6875rem] leading-4 font-bold text-warning ring-1 ring-card tabular-nums"
              >
                {pending > 99 ? "99+" : pending}
              </span>
            )}
          </IconAction>
          <div
            role="group"
            aria-label="Create"
            className="ml-1 flex items-center rounded-full shadow-xs xs:ml-2"
          >
            <Button
              className="relative h-10 gap-1.5 rounded-l-full rounded-r-none border-0 pr-3.5 pl-4 shadow-none focus-visible:z-10 max-lg:h-11 max-[23rem]:w-11 max-[23rem]:p-0 touch:h-11"
              aria-label="Create task"
              onClick={onCreate}
            >
              <Plus className="size-[1.125rem]" />
              <span className="max-[23rem]:hidden">
                <span className="max-xs:hidden">Create </span>
                <span className="max-xs:capitalize">task</span>
              </span>
            </Button>
            <QuickCreate workerOnline={workerOnline} onCreate={onQuickCreate} />
          </div>
        </div>
      </div>
    </header>
  );
}
