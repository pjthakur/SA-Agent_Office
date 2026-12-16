"use client";
import { useRef } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/cn";
import { BrandMark, BrandWordmark } from "../brand-mark";
import { navigationGroups, settingsPage } from "./navigation";
import { Appearance, type AppearanceSettings } from "./appearance";

export default function AppSidebar({
  appearance,
  section,
  counts,
}: {
  appearance: AppearanceSettings;
  section: string;
  counts: Record<string, number>;
}) {
  const { isMobile, setOpenMobile, triggerRef } = useSidebar();
  const navigating = useRef(false);
  const close = () => setOpenMobile(false);
  function followLink() {
    if (!isMobile) return;
    navigating.current = true;
    close();
  }

  function item(link: typeof settingsPage) {
    const current = section === link.href;
    const count = counts[link.href] ?? 0;
    return (
      <SidebarMenuItem key={link.href}>
        <SidebarMenuButton
          asChild
          isActive={current}
          tooltip={link.label}
          className="h-9 gap-3 rounded-xl text-sidebar-foreground hover:text-foreground focus-visible:ring-sidebar-ring data-active:bg-selected data-active:bg-linear-to-r data-active:from-primary/10 data-active:to-transparent data-active:text-foreground data-active:font-semibold data-active:ring-1 data-active:ring-link/15 data-active:focus-visible:ring-2 data-active:focus-visible:ring-sidebar-ring [&>svg]:text-muted-foreground data-active:[&>svg]:text-highlight"
        >
          <Link
            href={link.href}
            aria-label={link.label}
            aria-current={current ? "page" : undefined}
            onNavigate={followLink}
          >
            <link.icon aria-hidden="true" />
            <span className="nav-text">{link.label}</span>
          </Link>
        </SidebarMenuButton>
        {count > 0 && (
          <SidebarMenuBadge
            className={cn(
              "top-2! max-lg:top-3!",
              link.href === "/reviews" && "bg-warning-muted text-warning!",
            )}
          >
            {count}
          </SidebarMenuBadge>
        )}
      </SidebarMenuItem>
    );
  }

  return (
    <Sidebar
      variant="floating"
      collapsible="icon"
      id="workspace-navigation"
      aria-label="Workspace navigation"
      onMobileCloseAutoFocus={(event) => {
        // The opener is outside the Sheet. Only return to it on dismissal.
        event.preventDefault();
        const target = navigating.current
          ? document.getElementById("workspace-content")
          : triggerRef.current;
        navigating.current = false;
        target?.focus({ preventScroll: true });
      }}
    >
      <SidebarHeader className="h-14 shrink-0 flex-row items-center justify-between border-b border-sidebar-border px-3 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
        <Link
          href="/"
          aria-label="scalableAnnotations"
          className="flex min-h-11 items-center rounded-md"
          onNavigate={followLink}
        >
          <BrandWordmark className="group-data-[collapsible=icon]:hidden" />
          <BrandMark className="hidden group-data-[collapsible=icon]:inline-flex" />
        </Link>
        {isMobile && (
          <Button
            variant="ghost"
            size="icon"
            className="-mr-2 size-11"
            aria-label="Close navigation"
            onClick={close}
          >
            <X />
          </Button>
        )}
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Main navigation">
          {navigationGroups.map((group) => (
            <SidebarGroup
              key={group.label}
              className="px-3 py-2 first:pt-3 group-data-[collapsible=icon]:px-2"
            >
              <SidebarGroupLabel className="h-7 text-xs font-semibold tracking-wide text-muted-foreground">
                {group.label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-1">
                  {group.links.map(item)}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter className="gap-2 border-t border-sidebar-border px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] group-data-[collapsible=icon]:px-2">
        {isMobile && <Appearance settings={appearance} sidebar />}
        <SidebarMenu>{item(settingsPage)}</SidebarMenu>
        <div
          className="flex items-center gap-2.5 px-1 py-1 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
          title="Priyansh Jadon, Founder & CEO"
        >
          <Avatar>
            <AvatarFallback className="bg-linear-to-br from-primary-end to-primary text-xs font-semibold text-primary-foreground">
              PJ
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 text-sm leading-tight group-data-[collapsible=icon]:hidden">
            <span className="block truncate font-medium text-sidebar-accent-foreground">
              Priyansh Jadon
            </span>
            <span className="text-xs text-muted-foreground">Founder & CEO</span>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
