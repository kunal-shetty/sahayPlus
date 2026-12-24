"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Mic, Check, X, Loader2 } from "lucide-react";
import { type Medication } from "@/lib/types";
import { useVoiceRecognition } from "@/hooks/use-voice-recognition";
import { matchMedicationFromTranscript } from "@/lib/voice-matcher";
import { playSuccessChime } from "@/lib/audio-chime";

interface VoiceIntakeModalProps {
  isOpen: boolean;
  onClose: () => void;
  medications: Medication[];
  nextMed?: Medication | null;
  onConfirmDose: (medicationId: string) => void;
}

export function VoiceIntakeModal({
  isOpen,
  onClose,
  medications,
  nextMed,
  onConfirmDose,
}: VoiceIntakeModalProps) {
  const [confirmedMed, setConfirmedMed] = useState<Medication | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const processedRef = useRef(false);

  const confirmDoseAndClose = useCallback(
    (med: Medication) => {
      if (processedRef.current) return;
      processedRef.current = true;

      playSuccessChime();
      setConfirmedMed(med);
      onConfirmDose(med.id);

      setTimeout(() => {
        onClose();
      }, 1800);
    },
    [onConfirmDose, onClose]
  );

  const evaluateSpeech = useCallback(
    (spokenText: string, isFinal: boolean) => {
      if (!spokenText.trim() || processedRef.current) return;

      const result = matchMedicationFromTranscript(spokenText, medications, nextMed);

      if (result.matchedMed && result.confidence === "high") {
        if (isFinal) {
          confirmDoseAndClose(result.matchedMed);
        } else {
          setStatusMessage(`Heard ${result.matchedMed.name}`);
        }
      } else {
        setStatusMessage(result.feedbackMessage);
      }
    },
    [medications, nextMed, confirmDoseAndClose]
  );

  const { isListening, transcript, isProcessing, startListening, stopListening } =
    useVoiceRecognition({
      onTranscript: (currentTranscript, isFinal) => {
        evaluateSpeech(currentTranscript, isFinal);
      },
      onError: (err) => {
        setStatusMessage(err);
      },
    });

  // Start listening only when isOpen changes — completely stable
  useEffect(() => {
    if (isOpen) {
      processedRef.current = false;
      setConfirmedMed(null);
      setStatusMessage("");
      startListening();
    } else {
      stopListening();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const untakenMeds = medications.filter((m) => !m.taken);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60"
    >
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center text-foreground">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="voice-title" className="text-xl font-semibold">
              Say what you took
            </h2>
            <button
              type="button"
              onClick={() => {
                stopListening();
                onClose();
              }}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border transition-colors touch-manipulation hover:bg-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Close"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          {confirmedMed ? (
            <div role="status" className="py-6">
              <Check className="mx-auto mb-3 h-16 w-16 text-success" />
              <p className="text-2xl font-semibold">{confirmedMed.name} marked as taken</p>
              <p className="mt-1 text-lg text-muted-foreground">Your caregiver can see it.</p>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  if (isListening) {
                    stopListening();
                  } else {
                    startListening();
                  }
                }}
                className={`mx-auto flex h-24 w-24 items-center justify-center rounded-full border transition-colors touch-manipulation outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  isListening
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-primary hover:bg-secondary"
                }`}
                aria-label={isListening ? "Stop listening" : "Start listening"}
              >
                {isProcessing ? (
                  <Loader2 className="h-10 w-10 animate-spin" />
                ) : (
                  <Mic className="h-10 w-10" />
                )}
              </button>

              {/* Minimum height, so the buttons below don't jump while speaking. */}
              <div className="mt-4 min-h-28" aria-live="polite">
                <p className="text-lg font-semibold">
                  {isProcessing
                    ? "Checking what you said"
                    : isListening
                      ? "Listening"
                      : "Tap the microphone to speak"}
                </p>
                {transcript && <p className="mt-1 text-lg break-words">&ldquo;{transcript}&rdquo;</p>}
                <p className="mt-1 text-base text-muted-foreground">
                  {statusMessage || 'Say the name of the medicine, or "I took it"'}
                </p>
              </div>

              {untakenMeds.length > 0 && (
                <div className="mt-4 border-t border-border pt-4">
                  <p className="mb-2 text-base text-muted-foreground">Or tap the one you took</p>
                  <div className="space-y-2">
                    {untakenMeds.map((med) => (
                      <button
                        key={med.id}
                        type="button"
                        onClick={() => confirmDoseAndClose(med)}
                        className="min-h-14 w-full rounded-xl border border-border px-4 py-3 text-lg font-semibold transition-colors touch-manipulation hover:bg-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {med.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
