"use client";

/**
 * @file quick-messages.tsx
 * @description Messages from the care receiver to the caregiver: tap a ready-made
 * one, or type. Messages that say a medicine was taken also mark it as taken.
 */

import { useState } from "react";
import { useSahay } from "@/lib/sahay-context";
import { ArrowLeft, Send, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { playSuccessChime } from "@/lib/audio-chime";
import type { Medication } from "@/lib/types";
import { matchMedicationFromTranscript, saysTaken } from "@/lib/voice-matcher";

interface QuickMessagesProps {
  isNight?: boolean;
  /** The dose shown on the home screen, which "I took my medicine" refers to. */
  dueMedication?: Medication | null;
  /** Returns to the home screen. */
  onClose: () => void;
}

export function QuickMessages({ isNight = false, dueMedication, onClose }: QuickMessagesProps) {
  const { data, sendMessage, markMedicationTaken } = useSahay();
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [loggedMedication, setLoggedMedication] = useState<string | null>(null);
  const [customMessage, setCustomMessage] = useState("");
  const [sendingIndex, setSendingIndex] = useState<number | null>(null);

  const caregiverName = data.caregiver?.name || "your caregiver";

  /**
   * The list of pre-defined messages.
   * Uses user-specific messages if available, otherwise defaults to a general set.
   */
  const quickMessages = data.careReceiver?.quickMessages || [
    "I took my medicine",
    "Feeling good today",
    "Can you call me?",
    "Need help with refill",
    "All done for the day",
  ];

  /**
   * Handles sending a pre-defined quick message.
   * If the message indicates medicine intake ("I took my medicine"), it automatically
   * marks the active pending medication as taken so the caregiver dashboard,
   * adherence charts, and scheduled alarm stay strictly synchronized.
   *
   * @param {string} message - The content of the message to send.
   * @param {number} index - The index of the message in the list for UI tracking.
   */
  const handleSendQuick = (message: string, index: number) => {
    setSendingIndex(index);
    setTimeout(() => {
      // 1. Send chat notification to caregiver
      sendMessage(message, true);

      // 2. Identify if this confirms medication intake
      let loggedName: string | null = null;
      const lower = message.toLowerCase();
      const isIntakeMsg =
        lower.includes("took my medicine") ||
        lower.includes("took medicine") ||
        lower.includes("took my pill") ||
        lower.includes("dawa le li") ||
        lower.includes("dawai le li");

      if (isIntakeMsg) {
        const pendingMed =
          dueMedication && !dueMedication.taken
            ? dueMedication
            : data.medications.find((m) => !m.taken);
        if (pendingMed) {
          markMedicationTaken(pendingMed.id, true);
          loggedName = pendingMed.name;
          playSuccessChime();
        }
      }

      setLoggedMedication(loggedName);
      setSentMessage(message);
      setSendingIndex(null);
    }, 400);
  };

  /**
   * Handles sending a user-typed custom message.
   * Also parses medicine names or affirmations to update dose schedule automatically.
   */
  const handleSendCustom = () => {
    if (customMessage.trim()) {
      const msg = customMessage.trim();
      sendMessage(msg, false);

      let loggedName: string | null = null;
      const match = matchMedicationFromTranscript(msg, data.medications);
      if (saysTaken(msg) && match.intent === "mark_taken" && match.matchedMed && !match.matchedMed.taken) {
        markMedicationTaken(match.matchedMed.id, true);
        loggedName = match.matchedMed.name;
        playSuccessChime();
      }

      setLoggedMedication(loggedName);
      setSentMessage(msg);
      setCustomMessage("");
    }
  };

  /** Confirms what was sent, and whether a dose was marked as taken. */
  if (sentMessage) {
    return (
      <main
        className={cn(
          "flex min-h-dvh flex-col items-center justify-center bg-background p-6 text-center text-foreground",
          isNight && "dark",
        )}
      >
        <div className="w-full max-w-md">
          <Check className="mx-auto mb-4 h-16 w-16 text-success" />
          <h1 className="text-3xl font-semibold">Message sent</h1>
          <p className="mt-1 text-xl text-muted-foreground">to {caregiverName}</p>
          <p className="mt-6 rounded-xl border border-border bg-card px-6 py-4 text-xl break-words">
            {sentMessage}
          </p>

          {loggedMedication && (
            <p className="mt-4 text-lg font-semibold text-success">
              Marked {loggedMedication} as taken
            </p>
          )}

          <div className="mt-8 space-y-3">
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-primary py-4 text-xl font-semibold text-primary-foreground transition-colors touch-manipulation hover:bg-primary/90 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Done
            </button>
            <button
              type="button"
              onClick={() => {
                setSentMessage(null);
                setLoggedMedication(null);
              }}
              className="w-full rounded-xl border border-border bg-card py-4 text-xl font-medium transition-colors touch-manipulation hover:bg-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Send another message
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className={cn("min-h-dvh bg-background text-foreground", isNight && "dark")}>
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6 sm:px-6">
        <button
          type="button"
          onClick={onClose}
          className="mb-6 flex h-14 w-14 items-center justify-center rounded-xl border border-border bg-card transition-colors touch-manipulation hover:bg-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Go back"
        >
          <ArrowLeft className="h-6 w-6" />
        </button>

        <h1 className="text-3xl font-semibold">Send a message</h1>
        <p className="mb-6 mt-1 text-xl text-muted-foreground">
          to {caregiverName}. Tap one to send it.
        </p>

        <div className="mb-8 space-y-3">
          {quickMessages.map((message, index) => (
            <button
              key={index}
              type="button"
              onClick={() => handleSendQuick(message, index)}
              disabled={sendingIndex !== null}
              className={cn(
                "flex min-h-16 w-full items-center gap-3 rounded-xl border bg-card px-5 py-4 text-left text-xl transition-colors touch-manipulation outline-none focus-visible:ring-2 focus-visible:ring-ring",
                sendingIndex === index ? "border-primary bg-primary/10" : "border-border hover:bg-secondary",
              )}
            >
              <span className="flex-1">{message}</span>
              {sendingIndex === index && <Check className="h-6 w-6 shrink-0 text-primary" />}
            </button>
          ))}
        </div>

        <div className="mt-auto">
          <label htmlFor="custom-message" className="mb-2 block text-lg font-medium">
            Or write your own
          </label>
          <div className="flex gap-3">
            <input
              id="custom-message"
              type="text"
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              className="h-14 min-w-0 flex-1 rounded-xl border border-border bg-card px-4 text-lg focus:outline-none focus:ring-2 focus:ring-ring"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSendCustom();
                }
              }}
            />
            <button
              type="button"
              onClick={handleSendCustom}
              disabled={!customMessage.trim()}
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-colors touch-manipulation disabled:bg-secondary disabled:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Send"
            >
              <Send className="h-6 w-6" />
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
