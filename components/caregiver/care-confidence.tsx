"use client";

/**
 * @file care-confidence.tsx
 * @description How the routine is going, in words instead of a score, with the
 * streak underneath.
 */

import { useSahay } from "@/lib/sahay-context";
import { calculateConfidence, getConfidenceMessage } from "@/lib/types";

export function CareConfidence() {
  const { data } = useSahay();
  const confidence = calculateConfidence(data.timeline, data.dayClosures);
  const days = data.dayClosures.length;
  const streak = data.currentStreak;

  return (
    <div>
      <h2 className="mb-2 font-semibold">Routine</h2>
      <p>{getConfidenceMessage(confidence)}</p>
      <p className="mt-1 text-sm tabular-nums text-muted-foreground">
        {days} {days === 1 ? "day" : "days"} recorded
        {streak > 0 && ` · ${streak}-day streak`}
      </p>
    </div>
  );
}
