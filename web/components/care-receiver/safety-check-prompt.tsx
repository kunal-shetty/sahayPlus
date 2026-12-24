"use client";

/**
 * @file safety-check-prompt.tsx
 * @description A high-priority safety check overlay for Care Receivers.
 * This component triggers when the system detects a potential issue (e.g., via motion sensors).
 * It presents a simple, calm "Are you okay?" question with a large confirmation button.
 * If ignored for a set period (5 minutes), it escalates the status to notify the caregiver.
 */

import { useState, useEffect } from "react";
import { useSahay } from "@/lib/sahay-context";

/**
 * SafetyCheckPrompt component.
 * Displays a full-screen prompt when a safety check is pending.
 * Includes a real-time countdown and motion-based re-triggering logic.
 *
 * @returns {JSX.Element | null} The safety check prompt or null if no check is pending.
 */
export function SafetyCheckPrompt() {
    const { data, dismissSafetyCheck, triggerSafetyCheck } = useSahay();
    const [countdown, setCountdown] = useState(300); // 5 minutes in seconds

    /**
     * Countdown logic to track the time remaining before escalation.
     * Syncs with the `lastTriggered` timestamp from the backend.
     */
    useEffect(() => {
        if (data.safetyCheck.status !== "pending_check") return;

        const triggeredAt = data.safetyCheck.lastTriggered
            ? new Date(data.safetyCheck.lastTriggered).getTime()
            : Date.now();

        const updateCountdown = () => {
            const now = Date.now();
            const elapsed = Math.floor((now - triggeredAt) / 1000);
            const remaining = Math.max(0, 300 - elapsed);
            setCountdown(remaining);
        };

        updateCountdown();
        const timer = setInterval(updateCountdown, 1000);

        return () => clearInterval(timer);
    }, [data.safetyCheck.status, data.safetyCheck.lastTriggered]);

    /**
     * Device motion listener.
     * Re-triggers the safety check if significant motion (shake) is detected,
     * ensuring that the prompt remains active during active movement.
     */
    const isPending = data.safetyCheck.status === "pending_check";
    useEffect(() => {
        // Don't stack checks: while one is open, motion is ignored.
        if (isPending) return;

        const GRAVITY = 9.81;
        const JOLT_THRESHOLD = 15; // m/s² beyond gravity — a hard shake/impact, not walking
        const JOLTS_NEEDED = 3; // within the window below
        const WINDOW_MS = 2000;
        const COOLDOWN_MS = 60_000;

        let jolts: number[] = [];
        let lastTriggerTime = 0;

        const handleMotion = (event: DeviceMotionEvent) => {
            const acc = event.accelerationIncludingGravity;
            if (!acc) return;

            const x = acc.x || 0;
            const y = acc.y || 0;
            const z = acc.z || 0;
            const magnitude = Math.sqrt(x * x + y * y + z * z);
            const now = Date.now();

            if (Math.abs(magnitude - GRAVITY) < JOLT_THRESHOLD) return;

            jolts = [...jolts.filter((t) => now - t < WINDOW_MS), now];
            if (jolts.length >= JOLTS_NEEDED && now - lastTriggerTime > COOLDOWN_MS) {
                lastTriggerTime = now;
                jolts = [];
                triggerSafetyCheck("motion");
            }
        };

        window.addEventListener("devicemotion", handleMotion);

        return () => {
            window.removeEventListener("devicemotion", handleMotion);
        };
    }, [triggerSafetyCheck, isPending]);

    if (data.safetyCheck.status !== "pending_check") return null;

    const minutes = Math.floor(countdown / 60);
    const seconds = countdown % 60;

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="safety-check-title"
            className="fixed inset-0 z-[100] overflow-y-auto bg-background text-foreground"
        >
            <div className="mx-auto flex min-h-full w-full max-w-md flex-col items-center justify-center p-6 text-center">
                <h1 id="safety-check-title" className="mb-4 text-4xl font-semibold">
                    Are you okay?
                </h1>
                <p className="mb-10 text-2xl text-muted-foreground">
                    We noticed a quick movement and wanted to check on you.
                </p>

                <button
                    type="button"
                    onClick={dismissSafetyCheck}
                    className="w-full rounded-2xl bg-primary py-8 text-3xl font-semibold text-primary-foreground transition-colors touch-manipulation hover:bg-primary/90 outline-none focus-visible:ring-4 focus-visible:ring-ring/50"
                >
                    Yes, I&apos;m okay
                </button>

                <p className="mt-10 text-lg text-muted-foreground">
                    If you don&apos;t answer, we will alert{" "}
                    {data.caregiver?.name || "your caregiver"} in{" "}
                    <span className="font-semibold tabular-nums text-foreground">
                        {minutes}:{String(seconds).padStart(2, "0")}
                    </span>
                </p>
                <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                        className="h-full origin-left bg-primary transition-transform duration-1000 ease-linear"
                        style={{ transform: `scaleX(${countdown / 300})` }}
                    />
                </div>
            </div>
        </div>
    );
}
