"use client";

/**
 * @file page.tsx
 * @description The Care Receiver's home page.
 * Designed for elderly users, this page provides an extremely simplified interface
 * focused on medication adherence, daily wellness check-ins, and emergency assistance.
 * It features a dynamic theme that automatically switches to a dark "Night Mode"
 * to reduce eye strain and signal a wind-down period.
 */

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSahay } from "@/lib/sahay-context";
import {
  type Medication,
  getCurrentTimeOfDay,
  timeOfDayLabels,
  foodInstructionLabels,
  formatTime12h,
} from "@/lib/types";
import {
  Link2,
  Heart,
  Check,
  Sun,
  SunMoon,
  Cloud,
  Moon,
  Settings,
  Phone,
  LogOut,
  Mic,
  ShieldAlert,
  Bell,
  MessageCircle,
} from "lucide-react";
import { MorningWellnessCard } from "@/components/care-receiver/morning-wellness-card";
import { QuickMessages } from "@/components/care-receiver/quick-messages";
import { EmergencyCall } from "@/components/care-receiver/emergency-call";
import { SafetyCheckPrompt } from "@/components/care-receiver/safety-check-prompt";
import { EmergencySosModal } from "@/components/care-receiver/emergency-sos-modal";
import { IntakeAlarmModal } from "@/components/care-receiver/intake-alarm-modal";
import { VoiceIntakeModal } from "@/components/care-receiver/voice-intake-modal";
import { PillBadge, PillIcon } from "@/components/pill-visualizer";
import { getLocalMedMeta, stripAllMeta } from "@/lib/medication-meta";
import {
  playMedicineChime,
  playLouderMedicineChime,
  stopMedicineChime,
  playSuccessChime,
  unlockAudioContext,
} from "@/lib/audio-chime";
import { CareReceiverHomeSkeleton } from "@/components/skeletons";
import { useRouter } from "next/navigation";
import { cn, toLocalDateString, SHOW_DEMO_TOOLS, EMERGENCY_NUMBER } from "@/lib/utils";
import { useRoleGuard } from "@/hooks/use-role-guard";

/** How long the "Undo this" screen stays up after marking a dose. */
const UNDO_WINDOW_MS = 8000;

const SNOOZE_STORAGE_KEY = "sahay_alarm_snoozed";
const DISMISS_STORAGE_KEY = "sahay_alarm_dismissed";

function readStoredAlarmState<T>(key: string): Record<string, T> {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeStoredAlarmState(key: string, value: Record<string, unknown>) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable (private mode etc.) — alarm state just won't survive a reload
  }
}

/**
 * CareReceiverPage component.
 * Provides the primary interface for the care receiver, featuring large buttons,
 * a clear "next medication" focus, and quick access to emergency help.
 */
export default function CareReceiverPage() {
  const {
    data,
    isLoading,
    isDataLoading,
    markMedicationTaken,
    logout,
    triggerSafetyCheck,
    requestHelp,
    helpDelivery,
    resolveHelpRequest,
    reportOverdueDose,
    dismissChangeIndicator,
    sendMessage,
  } = useSahay();
  const router = useRouter();
  const isAllowed = useRoleGuard("care_receiver");

  /**
   * Sets up a global function on the window object to allow external triggers
   * (e.g., from a motion sensor integration) to initiate a safety check.
   */
  useEffect(() => {
    if (typeof window !== "undefined") {
      (window as any).triggerMotionSafetyCheck = () => {
        triggerSafetyCheck("motion");
      };
    }

    return () => {
      (window as any).triggerMotionSafetyCheck = null;
    };
  }, [triggerSafetyCheck]);

  // UI State
  const [confirmedMed, setConfirmedMed] = useState<Medication | null>(null);
  const [showUndo, setShowUndo] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [showMessages, setShowMessages] = useState(false);
  const [showEmergency, setShowEmergency] = useState(false);
  const [showSosModal, setShowSosModal] = useState(false);
  const [helpRequestedAt, setHelpRequestedAt] = useState<string | null>(null);
  const [selectedMedId, setSelectedMedId] = useState<string | null>(null);

  // Scheduled Medicine Alarm State
  const [alarmMedication, setAlarmMedication] = useState<Medication | null>(null);
  const [isAlarmOverdue, setIsAlarmOverdue] = useState(false);
  /** True while the alarm on screen is a test from Settings, not a real dose. */
  const [isTestAlarm, setIsTestAlarm] = useState(false);
  // Snooze/dismiss survive a reload, otherwise the alarm rings again on refresh.
  const [snoozedMeds, setSnoozedMeds] = useState<Record<string, number>>(() =>
    readStoredAlarmState(SNOOZE_STORAGE_KEY),
  );
  const [dismissedMeds, setDismissedMeds] = useState<Record<string, string>>(() =>
    readStoredAlarmState(DISMISS_STORAGE_KEY),
  );

  useEffect(() => {
    writeStoredAlarmState(SNOOZE_STORAGE_KEY, snoozedMeds);
  }, [snoozedMeds]);

  useEffect(() => {
    writeStoredAlarmState(DISMISS_STORAGE_KEY, dismissedMeds);
  }, [dismissedMeds]);
  const [isAlarmSoundMuted, setIsAlarmSoundMuted] = useState(false);
  const reportedOverdueMedsRef = useRef<Record<string, boolean>>({});

  /** Unlock browser AudioContext on first touch/click */
  useEffect(() => {
    const handleUnlock = () => {
      unlockAudioContext();
    };
    window.addEventListener("click", handleUnlock, { once: true });
    window.addEventListener("touchstart", handleUnlock, { once: true });
    return () => {
      window.removeEventListener("click", handleUnlock);
      window.removeEventListener("touchstart", handleUnlock);
    };
  }, []);

  /**
   * True while SOS or the "Are you okay?" check is on screen. Both live in the
   * home layout, so no other view may replace it until they are closed.
   */
  const isUrgentOpen = showSosModal || data.safetyCheck.status === "pending_check";

  /** Stop an alarm that is already ringing; the scheduler raises it again afterwards. */
  useEffect(() => {
    if (!isUrgentOpen || !alarmMedication) return;
    stopMedicineChime();
    setIsTestAlarm(false);
    setIsAlarmOverdue(false);
    setAlarmMedication(null);
  }, [isUrgentOpen, alarmMedication]);

  /**
   * Active Background Scheduler:
   * Checks every 10 seconds if any untaken medication has reached or passed
   * its scheduled dose time.
   */
  useEffect(() => {
    if (alarmMedication) return; // Alarm is already ringing
    if (isUrgentOpen) return; // Runs again as soon as SOS or the safety check closes

    const checkSchedule = () => {
      const now = new Date();
      const currentHours = now.getHours();
      const currentMinutes = now.getMinutes();
      const nowInMinutes = currentHours * 60 + currentMinutes;
      const todayStr = toLocalDateString(now);
      const nowTs = Date.now();

      const untaken = data.medications.filter((m) => !m.taken);

      for (const med of untaken) {
        // Skip if snoozed and snooze period has not yet expired
        if (snoozedMeds[med.id] && snoozedMeds[med.id] > nowTs) {
          continue;
        }

        // Skip if dismissed today and not actively snoozed
        if (dismissedMeds[med.id] === todayStr && !snoozedMeds[med.id]) {
          continue;
        }

        // Determine scheduled clock time in minutes
        let scheduledMinutes: number | null = null;
        if (med.time) {
          const parts = med.time.split(":");
          if (parts.length >= 2) {
            const h = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10);
            if (!isNaN(h) && !isNaN(m)) {
              scheduledMinutes = h * 60 + m;
            }
          }
        }

        if (scheduledMinutes === null) {
          if (med.timeOfDay === "morning") scheduledMinutes = 8 * 60; // 08:00 AM
          else if (med.timeOfDay === "afternoon") scheduledMinutes = 13 * 60; // 01:00 PM
          else if (med.timeOfDay === "evening") scheduledMinutes = 19 * 60; // 07:00 PM
        }

        // If clock time is at or past scheduled time (within a 3-hour alert window)
        if (
          scheduledMinutes !== null &&
          nowInMinutes >= scheduledMinutes &&
          nowInMinutes <= scheduledMinutes + 180
        ) {
          // Check if 15-minute grace period has passed without confirmation
          const overdue = nowInMinutes >= scheduledMinutes + 15;
          setIsAlarmOverdue(overdue);
          setAlarmMedication(med);
          if (overdue && !reportedOverdueMedsRef.current[med.id]) {
            reportedOverdueMedsRef.current[med.id] = true;
            reportOverdueDose(med.id, nowInMinutes - scheduledMinutes);
          }
          if (!isAlarmSoundMuted) {
            if (overdue) {
              playLouderMedicineChime();
            } else {
              playMedicineChime();
            }
          }
          break;
        }
      }
    };

    checkSchedule();
    const interval = setInterval(checkSchedule, 10000);
    return () => clearInterval(interval);
  }, [data.medications, alarmMedication, isUrgentOpen, snoozedMeds, dismissedMeds, isAlarmSoundMuted, reportOverdueDose]);

  /** User confirms taking the alarm dose */
  const handleAlarmTookIt = () => {
    stopMedicineChime();
    playSuccessChime();
    setIsAlarmOverdue(false);
    if (isTestAlarm) {
      // A test alarm must never record a real dose
      setIsTestAlarm(false);
      setAlarmMedication(null);
      return;
    }
    if (alarmMedication) {
      reportedOverdueMedsRef.current[alarmMedication.id] = false;
      markMedicationTaken(alarmMedication.id, true);
      setConfirmedMed(alarmMedication);
      setShowUndo(true);
      setAlarmMedication(null);
    }
  };

  /** User snoozes the dose for 10 minutes */
  const handleAlarmSnooze = () => {
    stopMedicineChime();
    setIsAlarmOverdue(false);
    if (isTestAlarm) {
      setIsTestAlarm(false);
      setAlarmMedication(null);
      return;
    }
    if (alarmMedication) {
      const tenMinutesLater = Date.now() + 10 * 60 * 1000;
      setSnoozedMeds((prev) => ({
        ...prev,
        [alarmMedication.id]: tenMinutesLater,
      }));
      setAlarmMedication(null);
    }
  };

  /** User dismisses the alarm for now */
  const handleAlarmDismiss = () => {
    stopMedicineChime();
    setIsAlarmOverdue(false);
    if (isTestAlarm) {
      setIsTestAlarm(false);
      setAlarmMedication(null);
      return;
    }
    if (alarmMedication) {
      const todayStr = toLocalDateString();
      setDismissedMeds((prev) => ({
        ...prev,
        [alarmMedication.id]: todayStr,
      }));
      setAlarmMedication(null);
    }
  };

  /** Test button to preview the full-screen alarm and chime immediately */
  const handleTestAlarm = () => {
    const medToTest = (selectedMedId && data.medications.find((m) => m.id === selectedMedId)) || nextMed || data.medications[0] || {
      id: "demo_pill",
      name: "Metformin",
      dosage: "500 mg",
      timeOfDay: "morning" as const,
      time: "08:00",
      color: "yellow" as const,
      shape: "oval" as const,
      foodInstruction: "after_meal" as const,
      simpleExplanation: "Take 1 tablet with a glass of water after breakfast",
      taken: false,
      lastUpdated: new Date().toISOString(),
    };
    setShowSettings(false);
    setIsTestAlarm(true);
    setIsAlarmOverdue(false);
    setAlarmMedication(medToTest);
    unlockAudioContext();
    if (!isAlarmSoundMuted) {
      playMedicineChime();
    }
  };

  /** Check if an active unresolved help request was triggered today */
  useEffect(() => {
    const today = toLocalDateString();
    const activeHelp = (data.timeline || []).find(
      (e) =>
        e.type === "help_requested" &&
        !e.note?.includes("resolved") &&
        toLocalDateString(e.timestamp) === today,
    );
    if (activeHelp) {
      if (helpRequestedAt !== activeHelp.timestamp) {
        setHelpRequestedAt(activeHelp.timestamp);
      }
    } else {
      if (helpRequestedAt !== null) {
        setHelpRequestedAt(null);
      }
    }
  }, [data.timeline, helpRequestedAt]);

  const isHelpUnsent =
    helpDelivery === "sending" || helpDelivery === "failed" || helpDelivery === "not_linked";
  const isHelpActive = !!helpRequestedAt || isHelpUnsent;
  const helpStatus =
    helpDelivery === "failed"
      ? "Not sent yet, still trying. Please call."
      : helpDelivery === "not_linked"
        ? "Not sent, no caregiver is linked. Please call."
        : helpDelivery === "sending"
          ? "Sending to your caregiver"
          : "Sent to your caregiver";

  const handleRequestHelp = () => {
    setShowSosModal(true);
  };

  /** Called by the SOS modal as soon as the countdown ends. */
  const handleSosDispatch = () => {
    requestHelp();
  };

  /** Called later, if/when the phone's location becomes available. */
  const handleSosLocation = ({ latitude, longitude }: { latitude: number; longitude: number }) =>
    sendMessage(
      `My location: https://maps.google.com/?q=${latitude.toFixed(5)},${longitude.toFixed(5)}`,
    );

  const handleDismissHelp = () => {
    setHelpRequestedAt(null);
    setShowSosModal(false);
    resolveHelpRequest();
  };

  /** Theme state: 'light', 'dark', or 'auto' (automatic night mode). */
  const [theme, setTheme] = useState<"light" | "dark" | "auto">("auto");

  /** Restore theme preference from localStorage on mount. */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem("sahay_receiver_theme");
    if (saved === "light" || saved === "dark" || saved === "auto") {
      setTheme(saved);
    }
  }, []);

  /** Updates the theme preference and persists it to localStorage. */
  const updateTheme = (next: "light" | "dark" | "auto") => {
    setTheme(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("sahay_receiver_theme", next);
    }
  };

  const hour = new Date().getHours();
  const isAutoNight = hour >= 21 || hour < 6;
  const isNight = theme === "dark" || (theme === "auto" && isAutoNight);

  const currentTimeOfDay = getCurrentTimeOfDay();

  /**
   * Determines the next medication that needs to be taken.
   * Prioritizes medications for the current time of day, then follows
   * the natural sequence (morning -> afternoon -> evening).
   */
  const getNextMedication = useCallback((): Medication | null => {
    const pendingMeds = data.medications.filter((m) => !m.taken);
    if (pendingMeds.length === 0) return null;

    const currentTimeMeds = pendingMeds.filter(
      (m) => m.timeOfDay === currentTimeOfDay,
    );
    if (currentTimeMeds.length > 0) return currentTimeMeds[0];

    const timeOrder = ["morning", "afternoon", "evening"];
    for (const time of timeOrder) {
      const timeMeds = pendingMeds.filter((m) => m.timeOfDay === time);
      if (timeMeds.length > 0) return timeMeds[0];
    }

    return pendingMeds[0];
  }, [data.medications, currentTimeOfDay]);

  const nextMed = getNextMedication();
  const allDone =
    data.medications.length > 0 && data.medications.every((m) => m.taken);

  const pendingMeds = useMemo(
    () => data.medications.filter((m) => !m.taken),
    [data.medications]
  );

  const activeMed = useMemo(() => {
    if (selectedMedId) {
      const selected = pendingMeds.find((m) => m.id === selectedMedId);
      if (selected) return selected;
    }
    return nextMed;
  }, [selectedMedId, pendingMeds, nextMed]);

  /** Marks the current medication as taken and triggers a temporary undo state. */
  const handleTookIt = () => {
    const medToTake = activeMed || nextMed;
    if (medToTake) {
      markMedicationTaken(medToTake.id, true);
      setConfirmedMed(medToTake);
      setShowUndo(true);
      setSelectedMedId(null);
    }
  };

  /** Reverts a medication marking if the user accidentally tapped "I took it". */
  const handleUndo = () => {
    if (confirmedMed) {
      markMedicationTaken(confirmedMed.id, false);
      setConfirmedMed(null);
      setShowUndo(false);
    }
  };

  /** Timer to automatically clear the undo state and confirmation screen. */
  useEffect(() => {
    if (showUndo) {
      const timer = setTimeout(() => {
        setShowUndo(false);
        setConfirmedMed(null);
      }, UNDO_WINDOW_MS);
      return () => clearTimeout(timer);
    }
  }, [showUndo]);

  const timeIcons = {
    morning: Sun,
    afternoon: Cloud,
    evening: Moon,
  };

  /** Returns a time-appropriate greeting. */
  const getGreeting = () => {
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  };

  if (!isAllowed || isLoading || isDataLoading) {
    return <CareReceiverHomeSkeleton />;
  }

  /** Full-Screen Medication Alarm View */
  if (alarmMedication && !isUrgentOpen) {
    return (
      <IntakeAlarmModal
        medication={alarmMedication}
        isNight={isNight}
        isOverdue={isAlarmOverdue}
        onTookIt={handleAlarmTookIt}
        onSnooze={handleAlarmSnooze}
        onDismiss={handleAlarmDismiss}
        onToggleSound={(muted) => {
          setIsAlarmSoundMuted(muted);
          if (muted) {
            stopMedicineChime();
          } else {
            playMedicineChime();
          }
        }}
        isMuted={isAlarmSoundMuted}
      />
    );
  }

  if (showMessages && !isUrgentOpen) {
    return <QuickMessages isNight={isNight} dueMedication={activeMed} onClose={() => setShowMessages(false)} />;
  }

  if (showEmergency && !isUrgentOpen) {
    return <EmergencyCall isNight={isNight} onClose={() => setShowEmergency(false)} />;
  }

  /** Settings: appearance, care code and sign out. */
  if (showSettings && !isUrgentOpen) {
    return (
      <main className={cn("min-h-dvh bg-background text-foreground", isNight && "dark")}>
        <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6 sm:px-6">
          <h1 className="mb-6 text-2xl font-semibold">Settings</h1>

          <h2 id="appearance-label" className="mb-2 text-lg font-semibold">
            Appearance
          </h2>
          <div role="group" aria-labelledby="appearance-label" className="grid grid-cols-3 gap-2">
            {themeOptions.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => updateTheme(value)}
                aria-pressed={theme === value}
                className={cn(
                  "flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border bg-card text-lg font-medium transition-colors touch-manipulation hover:bg-secondary",
                  focusRing,
                  theme === value ? "border-primary ring-1 ring-primary" : "border-border",
                )}
              >
                <Icon className={cn("h-6 w-6", theme === value ? "text-primary" : "text-muted-foreground")} />
                {label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-base text-muted-foreground">
            Auto is dark from 9 PM to 6 AM.
          </p>

          <div className="mt-8 space-y-3">
            <button type="button" onClick={() => router.push("/care-code")} className={settingsButton}>
              <Link2 className="h-6 w-6 shrink-0 text-muted-foreground" />
              Share my care code
            </button>
            <button
              type="button"
              onClick={() => {
                logout();
                router.push("/login");
              }}
              className={settingsButton}
            >
              <LogOut className="h-6 w-6 shrink-0 text-muted-foreground" />
              Sign out
            </button>
          </div>

          {SHOW_DEMO_TOOLS && (
            <section className="mt-8 border-t border-border pt-6">
              <h2 className="mb-3 text-base text-muted-foreground">Demo tools</h2>
              <div className="space-y-3">
                <button type="button" onClick={handleTestAlarm} className={settingsButton}>
                  <Bell className="h-6 w-6 shrink-0 text-muted-foreground" />
                  Test the medicine alarm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowSettings(false);
                    unlockAudioContext();
                    setShowVoiceModal(true);
                  }}
                  className={settingsButton}
                >
                  <Mic className="h-6 w-6 shrink-0 text-muted-foreground" />
                  Test voice
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerSafetyCheck("manual");
                    setShowSettings(false);
                  }}
                  className={settingsButton}
                >
                  <Heart className="h-6 w-6 shrink-0 text-muted-foreground" />
                  Simulate a safety check
                </button>
              </div>
            </section>
          )}

          <div className="mt-auto pt-8">
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className={cn(
                "w-full rounded-xl bg-primary px-6 py-4 text-xl font-semibold text-primary-foreground transition-colors touch-manipulation hover:bg-primary/90",
                focusRing,
              )}
            >
              Go back
            </button>
          </div>
        </div>
      </main>
    );
  }

  /** Confirmation screen shown immediately after marking a med as taken. */
  if (showUndo && confirmedMed && !isUrgentOpen) {
    return (
      <main
        className={cn(
          "flex min-h-dvh flex-col items-center justify-center bg-background p-6 text-center text-foreground",
          isNight && "dark",
        )}
      >
        <div className="w-full max-w-md">
          <Check className="mx-auto mb-6 h-20 w-20 text-success" />
          <h1 className="mb-3 text-3xl font-semibold text-balance">Noted. Take care.</h1>
          <p className="mb-8 text-xl text-muted-foreground">
            {confirmedMed.name} marked as taken
          </p>

          <button
            type="button"
            onClick={handleUndo}
            className={cn(
              "rounded-xl border border-border bg-card px-8 py-4 text-xl font-medium transition-colors touch-manipulation hover:bg-secondary",
              focusRing,
            )}
          >
            Undo this
          </button>

          <div className="mx-auto mt-8 h-1.5 max-w-xs overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full bg-primary animate-countdown"
              style={{ animationDuration: `${UNDO_WINDOW_MS}ms` }}
            />
          </div>
        </div>
      </main>
    );
  }

  const primaryContact = data.emergencyContacts?.find((c) => c.isPrimary && c.phone);
  const doneCount = data.medications.filter((m) => m.taken).length;
  const isFineCheckedIn =
    toLocalDateString(data.lastFineCheckIn) === toLocalDateString();
  const currentHour = new Date().getHours();
  const currentMinute = new Date().getMinutes();
  const isPastLateMorning = currentHour > 9 || (currentHour === 9 && currentMinute >= 30);
  const isLateMorningReminder = !isFineCheckedIn && isPastLateMorning;

  const activeMeta = activeMed ? getLocalMedMeta(activeMed.id, activeMed.name) : null;
  const activeImage = activeMed?.imageUrl || activeMeta?.imageUrl;
  const activeColor = activeMed?.color || activeMeta?.color || "yellow";
  const activeShape = activeMed?.shape || activeMeta?.shape || "oval";
  const activeExplanation =
    activeMed?.simpleExplanation ||
    activeMeta?.simpleExplanation ||
    stripAllMeta(activeMed?.notes) ||
    "Take as your doctor told you";
  const ActiveTimeIcon = (activeMed && timeIcons[activeMed.timeOfDay]) || Sun;

  /*
   * The middle of the screen scrolls; "I took it" and the help buttons stay
   * fixed at the bottom, so they are always reachable, also when every
   * medicine is taken or none are set up yet.
   */
  return (
    <main
      className={cn(
        "flex h-dvh flex-col overflow-hidden bg-background text-foreground safe-top safe-bottom",
        isNight && "dark",
      )}
    >
      {data.lastChangeNotifiedAt && (
        <div className="shrink-0 border-b border-border bg-secondary">
          <div className="mx-auto flex max-w-md items-center justify-between gap-3 px-4 py-1">
            <p className="text-base font-medium">Your medicines changed today</p>
            <button
              type="button"
              onClick={dismissChangeIndicator}
              className={cn("h-11 shrink-0 rounded-lg px-3 text-base font-semibold text-primary hover:underline", focusRing)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <header className="shrink-0 px-4 py-2 sm:py-3">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">{getGreeting()}</p>
            <h1 className="truncate text-xl font-semibold leading-tight">
              {data.careReceiver?.name || "Your care"}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {SHOW_DEMO_TOOLS && (
              <button
                type="button"
                onClick={handleTestAlarm}
                className={headerButton}
                aria-label="Test medicine reminder"
              >
                <Bell className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className={headerButton}
              aria-label="Settings"
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-1">
        <div className="mx-auto flex min-h-full w-full max-w-md flex-col">
          {isHelpActive && (
            <div
              role="status"
              className="mb-2 flex shrink-0 items-center gap-3 rounded-xl border border-destructive bg-card p-3"
            >
              <ShieldAlert className="h-6 w-6 shrink-0 text-destructive" />
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold leading-tight text-destructive">
                  {helpDelivery === "failed" || helpDelivery === "not_linked"
                    ? "Help alert not sent"
                    : "Help alert active"}
                </p>
                <p className="text-sm text-muted-foreground">{helpStatus}</p>
              </div>
              <button
                type="button"
                onClick={handleDismissHelp}
                className={cn(
                  "h-11 shrink-0 rounded-lg border border-border px-4 text-base font-semibold transition-colors touch-manipulation hover:bg-secondary",
                  focusRing,
                )}
              >
                I&apos;m okay
              </button>
            </div>
          )}

          <MorningWellnessCard isLateMorningReminder={isLateMorningReminder} />

          {activeMed ? (
            <>
              {/* Which of today's remaining medicines to show */}
              {pendingMeds.length > 1 && (
                <div className="mb-2 shrink-0 overflow-x-auto p-1 no-scrollbar">
                  {/* Auto margins rather than justify-center, which would cut off the first item when the row scrolls. */}
                  <div className="mx-auto flex w-max gap-2">
                    {pendingMeds.map((med) => {
                      const isSelected = activeMed.id === med.id;
                      const medMeta = getLocalMedMeta(med.id, med.name);
                      return (
                        <button
                          key={med.id}
                          type="button"
                          onClick={() => setSelectedMedId(med.id)}
                          aria-pressed={isSelected}
                          className={cn(
                            "flex h-12 items-center gap-2 rounded-lg border bg-card px-3 text-base font-medium transition-colors touch-manipulation",
                            focusRing,
                            isSelected
                              ? "border-primary ring-1 ring-primary"
                              : "border-border text-muted-foreground hover:bg-secondary",
                          )}
                        >
                          <PillIcon
                            color={med.color || medMeta?.color}
                            shape={med.shape || medMeta?.shape}
                            className="w-7"
                          />
                          <span className="max-w-36 truncate">{med.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <section className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-border bg-card p-4 text-center">
                <p className="mb-2 flex items-center gap-2 text-base font-medium text-muted-foreground">
                  <ActiveTimeIcon className="h-5 w-5" />
                  {timeOfDayLabels[activeMed.timeOfDay]}
                  {activeMed.time && ` at ${formatTime12h(activeMed.time)}`}
                </p>

                {activeImage ? (
                  <>
                    <div className="h-32 w-32 overflow-hidden rounded-xl border border-border bg-white sm:h-40 sm:w-40">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeImage}
                        alt={activeMed.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <PillBadge color={activeColor} shape={activeShape} className="mt-1" />
                  </>
                ) : (
                  <>
                    <PillIcon color={activeColor} shape={activeShape} className="w-28" />
                    <PillBadge color={activeColor} shape={activeShape} />
                  </>
                )}

                <h2 className="mt-2 max-w-full text-2xl font-semibold leading-tight break-words">
                  {activeMed.name}
                </h2>
                <p className="mt-1 text-lg text-muted-foreground">
                  {activeMed.dosage}
                  {activeMed.foodInstruction && ` · ${foodInstructionLabels[activeMed.foodInstruction]}`}
                </p>
                <p className="mt-3 w-full border-t border-border pt-3 text-lg font-medium leading-snug">
                  {activeExplanation}
                </p>
                {activeMed.pharmacistNote && (
                  <p className="mt-2 w-full text-base text-muted-foreground">
                    Pharmacist: {activeMed.pharmacistNote}
                  </p>
                )}
              </section>
            </>
          ) : (
            <div className="flex flex-1 flex-col justify-center">
              <div className="rounded-2xl border border-border bg-card p-6 text-center">
                {allDone && <Check className="mx-auto mb-3 h-12 w-12 text-success" />}
                <h2 className="mb-1 text-2xl font-semibold text-balance">
                  {allDone ? "You are all caught up" : "No medicines yet"}
                </h2>
                <p className="text-lg text-muted-foreground">
                  {allDone
                    ? "No more medicine to take today."
                    : "They appear here once your caregiver adds them."}
                </p>
              </div>

              {allDone && (
                <section className="mt-2 rounded-2xl border border-border bg-card px-4 py-3">
                  <h3 className="text-base font-semibold">
                    Today&apos;s medicines ({doneCount} of {data.medications.length} taken)
                  </h3>
                  <ul className="divide-y divide-border">
                    {data.medications.map((med) => (
                      <li key={med.id} className="flex items-center gap-3 py-2">
                        <Check className="h-5 w-5 shrink-0 text-success" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-base font-semibold">{med.name}</p>
                          <p className="truncate text-sm text-muted-foreground">{med.dosage}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => markMedicationTaken(med.id, false)}
                          aria-label={`Undo ${med.name}`}
                          className={cn(
                            "h-11 shrink-0 rounded-lg border border-border px-4 text-base font-medium transition-colors touch-manipulation hover:bg-secondary",
                            focusRing,
                          )}
                        >
                          Undo
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto w-full max-w-md shrink-0 space-y-2 px-4 py-2">
        {activeMed && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleTookIt}
              className={cn(
                "flex min-h-16 flex-1 items-center justify-center gap-3 rounded-xl bg-primary px-6 text-2xl font-semibold text-primary-foreground transition-colors touch-manipulation hover:bg-primary/90",
                focusRing,
              )}
            >
              <Check className="h-7 w-7" />
              I took it
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudioContext();
                setShowVoiceModal(true);
              }}
              className={cn(
                "flex w-16 shrink-0 items-center justify-center rounded-xl border border-border bg-card transition-colors touch-manipulation hover:bg-secondary",
                focusRing,
              )}
              aria-label="Say which medicine you took"
            >
              <Mic className="h-7 w-7 text-primary" />
            </button>
          </div>
        )}

        {/*
          SOS starts the 10-second countdown and alerts the caregiver. While an
          alert is active, tapping it again never cancels it: it opens the call
          screen instead. Cancelling is only done with "I'm okay" above.
        */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setShowMessages(true)}
            aria-label="Message caregiver"
            className={cn(bottomButton, "border-border bg-card hover:bg-secondary")}
          >
            <MessageCircle className="h-6 w-6 shrink-0" />
            Message
          </button>
          <button
            type="button"
            onClick={() => setShowEmergency(true)}
            className={cn(bottomButton, "border-border bg-card hover:bg-secondary")}
          >
            <Phone className="h-6 w-6 shrink-0" />
            Call help
          </button>
          <button
            type="button"
            onClick={isHelpActive ? () => setShowEmergency(true) : handleRequestHelp}
            aria-label={isHelpActive ? `${helpStatus}. Call someone` : "Emergency SOS"}
            className={cn(
              bottomButton,
              isHelpActive
                ? "border-warning bg-warning text-warning-foreground"
                : "border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90",
            )}
          >
            <ShieldAlert className="h-6 w-6 shrink-0" />
            {isHelpActive ? "Call someone" : "Emergency SOS"}
          </button>
        </div>
      </div>

      <VoiceIntakeModal
        isOpen={showVoiceModal}
        onClose={() => setShowVoiceModal(false)}
        medications={data.medications}
        nextMed={activeMed || nextMed}
        onConfirmDose={(medId) => {
          const med = data.medications.find((m) => m.id === medId) || activeMed || nextMed;
          markMedicationTaken(medId, true);
          if (med) {
            setConfirmedMed(med);
            setShowUndo(true);
          }
        }}
      />
      <SafetyCheckPrompt />

      {/* Emergency SOS, with ten seconds to cancel */}
      <EmergencySosModal
        isOpen={showSosModal}
        // Closing the modal never resolves an alert by itself: a false alarm is
        // cancelled before anything is sent, and "I am safe now" uses onSafe.
        onCancel={() => setShowSosModal(false)}
        onDispatch={handleSosDispatch}
        delivery={helpDelivery}
        onLocation={handleSosLocation}
        onSafe={handleDismissHelp}
        primaryContactName={primaryContact?.name || `Emergency (${EMERGENCY_NUMBER})`}
        primaryContactPhone={primaryContact?.phone || EMERGENCY_NUMBER}
      />
    </main>
  );
}

const themeOptions = [
  { value: "light", label: "Light", icon: Sun },
  { value: "auto", label: "Auto", icon: SunMoon },
  { value: "dark", label: "Dark", icon: Moon },
] as const;

const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-ring";
const settingsButton = `flex min-h-14 w-full items-center gap-3 rounded-xl border border-border bg-card px-5 text-left text-lg font-medium transition-colors touch-manipulation hover:bg-secondary ${focusRing}`;
const headerButton = `flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-card transition-colors touch-manipulation hover:bg-secondary ${focusRing}`;
const bottomButton = `flex min-h-18 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-center text-base font-semibold leading-tight transition-colors touch-manipulation ${focusRing}`;
