"use client";
import { Check, Pause, Play } from "lucide-react";
import type { Perform, useCompany } from "@/lib/client";
import type { Snapshot } from "@/lib/contracts";
import { plural } from "@/lib/format";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import {
  CheckField,
  FormField,
  ModelSelect,
  SelectField,
} from "../common/form";
import { Facts, PageHeader, Panel } from "../common/layout";
import { StatusBadge } from "../common/status";
import { PaletteSwatch, type AppearanceSettings } from "../shell/appearance";
import { palettes } from "../shell/palettes";
import { EmergencyStopButton } from "../operations/emergency-stop";

const themes = [
  { value: "dark", label: "Evening" },
  { value: "light", label: "Daylight" },
];

export default function CompanySettings({
  data,
  health,
  refreshHealth,
  perform,
  appearance,
}: {
  data: Snapshot;
  health: ReturnType<typeof useCompany.getState>["health"];
  refreshHealth: () => Promise<void>;
  perform: Perform;
  appearance: AppearanceSettings;
}) {
  const { settings } = data;
  const { theme, chooseTheme, palette, choosePalette, glass, chooseGlass } =
    appearance;
  const update = (changes: object) =>
    void perform("settings.update", changes).catch(() => {});
  return (
    <>
      <PageHeader
        title="Company settings"
        description="Local access, execution boundaries and founder control."
      />
      <div className="grid items-start gap-4 lg:grid-cols-2 4xl:grid-cols-4">
        <Panel
          title="Claude connection"
          actions={
            <Button
              size="sm"
              variant="outline"
              onClick={() => void refreshHealth()}
            >
              Check status
            </Button>
          }
          bodyClassName="space-y-4 p-4"
        >
          <div>
            <StatusBadge
              tone={health?.subscriptionVerified ? "good" : "warn"}
              className="h-auto py-1 text-sm whitespace-normal"
            >
              {health?.subscriptionVerified
                ? "Subscription login detected"
                : "Subscription execution is not ready"}
            </StatusBadge>
            <p className="mt-2 text-muted-foreground">
              {health?.reason ||
                "Checking the installed CLI. No model request is made."}
            </p>
          </div>
          <Facts
            items={[
              {
                label: "Claude Code",
                value: health?.installed ? health.version : "Checking…",
              },
              {
                label: "Authentication",
                value: health?.loggedIn ? health.authMethod : "Signed out",
              },
              {
                label: "Billing setting",
                value: settings.billingConfirmed
                  ? "Founder attested, not independently verified"
                  : "Not confirmed",
              },
            ]}
          />
          <Alert>
            <AlertTitle>Before enabling execution</AlertTitle>
            <AlertDescription>
              <p>
                Run <code className="font-mono">claude auth login</code> in your
                terminal. In Claude Settings, under Usage, disable usage
                credits, extra usage and auto-reload.
              </p>
            </AlertDescription>
          </Alert>
          <CheckField
            label="I checked my Claude account: extra usage / usage credits and auto-reload are disabled."
            checked={settings.billingConfirmed}
            onCheckedChange={(value) =>
              update({
                billingConfirmed: value === true,
                runtimeEnabled: false,
              })
            }
          />
          <div className="flex flex-wrap items-center gap-3 border-t pt-4">
            <Button
              variant={settings.runtimeEnabled ? "outline" : "default"}
              disabled={
                !health?.subscriptionVerified || !settings.billingConfirmed
              }
              onClick={() =>
                update({ runtimeEnabled: !settings.runtimeEnabled })
              }
            >
              {settings.runtimeEnabled ? <Pause /> : <Play />}
              {settings.runtimeEnabled
                ? "Disable Claude execution"
                : "Enable subscription execution"}
            </Button>
            <p className="flex-1 basis-60 text-xs text-muted-foreground">
              No CLI billing flag can independently verify this account setting.
              Nothing falls back to paid API usage.
            </p>
          </div>
        </Panel>
        <div className="grid gap-4 4xl:contents">
          <Panel title="Execution controls" bodyClassName="space-y-4 p-4">
            <div className="grid items-end gap-4 sm:grid-cols-2">
              <FormField label="Maximum simultaneous Claude processes">
                <SelectField
                  value={settings.concurrency}
                  onChange={(event) =>
                    update({ concurrency: Number(event.target.value) })
                  }
                  options={[1, 2].map((count) => ({
                    value: count,
                    label: plural(count, "request"),
                  }))}
                />
              </FormField>
              <FormField label="Default model">
                <ModelSelect
                  value={settings.defaultModel}
                  onChange={(event) =>
                    update({ defaultModel: event.target.value })
                  }
                />
              </FormField>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t pt-4">
              <Button
                variant="outline"
                onClick={() => update({ paused: !settings.paused })}
              >
                {settings.paused ? <Play /> : <Pause />}
                {settings.paused ? "Resume queue" : "Pause queue"}
              </Button>
              <EmergencyStopButton data={data} perform={perform} />
            </div>
          </Panel>
          <Panel
            title="Appearance"
            description="Choose how the workspace looks on this device."
            bodyClassName="space-y-5 p-4"
          >
            <div
              role="group"
              aria-label="Theme"
              className="grid max-w-md grid-cols-2 gap-3"
            >
              {themes.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={theme === value}
                  onClick={() => chooseTheme(value)}
                  className={cn(
                    "rounded-lg border p-2 text-left hover:bg-muted",
                    theme === value && "border-ring bg-selected",
                  )}
                >
                  <ThemePreview theme={value} />
                  <span className="mt-2 flex items-center justify-between px-1 text-sm font-medium">
                    {label}
                    {theme === value && (
                      <Check aria-hidden="true" className="size-4" />
                    )}
                  </span>
                </button>
              ))}
            </div>
            <div role="group" aria-labelledby="palette-choice">
              <h3 id="palette-choice" className="mb-2 text-sm font-medium">
                Color palette
              </h3>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))] gap-2">
                {palettes.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={palette === option.id}
                    onClick={() => choosePalette(option.id)}
                    className={cn(
                      "rounded-lg border p-2 text-left hover:bg-muted",
                      palette === option.id && "border-ring bg-selected",
                    )}
                  >
                    <PaletteSwatch palette={option} className="w-full" />
                    <span className="mt-1.5 flex items-center justify-between px-1 text-sm font-medium">
                      {option.name}
                      {palette === option.id && (
                        <Check aria-hidden="true" className="size-4" />
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <CheckField
              label="Frosted glass"
              help="Panels let the background show through. Turn it off for solid surfaces."
              checked={glass === "on"}
              onCheckedChange={(value) => chooseGlass(value === true)}
            />
          </Panel>
          <Panel title="Local and private" bodyClassName="p-4">
            <p className="max-w-[75ch] text-muted-foreground">
              The application binds to the Mac’s loopback interface. Access is
              protected with a local code and a signed browser session. The
              worker runs independently of this tab.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}

/** A small picture of the window in each theme, in that theme’s own colours. */
function ThemePreview({ theme }: { theme: string }) {
  const [side, page, line, text] =
    theme === "dark"
      ? ["#0b0b0d", "#131317", "#2a2a31", "#a9a9b4"]
      : ["#f7f7f9", "#ffffff", "#e2e2e8", "#56565f"];
  return (
    <svg
      data-slot="theme-swatch"
      data-swatch={theme}
      viewBox="0 0 160 72"
      aria-hidden="true"
      className="block w-full rounded-md"
    >
      <rect width="160" height="72" fill={page} />
      <rect width="40" height="72" fill={side} />
      <path d="M40.5 0v72M40 16.5h120" stroke={line} />
      {[10, 24, 32, 40].map((y) => (
        <rect
          key={y}
          x="8"
          y={y}
          width={y === 10 ? 18 : 24}
          height="3"
          rx="1"
          fill={y === 10 ? text : line}
        />
      ))}
      {[28, 40, 52].map((y) => (
        <rect key={y} x="50" y={y} width="98" height="6" rx="1" fill={line} />
      ))}
    </svg>
  );
}
