"use client";

/**
 * @file daily-closure.tsx
 * @description Ends the day's medicines: shown after 6 PM, or earlier once
 * every dose is taken.
 */

import { useSahay } from "@/lib/sahay-context";
import { quietButton } from "@/components/caregiver/ui";

export function DailyClosure() {
  const { data, closeDay, isDayClosed } = useSahay();

  const total = data.medications.length;
  const taken = data.medications.filter((m) => m.taken).length;
  const allTaken = total > 0 && taken === total;

  if (total === 0 || (new Date().getHours() < 18 && !allTaken)) return null;

  if (isDayClosed()) {
    return (
      <div>
        <p className="font-semibold">That&apos;s everything for today</p>
        <p className="text-sm text-muted-foreground">Rest well. Tomorrow is a fresh start.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-semibold">Ready to close the day?</p>
        <p className="text-sm text-muted-foreground">
          {allTaken
            ? "Every dose is marked as taken"
            : `${total - taken} not marked as taken. The day is saved as ${taken} of ${total}.`}
        </p>
      </div>
      <button onClick={closeDay} className={quietButton}>
        Close today
      </button>
    </div>
  );
}
