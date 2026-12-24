import { PillIcon } from "@/components/pill-visualizer";

/** First step: what Sahay+ is, shown with a morning's medicines. */
export function OnboardingWelcome() {
  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col justify-center">
      <div className="mb-10 flex items-center gap-2" aria-hidden="true">
        <PillIcon color="blue" shape="round" className="w-20" />
        <PillIcon color="white" shape="oval" className="w-24" />
        <PillIcon color="orange" shape="capsule" className="w-24" />
      </div>
      <h1 className="mb-3 text-3xl font-semibold">Welcome to Sahay+</h1>
      <p className="text-lg text-muted-foreground">
        One person sees which medicine to take next. The family sees that it was taken.
      </p>
    </div>
  );
}
