/** Last step: what happens after the introduction. */
export function OnboardingReady() {
  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col justify-center">
      <h2 className="mb-6 text-2xl font-semibold">To get started</h2>
      <ol className="list-decimal space-y-3 pl-5 text-lg marker:text-muted-foreground">
        <li>Create an account on each phone</li>
        <li>Enter the care receiver&apos;s 6-character code on the caregiver&apos;s phone</li>
        <li>Add the medicines and their times</li>
      </ol>
    </div>
  );
}
