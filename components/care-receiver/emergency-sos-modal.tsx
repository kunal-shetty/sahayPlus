"use client";

/**
 * @file emergency-sos-modal.tsx
 * @description Emergency SOS. Counts down ten seconds, with a sound and the
 * screen kept on, so an accidental press can be cancelled. Then it alerts the
 * caregiver's app and sends the phone's location if it is available. It does
 * not call the emergency services.
 */

import { useState, useEffect, useRef } from "react";
import { Phone } from "lucide-react";
import { playHeartbeatPulse, stopHeartbeatPulse } from "@/lib/audio-chime";
import type { HelpDelivery } from "@/lib/sahay-context";
import { EMERGENCY_NUMBER } from "@/lib/utils";

interface PhoneLocation {
  latitude: number;
  longitude: number;
}

interface EmergencySosModalProps {
  isOpen: boolean;
  onCancel: () => void;
  /** Fired the moment the countdown ends — the alert must not wait on GPS. */
  onDispatch: () => void;
  /** Whether the alert has reached the server; the screen only claims what it says. */
  delivery: HelpDelivery;
  /** Fired once the alert is sent and the location is known. Resolves to true if it was sent. */
  onLocation?: (location: PhoneLocation) => Promise<boolean>;
  /** "I am safe now" after dispatch — resolves the alert, not just closes the modal. */
  onSafe?: () => void;
  primaryContactName?: string;
  primaryContactPhone?: string;
}

const DELIVERY_TITLE: Record<HelpDelivery, string> = {
  idle: "Sending the alert",
  sending: "Sending the alert",
  sent: "Your caregiver has been alerted",
  failed: "The alert has not been sent yet",
  not_linked: "The alert could not be sent",
};

export function EmergencySosModal({
  isOpen,
  onCancel,
  onDispatch,
  delivery,
  onLocation,
  onSafe,
  primaryContactName = "your caregiver",
  primaryContactPhone = EMERGENCY_NUMBER,
}: EmergencySosModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(10);
  const [stage, setStage] = useState<"grace" | "dispatched">("grace");
  const [locationStatus, setLocationStatus] = useState<"waiting" | "sent" | "unavailable">("waiting");
  const [location, setLocation] = useState<PhoneLocation | null>(null);
  const wakeLockRef = useRef<any>(null);
  const isAbortedRef = useRef(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  /** Set by "I am safe now": a location arriving later must not be sent. */
  const alertResolvedRef = useRef(false);

  // Manage WakeLock to prevent screen dimming during emergency states
  useEffect(() => {
    if (!isOpen) return;

    const acquireWakeLock = async () => {
      try {
        if ("wakeLock" in navigator && (navigator as any).wakeLock) {
          wakeLockRef.current = await (navigator as any).wakeLock.request("screen");
        }
      } catch (err) {
        console.warn("Wake lock request failed:", err);
      }
    };

    acquireWakeLock();

    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release?.().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [isOpen]);

  // Handle 10-second Grace Window Countdown
  useEffect(() => {
    if (!isOpen) {
      isAbortedRef.current = true;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setSecondsLeft(10);
      setStage("grace");
      setLocationStatus("waiting");
      stopHeartbeatPulse();
      return;
    }

    isAbortedRef.current = false;
    alertResolvedRef.current = false;
    setLocation(null);
    setSecondsLeft(10);
    setStage("grace");

    try {
      playHeartbeatPulse();
    } catch (e) {
      console.warn("Heartbeat audio error:", e);
    }

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    // Only counts down; dispatch happens in the effect below so it can't run
    // twice (React may invoke state updaters more than once).
    timerRef.current = setInterval(() => {
      if (isAbortedRef.current) {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        return;
      }
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      stopHeartbeatPulse();
    };
  }, [isOpen]);

  // Dispatch exactly once when the countdown reaches zero. Kept out of the
  // setState updater above, which React may run twice.
  useEffect(() => {
    if (isOpen && stage === "grace" && secondsLeft === 0) {
      triggerDispatch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, stage, secondsLeft]);

  // The location follows the alert, even if this window was closed meanwhile.
  useEffect(() => {
    if (!location || delivery !== "sent" || alertResolvedRef.current) return;
    setLocation(null);
    void onLocation?.(location).then((ok) => setLocationStatus(ok ? "sent" : "unavailable"));
  }, [location, delivery, onLocation]);

  const triggerDispatch = () => {
    if (isAbortedRef.current) return;
    stopHeartbeatPulse();
    setStage("dispatched");

    // Alert the caregiver immediately; location is a follow-up. Waiting on
    // GPS here would stall the alert behind the browser's permission prompt.
    onDispatch();

    if (typeof window !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (alertResolvedRef.current) return;
          setLocation({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
        },
        () => {
          setLocationStatus("unavailable");
        },
        { timeout: 10000, enableHighAccuracy: true },
      );
    } else {
      setLocationStatus("unavailable");
    }
  };

  const handleAbort = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    isAbortedRef.current = true;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopHeartbeatPulse();
    if (wakeLockRef.current) {
      wakeLockRef.current.release?.().catch(() => {});
      wakeLockRef.current = null;
    }
    setStage("grace");
    setSecondsLeft(10);
    onCancel();
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sos-title"
      className="fixed inset-0 z-[110] overflow-y-auto bg-black/80"
    >
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="w-full max-w-lg space-y-6 rounded-2xl border-2 border-destructive bg-card p-6 text-center text-foreground sm:p-8">
          {stage === "grace" ? (
            <>
              <div className="space-y-2">
                <p className="text-lg font-semibold text-destructive">Emergency SOS triggered</p>
                <h2 id="sos-title" className="text-2xl font-semibold sm:text-3xl">
                  Sending emergency alert in
                </h2>
              </div>

              <p
                role="timer"
                className="text-8xl font-semibold leading-none tabular-nums text-destructive"
              >
                {secondsLeft}
              </p>

              <p className="text-lg text-muted-foreground">
                This alerts your caregiver. It does not call {EMERGENCY_NUMBER}.
              </p>

              <button
                type="button"
                onClick={handleAbort}
                className="min-h-16 w-full rounded-xl border-2 border-border bg-secondary px-6 py-4 text-xl font-semibold transition-colors touch-manipulation hover:bg-accent outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Cancel (false alarm)
              </button>
            </>
          ) : (
            <>
              <div className="space-y-3" role="status">
                <h2 id="sos-title" className="text-2xl font-semibold sm:text-3xl">
                  {DELIVERY_TITLE[delivery]}
                </h2>
                <p className="text-lg text-muted-foreground">
                  {delivery === "failed"
                    ? "Still trying to send it. Please call someone now."
                    : delivery === "not_linked"
                      ? "No caregiver is linked to this phone. Please call someone now."
                      : delivery !== "sent"
                        ? "This should only take a moment."
                        : locationStatus === "sent"
                    ? "Your location was sent too."
                    : locationStatus === "unavailable"
                      ? "Your location could not be sent."
                      : "Finding your location to send it too."}
                </p>
              </div>

              <div className="space-y-3">
                <a
                  href={`tel:${primaryContactPhone}`}
                  className="flex min-h-16 w-full items-center justify-center gap-3 rounded-xl bg-primary px-6 py-4 text-xl font-semibold text-primary-foreground transition-colors touch-manipulation hover:bg-primary/90 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Phone className="h-6 w-6 shrink-0" />
                  Call {primaryContactName}
                </a>
                {(delivery === "failed" || delivery === "not_linked") &&
                  primaryContactPhone !== EMERGENCY_NUMBER && (
                    <a
                      href={`tel:${EMERGENCY_NUMBER}`}
                      className="flex min-h-16 w-full items-center justify-center gap-3 rounded-xl border-2 border-destructive px-6 py-4 text-xl font-semibold text-destructive transition-colors touch-manipulation hover:bg-destructive/10 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Phone className="h-6 w-6 shrink-0" />
                      Call {EMERGENCY_NUMBER}
                    </a>
                  )}
                <button
                  type="button"
                  onClick={() => {
                    alertResolvedRef.current = true;
                    handleAbort();
                    onSafe?.();
                  }}
                  className="min-h-14 w-full rounded-xl border border-border px-6 py-3 text-lg font-semibold transition-colors touch-manipulation hover:bg-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  I am safe now
                </button>
                <button
                  type="button"
                  onClick={handleAbort}
                  className="min-h-14 w-full rounded-xl px-6 py-3 text-lg font-medium text-muted-foreground transition-colors touch-manipulation hover:bg-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {delivery === "not_linked" ? "Close" : "Close (keep alert on)"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
