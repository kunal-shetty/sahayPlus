"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useSahay } from "@/lib/sahay-context";
import {
  type TimeOfDay,
  type Medication,
  timeOfDayLabels,
  formatTime12h,
  describeEvent,
} from "@/lib/types";
import {
  Sun,
  Cloud,
  Moon,
  Plus,
  Check,
  Pencil,
  Settings,
  ShieldAlert,
  Phone,
  MessageCircle,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { getOverdueMeds, type OverdueMedInfo } from "@/lib/overdue-utils";
import { cn, toLocalDateString, SHOW_DEMO_TOOLS } from "@/lib/utils";
import { useRoleGuard } from "@/hooks/use-role-guard";
import {
  playCaregiverEmergencySiren,
  stopCaregiverEmergencySiren,
} from "@/lib/audio-chime";

import { MedicationForm } from "@/components/caregiver/medication-form";
import { SettingsPanel } from "@/components/caregiver/settings-panel";
import { ReceiverSwitcher } from "@/components/caregiver/receiver-switcher";
import { PendingRequestsBanner } from "@/components/caregiver/care-team";
import { CareConfidence } from "@/components/caregiver/care-confidence";
import { DailyClosure } from "@/components/caregiver/daily-closure";
import { CaregiverLayout } from "@/components/caregiver/caregiver-layout";
import { VoiceInput } from "@/components/caregiver/voice-input";
import { pageWidth, primaryButton, quietButton } from "@/components/caregiver/ui";
import { PillIcon } from "@/components/pill-visualizer";
import { CaregiverHomeSkeleton } from "@/components/skeletons";
import { getLocalMedMeta } from "@/lib/medication-meta";

/** Caregiver home: what needs attention, then the day's medicines. */
export default function DashboardPage() {
  const {
    data,
    isLoading,
    isDataLoading,
    sendMessage,
    getTodayWellness,
    getHumanInsights,
    resolveHelpRequest,
    canManage,
    markMedicationTaken,
  } = useSahay();

  const router = useRouter();
  const isAllowed = useRoleGuard();
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingMed, setEditingMed] = useState<Medication | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  // Overdue Medicine Escalation State
  const [acknowledgedOverdueMeds, setAcknowledgedOverdueMeds] = useState<Record<string, string>>({});
  const [sentReminders, setSentReminders] = useState<Record<string, boolean>>({});
  const [simulateOverdue, setSimulateOverdue] = useState(false);

  // Morning Wellness Escalation State
  const [simulateMissingWellness, setSimulateMissingWellness] = useState(false);
  const [acknowledgedMissingWellness, setAcknowledgedMissingWellness] = useState(false);
  const [sentWellnessReminder, setSentWellnessReminder] = useState(false);

  const todayStr = useMemo(() => toLocalDateString(), []);
  const todayWellness = getTodayWellness();

  // Determine if morning wellness check-in is overdue (after 9:45 AM — 15 min grace after 9:30 AM reminder) and missing
  const isWellnessOverdue = useMemo(() => {
    if (acknowledgedMissingWellness) return false;
    if (simulateMissingWellness) return true;
    if (todayWellness) return false;

    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const thresholdMinutes = 9 * 60 + 45; // 9:45 AM (9:30 AM + 15 min grace period)
    return currentMinutes >= thresholdMinutes;
  }, [acknowledgedMissingWellness, simulateMissingWellness, todayWellness]);

  const handleSendWellnessReminder = async () => {
    const careReceiverName = data.careReceiver?.name || "Dad";
    const text = `Hi ${careReceiverName}, just checking in to see how you're feeling today.`;
    await sendMessage(text, true);
    setSentWellnessReminder(true);
  };

  const handleDismissWellnessAlert = () => {
    setAcknowledgedMissingWellness(true);
    setSimulateMissingWellness(false);
  };

  // Emergency SOS Siren State & Auto-Play
  const [isSirenMuted, setIsSirenMuted] = useState(false);
  const activeHelpEvent = useMemo(() => {
    return data.timeline.find(
      (e) => e.type === "help_requested" && !e.note?.includes("resolved")
    );
  }, [data.timeline]);

  // Muting applies to the current SOS only. Keyed on whether one is open, since
  // an event's id changes once the server has saved it.
  const hasActiveHelp = !!activeHelpEvent;
  useEffect(() => {
    if (!hasActiveHelp) setIsSirenMuted(false);
  }, [hasActiveHelp]);

  useEffect(() => {
    if (activeHelpEvent && !isSirenMuted) {
      playCaregiverEmergencySiren();
    } else {
      stopCaregiverEmergencySiren();
    }
    return () => {
      stopCaregiverEmergencySiren();
    };
  }, [activeHelpEvent, isSirenMuted]);

  // The phone asked "Are you okay?" and nobody has answered since.
  const isSafetyCheckUnanswered = useMemo(() => {
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const latest = data.timeline
      .filter((e) => e.type === "safety_check_escalated" || e.type === "safety_check_dismissed")
      .reduce<(typeof data.timeline)[number] | null>(
        (last, e) => (!last || e.timestamp > last.timestamp ? e : last),
        null,
      );
    return latest?.type === "safety_check_escalated" && new Date(latest.timestamp).getTime() > dayAgo;
  }, [data.timeline]);

  // Hydrate acknowledged overdue meds from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem("sahay_acknowledged_overdue");
      if (stored) {
        setAcknowledgedOverdueMeds(JSON.parse(stored));
      }
    } catch {
      // Local storage unavailable or failed
    }
  }, []);

  const overdueMeds: OverdueMedInfo[] = useMemo(() => {
    const detected = getOverdueMeds(data.medications).filter(
      (item) => acknowledgedOverdueMeds[item.medication.id] !== todayStr
    );
    if (detected.length === 0 && simulateOverdue) {
      if (acknowledgedOverdueMeds["simulated_overdue_pill"] !== todayStr) {
        return [
          {
            medication: {
              id: "simulated_overdue_pill",
              name: "Metformin",
              dosage: "500 mg",
              timeOfDay: "morning",
              time: "08:00",
              taken: false,
              lastUpdated: new Date().toISOString(),
            },
            scheduledMinutes: 8 * 60,
            scheduledTimeFormatted: "8:00 AM",
            delayMinutes: 45,
            delayFormatted: "45m late",
          },
        ];
      }
    }
    return detected;
  }, [data.medications, acknowledgedOverdueMeds, todayStr, simulateOverdue]);

  const handleSendReminder = async (item: OverdueMedInfo) => {
    const medName = item.medication.name;
    const careReceiverName = data.careReceiver?.name || "there";
    const text = `Hi ${careReceiverName}, gentle reminder to take your ${medName} (${item.medication.dosage}) when you can.`;
    await sendMessage(text, true);
    setSentReminders((prev) => ({ ...prev, [item.medication.id]: true }));
  };

  const handleDismissOverdueAlert = () => {
    setSimulateOverdue(false);
    setAcknowledgedOverdueMeds((prev) => {
      const updated = { ...prev };
      overdueMeds.forEach((item) => {
        updated[item.medication.id] = todayStr;
      });
      updated["simulated_overdue_pill"] = todayStr;
      try {
        localStorage.setItem("sahay_acknowledged_overdue", JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const groupedMeds: Record<TimeOfDay, Medication[]> = useMemo(() => {
    const grouped: Record<TimeOfDay, Medication[]> = {
      morning: [],
      afternoon: [],
      evening: [],
    };
    data.medications.forEach((med) => {
      if (grouped[med.timeOfDay]) {
        grouped[med.timeOfDay].push(med);
      }
    });
    return grouped;
  }, [data.medications]);

  const timeIcons: Record<TimeOfDay, any> = {
    morning: Sun,
    afternoon: Cloud,
    evening: Moon,
  };

  if (!isAllowed || isLoading || isDataLoading) {
    return (
      <CaregiverLayout>
        <CaregiverHomeSkeleton />
      </CaregiverLayout>
    );
  }

  if (showAddForm || editingMed) {
    return (
      <CaregiverLayout>
        <MedicationForm
          medication={editingMed}
          onClose={() => {
            setShowAddForm(false);
            setEditingMed(null);
          }}
        />
      </CaregiverLayout>
    );
  }
  if (showSettings)
    return (
      <CaregiverLayout>
        <SettingsPanel onClose={() => setShowSettings(false)} />
      </CaregiverLayout>
    );

  const receiverName = data.careReceiver?.name || "Your care receiver";
  const takenCount = data.medications.filter((m) => m.taken).length;
  const lowSupply = data.medications.filter(
    (m) => m.refillDaysLeft !== undefined && m.refillDaysLeft <= 3,
  );
  const firstOverdue = overdueMeds[0];
  const reminderSent = !!firstOverdue && !!sentReminders[firstOverdue.medication.id];

  return (
    <CaregiverLayout>
      <div className={cn(pageWidth, "p-4 md:p-8")}>
        <header className="mb-8 flex min-h-44 flex-col items-start justify-between gap-4 sm:flex-row rounded-2xl bg-[url(/art/hero.svg)] bg-cover bg-center p-5 md:p-7">
          <div>
            <h1 className="text-2xl font-extrabold md:text-4xl">{receiverName}</h1>
            <p className="mt-1 font-medium text-foreground">
              {new Date().toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
              {" · "}
              {canManage ? "You are the primary caregiver" : "You are a caregiver"}
            </p>
            <div className="mt-3">
              <ReceiverSwitcher />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canManage && (
              <button onClick={() => setShowAddForm(true)} className={primaryButton}>
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Add medication</span>
                <span className="sm:hidden">Add</span>
              </button>
            )}
            <button
              onClick={() => setShowSettings(true)}
              aria-label="Settings"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="mb-6 space-y-3 empty:hidden">
          {activeHelpEvent && (
            <section
              role="alert"
              className="flex flex-col gap-4 rounded-xl bg-destructive p-5 text-destructive-foreground xl:flex-row xl:items-center xl:justify-between"
            >
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0" />
                <div>
                  <h2 className="text-xl font-semibold">{receiverName} pressed SOS</h2>
                  <p className="text-sm">
                    {isSirenMuted
                      ? "The siren is off. The alert stays on until you resolve it."
                      : "A siren is playing on this device."}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => router.push("/caregiver/emergency")}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-destructive transition-colors hover:bg-white/90"
                >
                  <Phone className="h-4 w-4" />
                  Call
                </button>
                <button
                  onClick={() => setIsSirenMuted((prev) => !prev)}
                  className={onRedButton}
                >
                  {isSirenMuted ? (
                    <Volume2 className="h-4 w-4" />
                  ) : (
                    <VolumeX className="h-4 w-4" />
                  )}
                  {isSirenMuted ? "Unmute siren" : "Silence siren"}
                </button>
                <button
                  onClick={() => {
                    stopCaregiverEmergencySiren();
                    resolveHelpRequest();
                  }}
                  className={onRedButton}
                >
                  <Check className="h-4 w-4" />
                  Resolve SOS
                </button>
              </div>
            </section>
          )}

          {isSafetyCheckUnanswered && (
            <section
              role="alert"
              className="flex flex-col gap-4 rounded-xl bg-destructive p-5 text-destructive-foreground xl:flex-row xl:items-center xl:justify-between"
            >
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0" />
                <div>
                  <h2 className="text-xl font-semibold">No answer to the safety check</h2>
                  <p className="text-sm">{receiverName} was asked if they are okay and has not replied</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => router.push("/caregiver/emergency")}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-destructive transition-colors hover:bg-white/90"
                >
                  <Phone className="h-4 w-4" />
                  Call now
                </button>
                <button
                  onClick={() => router.push("/caregiver/messages")}
                  className={onRedButton}
                >
                  <MessageCircle className="h-4 w-4" />
                  Message
                </button>
              </div>
            </section>
          )}

          {firstOverdue && (
            <Notice
              title={
                overdueMeds.length === 1
                  ? `${firstOverdue.medication.name} is ${firstOverdue.delayFormatted}`
                  : `${overdueMeds.length} medicines are overdue`
              }
              detail={overdueMeds
                .map((o) =>
                  overdueMeds.length === 1
                    ? `${o.medication.dosage}, due at ${o.scheduledTimeFormatted}`
                    : `${o.medication.name}, ${o.delayFormatted}`,
                )
                .join(" · ")}
              onDismiss={handleDismissOverdueAlert}
            >
              <button
                onClick={() => handleSendReminder(firstOverdue)}
                disabled={reminderSent}
                className={quietButton}
              >
                <MessageCircle className="h-4 w-4" />
                {reminderSent ? "Reminder sent" : "Send reminder"}
              </button>
              <button
                onClick={() => router.push("/caregiver/emergency")}
                className={quietButton}
              >
                <Phone className="h-4 w-4" />
                Call
              </button>
            </Notice>
          )}

          {isWellnessOverdue && (
            <Notice
              title="No morning check-in yet"
              detail={`${receiverName} usually says how they feel by 9:30 AM`}
              onDismiss={handleDismissWellnessAlert}
            >
              <button
                onClick={handleSendWellnessReminder}
                disabled={sentWellnessReminder}
                className={quietButton}
              >
                <MessageCircle className="h-4 w-4" />
                {sentWellnessReminder ? "Message sent" : "Ask how they are"}
              </button>
              <button
                onClick={() => router.push("/caregiver/emergency")}
                className={quietButton}
              >
                <Phone className="h-4 w-4" />
                Call
              </button>
            </Notice>
          )}

          {lowSupply.length > 0 && (
            <Notice
              title={`${lowSupply.map((m) => m.name).join(", ")} running low`}
              detail="3 days or less left"
            >
              <button
                onClick={() => router.push("/caregiver/pharmacist")}
                className={quietButton}
              >
                Order a refill
              </button>
            </Notice>
          )}
        </div>

        <PendingRequestsBanner />

        <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="space-y-8">
            <section className="rounded-2xl border border-border bg-card">
              <div className="flex items-baseline justify-between gap-4 px-5 pb-4 pt-5 md:px-6">
                <h2 className="text-lg font-semibold">Today&apos;s medicines</h2>
                <p className="tabular-nums text-muted-foreground">
                  {takenCount} of {data.medications.length} taken
                </p>
              </div>

              {data.medications.length === 0 && (
                <p className="border-t border-border px-5 py-8 text-muted-foreground md:px-6">
                  {canManage
                    ? "No medicines yet. Add the first one to start the reminders."
                    : "No medicines yet. The primary caregiver can add them."}
                </p>
              )}

              {(Object.keys(timeOfDayLabels) as TimeOfDay[]).map((time) => {
                const meds = groupedMeds[time];
                if (meds.length === 0) return null;
                const Icon = timeIcons[time];
                return (
                  <div key={time} className="border-t border-border px-5 py-4 md:px-6">
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
                      <Icon className="h-4 w-4" />
                      {timeOfDayLabels[time]}
                    </h3>
                    <ul className="divide-y divide-border">
                      {meds.map((med) => {
                        const overdue = overdueMeds.find((o) => o.medication.id === med.id);
                        const look = getLocalMedMeta(med.id, med.name);
                        return (
                          <li key={med.id} className="flex items-center gap-3 py-3 sm:gap-4">
                            <PillIcon
                              color={med.color || look?.color}
                              shape={med.shape || look?.shape}
                              className={cn("w-12", med.taken && "opacity-40")}
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                className={cn(
                                  "truncate font-semibold",
                                  med.taken && "text-muted-foreground",
                                )}
                              >
                                {med.name}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {med.dosage}
                                {med.time && ` · ${formatTime12h(med.time)}`}
                                {overdue && (
                                  <span className="font-medium text-warning">
                                    {" · "}
                                    {overdue.delayFormatted}
                                  </span>
                                )}
                              </p>
                            </div>
                            {med.taken ? (
                              <span className="inline-flex items-center gap-1.5 px-3 text-sm font-medium text-success">
                                <Check className="h-4 w-4" />
                                Taken
                              </span>
                            ) : (
                              <button
                                onClick={() => markMedicationTaken(med.id, true)}
                                aria-label={`Mark ${med.name} as taken`}
                                className={quietButton}
                              >
                                Mark taken
                              </button>
                            )}
                            {canManage && (
                              <button
                                onClick={() => setEditingMed(med)}
                                aria-label={`Edit ${med.name}`}
                                className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}

              <div className="border-t border-border p-5 empty:hidden md:p-6">
                <DailyClosure />
              </div>
            </section>

              {data.timeline.length > 0 && (
                <section className="rounded-2xl border border-border bg-card p-5">
                  <h2 className="mb-2 font-semibold">Recent activity</h2>
                  <ul className="space-y-2 text-sm">
                    {data.timeline.slice(0, 5).map((event) => (
                      <li key={event.id} className="flex justify-between gap-4">
                        <span>{describeEvent(event)}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {formatWhen(event.timestamp)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
          </div>

          <aside className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-1">
            <section className="rounded-2xl border border-border bg-card p-5">
              <h2 className="mb-2 font-semibold">Morning check-in</h2>
              {todayWellness ? (
                <>
                  <img
                    src={`/art/face-${todayWellness.level === "great" ? "great" : todayWellness.level === "okay" ? "okay" : "low"}.svg`}
                    alt=""
                    className="mb-2 h-14 w-14"
                  />
                  <p
                    className={cn(
                      "text-xl font-semibold",
                      todayWellness.level === "great"
                        ? "text-success"
                        : todayWellness.level === "okay"
                          ? "text-warning"
                          : "text-destructive",
                    )}
                  >
                    {todayWellness.level === "great"
                      ? "Feeling great"
                      : todayWellness.level === "okay"
                        ? "Doing okay"
                        : "Not feeling great"}
                  </p>
                  {todayWellness.note && (
                    <p className="mt-1">&ldquo;{todayWellness.note}&rdquo;</p>
                  )}
                  {todayWellness.timestamp && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {formatClock(todayWellness.timestamp)}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-muted-foreground">Nothing recorded today</p>
              )}
              <button onClick={() => router.push("/caregiver/wellness")} className={sideLink}>
                See past check-ins
              </button>
            </section>

            <section className="rounded-2xl border border-border bg-card p-5">
              <CareConfidence />
            </section>

            <section className="rounded-2xl border border-border bg-card p-5">
              <h2 className="mb-2 font-semibold">This week</h2>
              <ul className="space-y-2 text-sm leading-relaxed">
                {getHumanInsights().map((insight) => (
                  <li key={insight}>{insight}</li>
                ))}
              </ul>
              <button onClick={() => router.push("/caregiver/analytics")} className={sideLink}>
                See the full analysis
              </button>
            </section>

            <section className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5">
              <div>
                <h2 className="font-semibold">Record by voice</h2>
                <p className="text-sm text-muted-foreground">
                  Say which medicine was taken
                </p>
              </div>
              <VoiceInput />
            </section>
          </aside>
        </div>

        {SHOW_DEMO_TOOLS && (
          <section className="mt-12 flex flex-wrap items-center gap-2 border-t border-border pt-6 text-sm text-muted-foreground">
            <span className="mr-2">Demo tools</span>
            <button
              onClick={() => {
                setSimulateOverdue((prev) => {
                  const next = !prev;
                  if (next) {
                    setAcknowledgedOverdueMeds((curr) => {
                      const copy = { ...curr };
                      delete copy["simulated_overdue_pill"];
                      return copy;
                    });
                  }
                  return next;
                });
              }}
              aria-pressed={simulateOverdue}
              className={quietButton}
            >
              {simulateOverdue ? "Stop overdue dose" : "Simulate overdue dose"}
            </button>
            <button
              onClick={() => {
                setAcknowledgedMissingWellness(false);
                setSentWellnessReminder(false);
                setSimulateMissingWellness((prev) => !prev);
              }}
              aria-pressed={simulateMissingWellness}
              className={quietButton}
            >
              {simulateMissingWellness ? "Stop missing check-in" : "Simulate missing check-in"}
            </button>
          </section>
        )}
      </div>
    </CaregiverLayout>
  );
}

const onRedButton =
  "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-white/40 px-4 text-sm font-semibold transition-colors hover:bg-white/10";
const sideLink = "mt-2 text-sm font-medium text-primary hover:underline";

function formatClock(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** The time today, the day and time before that. */
function formatWhen(iso: string) {
  if (toLocalDateString(iso) === toLocalDateString()) return formatClock(iso);
  const day = new Date(iso).toLocaleDateString("en-IN", { weekday: "short" });
  return `${day}, ${formatClock(iso)}`;
}

/** Something worth a look today, with its actions on the right. */
function Notice({
  title,
  detail,
  onDismiss,
  children,
}: {
  title: string;
  detail: string;
  onDismiss?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/5 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{detail}</p>
      </div>
      <div className="flex items-center gap-2">
        {children}
        {onDismiss && (
          <button
            onClick={onDismiss}
            aria-label={`Dismiss: ${title}`}
            className="ml-auto rounded-lg p-2 text-muted-foreground transition-colors hover:bg-warning/10 hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </section>
  );
}
