/** Decorative office exterior. The dashboard canvas alone reports floor activity. */
export function HeadquartersLandscape({ login = false }: { login?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="hq-landscape"
      data-scale={login ? "login" : undefined}
    />
  );
}
