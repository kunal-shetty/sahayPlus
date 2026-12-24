"use client";

/**
 * @file intake-alarm-modal.tsx
 * @description The full-screen reminder at medicine time: the pill, how to take
 * it, a large "I took it" button and a 10-minute snooze. Also listens for the
 * answer by voice.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { motion } from "motion/react";
import { type Medication, foodInstructionLabels, formatTime12h } from "@/lib/types";
import { Check, Volume2, VolumeX, Bell, AlertCircle, Mic, MicOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { getLocalMedMeta, stripAllMeta } from "@/lib/medication-meta";
import { PillVisualizer, PillBadge } from "@/components/pill-visualizer";
import { useVoiceRecognition } from "@/hooks/use-voice-recognition";
import { matchAlarmVoiceIntent } from "@/lib/voice-matcher";

interface IntakeAlarmModalProps {
  medication: Medication;
  isNight?: boolean;
  isOverdue?: boolean;
  onTookIt: () => void;
  onSnooze: () => void;
  onDismiss: () => void;
  onToggleSound?: (muted: boolean) => void;
  isMuted?: boolean;
}

export function IntakeAlarmModal({
  medication,
  isNight = false,
  isOverdue = false,
  onTookIt,
  onSnooze,
  onDismiss,
  onToggleSound,
  isMuted = false,
}: IntakeAlarmModalProps) {
  const [muted, setMuted] = useState(isMuted);
  const [isHandsFreeActive, setIsHandsFreeActive] = useState(true);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const handledRef = useRef(false);

  const handleVoiceTranscript = useCallback(
    (transcript: string, _isFinal: boolean) => {
      if (handledRef.current || !transcript.trim()) return;

      const result = matchAlarmVoiceIntent(transcript, medication);

      if (result.intent === "confirm_intake") {
        handledRef.current = true;
        setVoiceFeedback(`Heard: "${transcript}"`);
        setTimeout(() => {
          onTookIt();
        }, 500);
      } else if (result.intent === "snooze") {
        handledRef.current = true;
        setVoiceFeedback("Reminding you again in 10 minutes");
        setTimeout(() => {
          onSnooze();
        }, 500);
      } else if (result.intent === "dismiss") {
        handledRef.current = true;
        setVoiceFeedback("Closing the reminder");
        setTimeout(() => {
          onDismiss();
        }, 500);
      } else if (transcript.trim().length > 3) {
        setVoiceFeedback(`Heard: "${transcript}" (say "I took it")`);
      }
    },
    [medication, onTookIt, onSnooze, onDismiss]
  );

  const { isListening, error: voiceError, startListening, stopListening } = useVoiceRecognition({
    onTranscript: handleVoiceTranscript,
    timeoutMs: 45000,
  });

  useEffect(() => {
    handledRef.current = false;
    setVoiceFeedback(null);
    if (isHandsFreeActive) {
      startListening();
    } else {
      stopListening();
    }
    return () => {
      stopListening();
    };
  }, [isHandsFreeActive, startListening, stopListening]);

  const handleMuteToggle = () => {
    const next = !muted;
    setMuted(next);
    onToggleSound?.(next);
  };

  const handleTookItClick = () => {
    handledRef.current = true;
    stopListening();
    onTookIt();
  };

  const handleSnoozeClick = () => {
    handledRef.current = true;
    stopListening();
    onSnooze();
  };

  const handleDismissClick = () => {
    handledRef.current = true;
    stopListening();
    onDismiss();
  };

  const formattedTime = medication.time
    ? formatTime12h(medication.time)
    : `${medication.timeOfDay.charAt(0).toUpperCase() + medication.timeOfDay.slice(1)} dose`;

  // Safely resolve image, visual color, shape, and clean notes
  const localMeta = getLocalMedMeta(medication.id, medication.name);
  const displayImage = medication.imageUrl || localMeta?.imageUrl;
  const pillColor = medication.color || localMeta?.color || "yellow";
  const pillShape = medication.shape || localMeta?.shape || "oval";
  const cleanNotes = stripAllMeta(medication.notes);
  const displayExplanation =
    medication.simpleExplanation ||
    localMeta?.simpleExplanation ||
    cleanNotes ||
    "Take as your doctor told you";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={cn(
        "fixed inset-0 z-50 select-none overflow-y-auto bg-background text-foreground",
        isNight && "dark",
      )}
      role="dialog"
      aria-modal="true"
      aria-label="Medication reminder"
    >
      <div className="min-h-full max-w-xl mx-auto flex flex-col justify-between p-4 sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <p
            className={cn(
              "flex items-center gap-2 text-lg font-semibold",
              isOverdue && "text-destructive",
            )}
          >
            {isOverdue ? <AlertCircle className="w-6 h-6" /> : <Bell className="w-6 h-6" />}
            {isOverdue ? "This dose is over 15 minutes late" : "Time for your medicine"}
          </p>
          <button
            onClick={handleMuteToggle}
            type="button"
            aria-label={muted ? "Turn sound on" : "Turn sound off"}
            className="flex h-12 shrink-0 items-center gap-2 rounded-xl border border-border bg-card px-4 font-medium transition-colors hover:bg-secondary"
          >
            {muted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
            <span className="hidden sm:inline">{muted ? "Muted" : "Sound on"}</span>
          </button>
        </div>

        <div className="py-6 w-full flex flex-col items-center text-center">
          {displayImage ? (
            <>
              <div className="w-56 h-56 sm:w-64 sm:h-64 rounded-2xl overflow-hidden border border-border bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={displayImage}
                  alt={medication.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <PillBadge color={pillColor} shape={pillShape} size="lg" className="mt-3" />
            </>
          ) : (
            <PillVisualizer color={pillColor} shape={pillShape} size="xl" />
          )}

          <h1 className="mt-4 max-w-full text-4xl sm:text-5xl font-semibold leading-tight break-words">
            {medication.name}
          </h1>
          <p className="mt-1 text-2xl sm:text-3xl">{medication.dosage}</p>
          <p className="mt-2 text-lg text-muted-foreground">
            {medication.foodInstruction && `${foodInstructionLabels[medication.foodInstruction]} · `}
            {formattedTime}
          </p>

          <div className="mt-6 w-full border-t border-border pt-5">
            <p className="text-xl sm:text-2xl font-medium leading-snug">{displayExplanation}</p>
            {medication.simpleExplanation && cleanNotes && cleanNotes !== medication.simpleExplanation && (
              <p className="mt-2 text-lg text-muted-foreground">{cleanNotes}</p>
            )}
          </div>
        </div>

        <div className="w-full space-y-3 pb-2">
          <button
            onClick={handleTookItClick}
            type="button"
            className="w-full py-6 px-8 rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-2xl sm:text-3xl flex items-center justify-center gap-3 transition-colors touch-manipulation"
          >
            <Check className="w-8 h-8" />
            I took it
          </button>

          <div className="flex min-h-12 items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-left" aria-live="polite">
              {isListening ? (
                <Mic className="w-5 h-5 shrink-0 text-primary" />
              ) : (
                <MicOff className="w-5 h-5 shrink-0 text-muted-foreground" />
              )}
              {voiceFeedback ||
                (isListening
                  ? 'Or say "I took it"'
                  : voiceError
                    ? "Voice is not available. Tap the button instead."
                    : "Hands-free voice is off")}
            </p>
            {!voiceError && (
              <button
                onClick={() => setIsHandsFreeActive((prev) => !prev)}
                type="button"
                aria-label={isHandsFreeActive ? "Turn off voice" : "Turn on voice"}
                className="h-12 shrink-0 rounded-xl px-4 font-medium text-primary transition-colors hover:bg-secondary"
              >
                {isHandsFreeActive ? "Turn off" : "Turn on"}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleSnoozeClick}
              type="button"
              className="flex h-14 items-center justify-center rounded-xl border border-border bg-card text-lg font-semibold transition-colors hover:bg-secondary"
            >
              Remind in 10m
            </button>
            <button
              onClick={handleDismissClick}
              type="button"
              className="flex h-14 items-center justify-center rounded-xl border border-border bg-card text-lg font-semibold transition-colors hover:bg-secondary"
            >
              Not right now
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
