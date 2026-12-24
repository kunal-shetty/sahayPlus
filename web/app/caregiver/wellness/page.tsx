"use client";

import { useState } from "react";
import { Smile, Meh, Frown, Plus, MessageCircle, Pencil, X } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import type { WellnessLevel } from "@/lib/types";
import { cn, toLocalDateString } from "@/lib/utils";
import {
  card,
  field,
  iconButton,
  PageHeader,
  primaryButton,
  quietButton,
  Segmented,
} from "@/components/caregiver/ui";

const LEVELS: Record<
  WellnessLevel,
  { icon: typeof Smile; label: string; short: string; color: string; bar: string }
> = {
  great: { icon: Smile, label: "Feeling great", short: "Great", color: "text-success", bar: "bg-success" },
  okay: { icon: Meh, label: "Doing okay", short: "Okay", color: "text-warning", bar: "bg-warning" },
  notGreat: {
    icon: Frown,
    label: "Not feeling great",
    short: "Not great",
    color: "text-destructive",
    bar: "bg-destructive",
  },
};
const LEVEL_KEYS = Object.keys(LEVELS) as WellnessLevel[];

/** sahay-context fills this in when a check-in has no note. Nobody said it, so it is not quoted. */
const FILLER_NOTE = "Checked in as doing fine";
const realNote = (note?: string) => (note === FILLER_NOTE ? undefined : note);

export default function WellnessPage() {
  const { data, getWellnessTrend, getTodayWellness, logWellness, sendMessage } =
    useSahay();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedLevel, setSelectedLevel] = useState<WellnessLevel | null>(null);
  const [noteText, setNoteText] = useState("");
  const [historyFilter, setHistoryFilter] = useState<"all" | WellnessLevel>("all");
  const [scope, setScope] = useState<"week" | "all">("week");
  const [reminderSent, setReminderSent] = useState(false);

  const todayWellness = getTodayWellness();
  const allEntries = getWellnessTrend();
  const careReceiverName = data.careReceiver?.name || "your care receiver";

  const now = new Date();
  const past7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(now.getDate() - (6 - i));
    const date = toLocalDateString(d);
    const isToday = i === 6;
    return {
      date,
      isToday,
      weekday: isToday ? "Today" : d.toLocaleDateString("en-IN", { weekday: "short" }),
      dayMonth: d.toLocaleDateString("en-IN", { month: "short", day: "numeric" }),
      entry: allEntries.find((e) => e.date === date),
    };
  });
  const daysRecorded = past7Days.filter((day) => day.entry).length;

  const weekEntries = allEntries.filter(
    (e) => (e.date || toLocalDateString(e.timestamp)) >= past7Days[0].date,
  );
  const scopeEntries = scope === "week" ? weekEntries : allEntries;
  const filteredHistory = allEntries.filter(
    (e) => historyFilter === "all" || e.level === historyFilter,
  );

  const handleOpenModal = () => {
    // Nothing is preselected on a new check-in, so a level is always a choice.
    setSelectedLevel(todayWellness?.level ?? null);
    setNoteText(realNote(todayWellness?.note) || "");
    setIsModalOpen(true);
  };

  const handleSaveCheckIn = () => {
    if (!selectedLevel) return;
    logWellness(selectedLevel, noteText.trim() || undefined);
    setIsModalOpen(false);
  };

  const handleSendReminder = () => {
    sendMessage(
      `Hi ${data.careReceiver?.name || "there"}, just checking in to see how you are feeling today.`,
      true,
    );
    setReminderSent(true);
    setTimeout(() => setReminderSent(false), 5000);
  };

  return (
    <div className="p-6">
      <div className="mx-auto max-w-6xl space-y-8">
        <PageHeader
          title="Wellness tracking"
          description={`How each day started for ${careReceiverName}`}
        >
          <button onClick={handleOpenModal} className={primaryButton}>
            {todayWellness ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {todayWellness ? "Update today's check-in" : "Record wellness check-in"}
          </button>
        </PageHeader>

        <section
          className={cn(
            card,
            "flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between",
          )}
        >
          <div>
            <h2 className="text-sm text-muted-foreground">
              Today
              {todayWellness?.timestamp &&
                `, ${new Date(todayWellness.timestamp).toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                })}`}
            </h2>
            {todayWellness ? (
              <>
                <p className={cn("text-2xl font-semibold", LEVELS[todayWellness.level]?.color)}>
                  {LEVELS[todayWellness.level]?.label ?? "Not recorded"}
                </p>
                {realNote(todayWellness.note) && (
                  <p className="mt-1 max-w-prose">&ldquo;{todayWellness.note}&rdquo;</p>
                )}
              </>
            ) : (
              <>
                <p className="text-xl font-semibold">Nothing recorded yet</p>
                <p className="mt-1 text-muted-foreground">
                  {careReceiverName} can check in from their screen, or you can record it after
                  speaking with them.
                </p>
              </>
            )}
          </div>
          {!todayWellness && (
            <button
              onClick={handleSendReminder}
              disabled={reminderSent}
              className={cn(quietButton, "self-start sm:self-auto")}
            >
              <MessageCircle className="h-4 w-4" />
              {reminderSent ? "Message sent" : "Ask how they are"}
            </button>
          )}
        </section>

        <section className={cn(card, "p-6")}>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">Past 7 days overview</h2>
            <p className="text-sm tabular-nums text-muted-foreground">
              {daysRecorded} of 7 days recorded
            </p>
          </div>
          <ol className="grid grid-cols-7">
            {past7Days.map((day) => {
              const level = day.entry && LEVELS[day.entry.level];
              const Icon = level?.icon;
              return (
                <li key={day.date} className="flex flex-col items-center gap-1 py-2 text-center">
                  <span
                    className={cn(
                      "text-sm",
                      day.isToday ? "font-semibold" : "text-muted-foreground",
                    )}
                  >
                    {day.weekday}
                  </span>
                  <span className="text-xs text-muted-foreground">{day.dayMonth}</span>
                  <span className="mt-2 flex h-7 items-center">
                    {level && Icon ? (
                      <Icon role="img" aria-label={level.label} className={cn("h-7 w-7", level.color)} />
                    ) : (
                      <span className="text-muted-foreground">
                        <span aria-hidden>–</span>
                        <span className="sr-only">Not recorded</span>
                      </span>
                    )}
                  </span>
                  {level && (
                    <span className={cn("hidden text-sm font-medium sm:block", level.color)}>
                      {level.short}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-3">
          <section className={cn(card, "p-6")}>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">How often</h2>
              <Segmented
                label="Period"
                value={scope}
                onChange={setScope}
                options={[
                  { value: "week", label: "7 days" },
                  { value: "all", label: "All" },
                ]}
              />
            </div>
            {scopeEntries.length === 0 ? (
              <p className="text-muted-foreground">
                {scope === "week" ? "No check-ins in the past 7 days" : "No check-ins yet"}
              </p>
            ) : (
              <dl className="space-y-4">
                {LEVEL_KEYS.map((key) => {
                  const count = scopeEntries.filter((e) => e.level === key).length;
                  return (
                    <div key={key}>
                      <div className="flex justify-between text-sm">
                        <dt>{LEVELS[key].label}</dt>
                        <dd className="tabular-nums text-muted-foreground">
                          {count} of {scopeEntries.length}
                        </dd>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
                        <div
                          className={cn("h-full", LEVELS[key].bar)}
                          style={{ width: `${(count / scopeEntries.length) * 100}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </dl>
            )}
          </section>

          <section className={cn(card, "lg:col-span-2")}>
            <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
              <h2 className="text-lg font-semibold">All check-ins</h2>
              <Segmented
                label="Show check-ins"
                value={historyFilter}
                onChange={setHistoryFilter}
                options={[
                  { value: "all" as "all" | WellnessLevel, label: "All" },
                  ...LEVEL_KEYS.map((key) => ({ value: key, label: LEVELS[key].short })),
                ]}
              />
            </div>
            <ul className="max-h-[32rem] divide-y divide-border overflow-y-auto border-t border-border px-6">
              {filteredHistory.map((entry) => {
                const date = new Date(entry.timestamp || entry.date);
                return (
                  <li key={entry.id} className="flex justify-between gap-4 py-4">
                    <div className="min-w-0">
                      <p className={cn("font-semibold", LEVELS[entry.level]?.color)}>
                        {LEVELS[entry.level]?.label ?? "Not recorded"}
                      </p>
                      {realNote(entry.note) && (
                        <p className="mt-0.5">&ldquo;{entry.note}&rdquo;</p>
                      )}
                    </div>
                    <p className="shrink-0 text-sm tabular-nums text-muted-foreground">
                      {date.toLocaleDateString("en-IN", {
                        month: "short",
                        day: "numeric",
                        year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
                      })}
                    </p>
                  </li>
                );
              })}
              {filteredHistory.length === 0 && (
                <li className="py-8 text-muted-foreground">
                  {allEntries.length === 0 ? "No check-ins yet" : "No check-ins at this level"}
                </li>
              )}
            </ul>
          </section>
        </div>
      </div>

      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="check-in-title"
          onKeyDown={(e) => e.key === "Escape" && setIsModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className={cn(card, "max-h-full w-full max-w-lg overflow-y-auto p-6")}>
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 id="check-in-title" className="text-xl font-semibold">
                  {todayWellness ? "Update check-in" : "Record check-in"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  How is {careReceiverName} feeling today?
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                aria-label="Close"
                className={cn(iconButton, "-mr-2 -mt-1")}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-6 grid grid-cols-3 gap-3">
              {LEVEL_KEYS.map((key, i) => {
                const Icon = LEVELS[key].icon;
                const isSelected = selectedLevel === key;
                return (
                  <button
                    key={key}
                    type="button"
                    autoFocus={i === 0}
                    onClick={() => setSelectedLevel(key)}
                    aria-pressed={isSelected}
                    className={cn(
                      "flex flex-col items-center gap-2 rounded-lg border p-4 text-sm font-semibold transition-colors",
                      isSelected
                        ? "border-primary bg-primary/10"
                        : "border-border hover:bg-secondary",
                    )}
                  >
                    <Icon className={cn("h-7 w-7", LEVELS[key].color)} />
                    {LEVELS[key].short}
                  </button>
                );
              })}
            </div>

            <label htmlFor="check-in-note" className="mb-2 block text-sm font-medium">
              Note (optional)
            </label>
            <textarea
              id="check-in-note"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="e.g. Spoke on the phone, knee still hurts"
              rows={3}
              className={cn(field, "mb-6 resize-none")}
            />

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setIsModalOpen(false)} className={quietButton}>
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCheckIn}
                disabled={!selectedLevel}
                className={primaryButton}
              >
                Save check-in
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
