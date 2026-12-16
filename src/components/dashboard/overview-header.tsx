"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, PanelsTopLeft, Plus } from "lucide-react";
import { HeadquartersLandscape } from "@/components/common/headquarters-landscape";
import { Button } from "@/components/ui/button";

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

function Today() {
  const [date, setDate] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      if (document.hidden) return;
      const now = new Date();
      setDate(now);
      const tomorrow = new Date(now);
      tomorrow.setHours(24, 0, 0, 0);
      timer = setTimeout(update, tomorrow.getTime() - now.getTime());
    }
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return (
    <time
      dateTime={date.toISOString()}
      className="flex items-center gap-2 text-[0.8125rem] font-medium text-muted-foreground"
    >
      <CalendarDays aria-hidden="true" className="size-4 text-highlight" />
      {dateFormat.format(date)}
    </time>
  );
}

export default function OverviewHeader({
  founder,
  onProject,
}: {
  founder?: string;
  onProject: () => void;
}) {
  return (
    <header className="glass-welcome glass-chrome relative isolate overflow-hidden rounded-3xl border">
      <HeadquartersLandscape />
      <div className="flex flex-col items-start justify-center px-5 py-5 @min-[40rem]:min-h-[clamp(13rem,16.5cqi,16rem)] @min-[40rem]:px-8 @min-[40rem]:py-7 @min-[75rem]:px-10">
        <Today />
        <h1 className="mt-2 max-w-full text-balance @min-[40rem]:max-w-[53%] text-[clamp(1.65rem,3.45cqi,2.75rem)] leading-[1.15] font-semibold tracking-[-0.045em] wrap-anywhere">
          {founder ? "Welcome back, " + founder : "Company overview"}
        </h1>
        <div className="mt-5 flex max-w-full flex-wrap items-center gap-2.5">
          <Button asChild size="lg">
            <Link href="/console" aria-label="Open operations console">
              <PanelsTopLeft />
              <span className="@max-[22rem]:hidden">Operations console</span>
              <span className="@min-[22rem]:hidden">Console</span>
            </Link>
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="bg-card/75 dark:bg-card/75"
            onClick={onProject}
          >
            <Plus />
            New project
          </Button>
        </div>
      </div>
    </header>
  );
}
