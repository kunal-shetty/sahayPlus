const roles = [
  {
    title: "Care receiver",
    description: "Takes the medicines. Sees one at a time, with large buttons.",
  },
  {
    title: "Primary caregiver",
    description: "Adds medicines and contacts, and approves other caregivers.",
  },
  {
    title: "Other caregivers",
    description: "Follow the day and help out. They join with the same care code.",
  },
];

/** Third step: who does what in a care team. */
export function OnboardingGoals() {
  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col justify-center">
      <h2 className="mb-6 text-2xl font-semibold">Who uses it</h2>
      <dl className="divide-y divide-border border-y border-border">
        {roles.map((role) => (
          <div key={role.title} className="py-4">
            <dt className="text-lg font-semibold">{role.title}</dt>
            <dd className="text-muted-foreground">{role.description}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
