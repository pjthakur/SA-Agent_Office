import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** Shown above a list when the address names a record that is not there. */
export function MissingRecord({
  title,
  description,
  href,
  action,
}: {
  title: string;
  description: string;
  href: string;
  action: string;
}) {
  return (
    <Alert className="mb-4 shrink-0 px-4 py-3">
      <AlertTitle role="heading" aria-level={2}>
        {title}
      </AlertTitle>
      <AlertDescription>
        <p>{description}</p>
        <Link href={href} className="text-link">
          {action}
        </Link>
      </AlertDescription>
    </Alert>
  );
}
