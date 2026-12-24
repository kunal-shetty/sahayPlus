"use client";

/**
 * @file morning-wellness-card.tsx
 * @description The daily check-in on the care receiver's home screen: one tap to
 * say how they feel, with an optional note. The caregiver sees the answer.
 */

import { useState } from "react";
import { Smile, Meh, Frown } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { type WellnessLevel } from "@/lib/types";
import { playSuccessChime, unlockAudioContext } from "@/lib/audio-chime";

interface MorningWellnessCardProps {
  isLateMorningReminder?: boolean;
}

export function MorningWellnessCard({ isLateMorningReminder = false }: MorningWellnessCardProps) {
  const { data, logWellness, getTodayWellness } = useSahay();
  const [isUpdating, setIsUpdating] = useState(false);
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [noteText, setNoteText] = useState("");

  const todayWellness = getTodayWellness();
  const caregiverName = data.caregiver?.name || "your caregiver";

  const handleSelectLevel = (level: WellnessLevel) => {
    try {
      unlockAudioContext();
      playSuccessChime();
    } catch (e) {
      console.warn("Audio chime error:", e);
    }
    logWellness(level, noteText.trim() || undefined);
    setIsUpdating(false);
    setShowNoteInput(false);
    setNoteText("");
  };

  const wellnessOptions: {
    level: WellnessLevel;
    icon: typeof Smile;
    label: string;
    color: string;
  }[] = [
    {
      level: "great",
      icon: Smile,
      label: "Feeling great",
      color: "text-success",
    },
    {
      level: "okay",
      icon: Meh,
      label: "Doing okay",
      color: "text-warning",
    },
    {
      level: "notGreat",
      icon: Frown,
      label: "Not great",
      color: "text-destructive",
    },
  ];

  // If already checked in today and not currently editing:
  if (todayWellness && !isUpdating) {
    const normalizedLevel: WellnessLevel =
      todayWellness.level === ("not_great" as any)
        ? "notGreat"
        : (todayWellness.level as WellnessLevel);
    const activeConfig =
      wellnessOptions.find((o) => o.level === normalizedLevel) ||
      wellnessOptions[0];
    const ActiveIcon = activeConfig.icon;
    const formattedTime = todayWellness.timestamp
      ? new Date(todayWellness.timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
      : "Earlier today";

    return (
      <div className="w-full mb-2 rounded-xl bg-card border border-border p-3 shrink-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ActiveIcon className={`w-7 h-7 shrink-0 ${activeConfig.color}`} />
            <div className="min-w-0">
              <p className="text-base font-semibold text-foreground truncate">{activeConfig.label}</p>
              <p className="text-sm text-muted-foreground truncate">
                Shared with {caregiverName}, {formattedTime}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              if (todayWellness.note) {
                setNoteText(todayWellness.note);
                setShowNoteInput(true);
              }
              setIsUpdating(true);
            }}
            className="h-11 px-4 rounded-lg text-base font-semibold border border-border transition-colors hover:bg-secondary shrink-0"
          >
            Update
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`w-full mb-2 rounded-xl p-3 border bg-card shrink-0 ${
        isLateMorningReminder ? "border-warning" : "border-border"
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div>
          <h2 className="text-lg font-semibold leading-tight">How are you feeling?</h2>
          {isLateMorningReminder && !isUpdating && (
            <p className="text-sm text-warning">You have not checked in yet today</p>
          )}
        </div>
        {isUpdating && (
          <button
            onClick={() => setIsUpdating(false)}
            className="h-11 px-3 text-base font-medium text-muted-foreground hover:text-foreground"
          >
            Cancel
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {wellnessOptions.map((opt) => {
          const Icon = opt.icon;
          return (
            <button
              key={opt.level}
              onClick={() => handleSelectLevel(opt.level)}
              className="min-h-16 p-2 rounded-lg border border-border bg-background flex flex-col items-center justify-center gap-1 transition-colors touch-manipulation hover:bg-secondary active:bg-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon className={`w-7 h-7 ${opt.color}`} />
              <span className="text-base font-semibold text-center leading-tight">{opt.label}</span>
            </button>
          );
        })}
      </div>

      {showNoteInput ? (
        <div className="mt-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="wellness-note" className="text-base font-medium">
              Add a note, then tap how you feel
            </label>
            <button
              onClick={() => setShowNoteInput(false)}
              aria-label="Hide note"
              className="h-11 shrink-0 px-3 text-base font-medium text-muted-foreground hover:text-foreground"
            >
              Hide
            </button>
          </div>
          <input
            id="wellness-note"
            type="text"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Slept well, knee a little stiff"
            className="h-12 w-full rounded-lg border border-border bg-background px-3 text-base placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      ) : (
        <button
          onClick={() => setShowNoteInput(true)}
          className="mx-auto mt-1 flex h-11 items-center px-3 text-base font-medium text-primary hover:underline"
        >
          Add a note
        </button>
      )}
    </div>
  );
}
