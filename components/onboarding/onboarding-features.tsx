import { Bell, Mic, ShieldAlert, Smile } from "lucide-react";

const features = [
  {
    icon: Bell,
    title: "A chime at medicine time",
    description: "With the pill's colour, shape and photo, so it is easy to find.",
  },
  {
    icon: Mic,
    title: 'Tap or say "I took it"',
    description: "Voice works in Hindi, English and a mix of both.",
  },
  {
    icon: Smile,
    title: "A morning check-in",
    description: "One tap to tell the family how the day is starting.",
  },
  {
    icon: ShieldAlert,
    title: "SOS to the caregiver",
    description: "Alerts the caregiver's app, with ten seconds to cancel a mistake.",
  },
];

/** Second step: what the app does day to day. */
export function OnboardingFeatures() {
  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col justify-center">
      <h2 className="mb-6 text-2xl font-semibold">What it does each day</h2>
      <ul className="space-y-5">
        {features.map(({ icon: Icon, title, description }) => (
          <li key={title} className="flex gap-4">
            <Icon className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
            <div>
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="text-muted-foreground">{description}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
