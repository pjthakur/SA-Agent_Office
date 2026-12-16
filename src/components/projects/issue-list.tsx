/** What still has to be fixed, in the order it was found. */
export function IssueList({
  title,
  issues,
}: {
  title: string;
  issues: string[];
}) {
  return (
    <div
      className="rounded-lg bg-warning-muted px-3 py-2.5 text-sm text-warning"
      role="status"
    >
      <p className="font-medium">{title}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {issues.map((issue) => (
          <li key={issue}>{issue}</li>
        ))}
      </ul>
    </div>
  );
}
