import { Spinner } from "@/components/ui/spinner";

export function OfficeLoading() {
  return (
    <div
      role="status"
      className="grid h-full min-h-60 place-content-center justify-items-center gap-2 text-muted-foreground"
    >
      <Spinner /> Opening the office
    </div>
  );
}
