import { cn } from "@/lib/cn";

/**
 * Official ScalableAnnotations artwork from the logo package.
 * Dark and light files are the approved pairs; do not recolor them in CSS.
 */
type BrandTone = "auto" | "dark";

function Artwork({
  darkSrc,
  lightSrc,
  tone,
  className,
}: {
  darkSrc: string;
  lightSrc: string;
  tone: BrandTone;
  className: string;
}) {
  if (tone === "dark") {
    return (
      <span className={className}>
        <img src={darkSrc} alt="scalableAnnotations" />
      </span>
    );
  }
  return (
    <span className={className}>
      <img className="light:hidden" src={darkSrc} alt="scalableAnnotations" />
      <img
        className="hidden light:block"
        src={lightSrc}
        alt="scalableAnnotations"
      />
    </span>
  );
}

export function BrandWordmark({
  tone = "auto",
  className = "",
}: {
  tone?: BrandTone;
  className?: string;
}) {
  return (
    <Artwork
      className={cn(
        // The official file includes clear space. Crop it to the letterforms.
        "brand-wordmark block h-4 w-49.5 shrink-0 overflow-hidden *:-mt-1.75 *:-ml-2 *:h-7.5 *:w-53.5 *:max-w-none",
        className,
      )}
      tone={tone}
      darkSrc="/brand/wordmark-on-dark.svg"
      lightSrc="/brand/wordmark-on-light.svg"
    />
  );
}

export function BrandMark({
  tone = "auto",
  className = "",
}: {
  tone?: BrandTone;
  className?: string;
}) {
  return (
    <Artwork
      className={cn("brand-mark inline-flex *:h-9 *:w-auto", className)}
      tone={tone}
      darkSrc="/brand/mark-on-dark.svg"
      lightSrc="/brand/mark-on-light.svg"
    />
  );
}
