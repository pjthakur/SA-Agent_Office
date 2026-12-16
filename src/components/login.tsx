import { LockKeyhole, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Appearance, type AppearanceSettings } from "./shell/appearance";
import { BrandWordmark } from "./brand-mark";
import { HeadquartersLandscape } from "./common/headquarters-landscape";
import { FormField } from "./common/form";

export default function Login({
  appearance,
  busy,
  error,
  onSubmit,
}: {
  appearance: AppearanceSettings;
  busy: boolean;
  error: string;
  onSubmit: (code: string) => void;
}) {
  return (
    <main className="relative isolate grid min-h-dvh place-items-center overflow-hidden px-4 pb-8 pt-22 sm:px-12 lg:justify-items-start lg:pl-[12vw]">
      <div className="workspace-atmosphere" aria-hidden="true" />
      <HeadquartersLandscape login />
      <div className="glass-chrome absolute top-4 right-4 flex items-center gap-1 rounded-2xl border p-1 sm:right-8">
        <Appearance settings={appearance} login />
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          onClick={appearance.toggleTheme}
          aria-label={
            appearance.theme === "dark"
              ? "Switch to light theme"
              : "Switch to dark theme"
          }
        >
          {appearance.theme === "dark" ? <Sun /> : <Moon />}
        </Button>
      </div>
      <section className="glass-chrome w-full min-w-0 max-w-[26rem] rounded-[1.6rem] border px-6 py-8 shadow-float sm:px-9 sm:py-10">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(
              String(
                new FormData(event.currentTarget).get("access-code") ?? "",
              ),
            );
          }}
        >
          <BrandWordmark className="mb-10" />
          <h1 className="text-[1.625rem] font-semibold tracking-[-0.045em]">
            Welcome back, Priyansh.
          </h1>
          <p className="mt-2 mb-6 text-sm text-muted-foreground">
            Enter the access code from the terminal where you started
            scalableAnnotations.
          </p>
          <FormField label="Local access code">
            <Input
              name="access-code"
              type="password"
              autoFocus
              required
              autoComplete="current-password"
              aria-invalid={!!error}
              aria-describedby={error ? "login-error" : undefined}
              className="h-11"
            />
          </FormField>
          {error && (
            <p
              id="login-error"
              role="alert"
              className="mt-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          <Button size="lg" className="mt-5 h-11 w-full" disabled={busy}>
            {busy && <Spinner />}
            Open headquarters
          </Button>
        </form>
        <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <LockKeyhole className="size-3.5" aria-hidden="true" /> Runs privately
          on this Mac.
        </p>
      </section>
    </main>
  );
}
