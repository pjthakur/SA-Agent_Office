import * as React from "react";

// Match the sidebar's Tailwind lg breakpoint, including zoom and larger fonts.
export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(false);
  React.useEffect(() => {
    const query = window.matchMedia("(width < 64rem)");
    const update = () => setIsMobile(query.matches);
    query.addEventListener("change", update);
    update();
    return () => query.removeEventListener("change", update);
  }, []);
  return isMobile;
}
