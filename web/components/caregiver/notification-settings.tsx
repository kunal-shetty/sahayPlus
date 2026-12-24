"use client";

/**
 * @file notification-settings.tsx
 * @description Turns this browser's notifications on or off.
 */

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { card, primaryButton, quietButton } from "@/components/caregiver/ui";
import { pushState, turnOffPush, turnOnPush, type PushState } from "@/lib/notifications";

const EXPLAIN: Record<PushState, string> = {
  on: "This browser gets SOS, missed doses and messages, even when Sahay+ is closed.",
  off: "Get SOS, missed doses and messages here, even when Sahay+ is closed.",
  blocked: "Notifications are blocked. Allow them for this site in your browser's settings.",
  unsupported: "This browser can't show notifications.",
  needs_install: "On an iPhone or iPad, add Sahay+ to your home screen first, then open it from there.",
  not_configured: "Notifications haven't been set up on the server yet.",
};

export function NotificationSettings() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    pushState().then(setState, (e) => setError(e.message));
  }, []);

  const change = async () => {
    setBusy(true);
    setError("");
    try {
      if (state === "on") {
        await turnOffPush();
        setState("off");
      } else {
        setState(await turnOnPush());
      }
    } catch (e: any) {
      setError(e?.message || "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={cn(card, "flex items-center justify-between gap-4 p-6")}>
      <div>
        <h2 className="text-lg font-semibold">Notifications</h2>
        <p className="text-sm text-muted-foreground">{state ? EXPLAIN[state] : "Checking"}</p>
        {error && (
          <p role="alert" className="mt-1 text-sm font-medium text-destructive">
            {error}
          </p>
        )}
      </div>
      {(state === "on" || state === "off") && (
        <button onClick={change} disabled={busy} className={state === "on" ? quietButton : primaryButton}>
          {state === "on" ? "Turn off" : "Turn on"}
        </button>
      )}
    </section>
  );
}
