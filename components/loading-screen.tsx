/**
 * @file loading-screen.tsx
 * @description Shown while the session is restored on first load.
 */
export function LoadingScreen() {
  return (
    <main
      className="min-h-screen flex flex-col items-center justify-center gap-2 bg-background safe-top safe-bottom"
      aria-busy="true"
    >
      <p className="text-3xl font-semibold">
        Sahay<span className="text-primary">+</span>
      </p>
      <p className="text-muted-foreground">Loading your care data</p>
    </main>
  );
}
