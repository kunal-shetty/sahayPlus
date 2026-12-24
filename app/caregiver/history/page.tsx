"use client";

import { useMemo, useState } from "react";
import { Printer, Search } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { describeEvent } from "@/lib/types";
import { getLocalMedMeta } from "@/lib/medication-meta";
import { cn, toLocalDateString } from "@/lib/utils";
import { PillIcon } from "@/components/pill-visualizer";
import { card, field, PageHeader, quietButton } from "@/components/caregiver/ui";

/** Who did it, for the API's `care_receiver` as well as the app's `careReceiver`. */
const ACTORS: Record<string, string> = {
  caregiver: "Caregiver",
  careReceiver: "Care receiver",
  care_receiver: "Care receiver",
  pharmacist: "Pharmacist",
};

const DAY_MS = 24 * 60 * 60 * 1000;

function describeDaysAgo(days: number | null) {
  if (days === null) return "Not recorded";
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

/** Doses taken per medicine, and the log of recent events. */
export default function HistoryPage() {
  const { data } = useSahay();
  const [filterType, setFilterType] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const daysRecorded = data.dayClosures.length;

  const medStats = useMemo(() => {
    const today = toLocalDateString();
    return data.medications.map((med) => {
      const times = data.timeline
        .filter(
          (e) => e.type === "medication_taken" && String(e.medicationId) === String(med.id),
        )
        .map((e) => e.timestamp);
      const lastDay = [...times, med.lastTaken]
        .filter((t): t is string => !!t) // toLocalDateString() reads a missing date as today
        .map((t) => toLocalDateString(t))
        .sort()
        .at(-1);
      const daysAgo = med.taken
        ? 0
        : lastDay
          ? Math.max(0, Math.round((Date.parse(today) - Date.parse(lastDay)) / DAY_MS))
          : null;
      const total = med.totalTaken || times.length || (med.taken ? 1 : 0);
      return { med, daysAgo, total, streak: med.streak || (med.taken ? 1 : 0) };
    });
  }, [data.medications, data.timeline]);

  const events = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return data.timeline
      .map((event) => {
        // Events loaded from the server carry only the medicine's id.
        const medicationName =
          event.medicationName ||
          data.medications.find((m) => String(m.id) === String(event.medicationId))?.name;
        return { event, text: describeEvent({ ...event, medicationName }) };
      })
      .filter(
        ({ event, text }) =>
          (filterType === "all" || event.type === filterType) &&
          `${text} ${event.note || ""}`.toLowerCase().includes(query),
      )
      .sort(
        (a, b) =>
          new Date(b.event.timestamp).getTime() - new Date(a.event.timestamp).getTime(),
      );
  }, [data.timeline, data.medications, filterType, searchQuery]);

  return (
    <div className="p-6">
      <div className="mx-auto max-w-6xl space-y-8">
        <PageHeader title="Medication history" description="Doses taken and recent events">
          <button onClick={() => window.print()} className={quietButton}>
            <Printer className="h-4 w-4" />
            Print
          </button>
        </PageHeader>

        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-border bg-border">
          {[
            { label: "Days recorded", value: data.totalDaysTracked },
            { label: "Current streak", value: data.currentStreak },
            { label: "Longest streak", value: data.longestStreak },
          ].map((stat) => (
            <div key={stat.label} className="bg-card p-5">
              <dt className="text-sm text-muted-foreground">{stat.label}</dt>
              <dd className="mt-1 text-3xl font-semibold tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>

        <section className={cn(card, "overflow-hidden")}>
          <h2 className="p-6 pb-4 text-lg font-semibold">By medicine</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr className="border-y border-border">
                  <th className="px-6 py-3 font-medium">Medicine</th>
                  <th className="px-3 py-3 text-right font-medium">Days taken</th>
                  <th className="px-3 py-3 text-right font-medium">Streak</th>
                  <th className="px-6 py-3 text-right font-medium">Last taken</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {medStats.map(({ med, daysAgo, total, streak }) => {
                  const look = getLocalMedMeta(med.id, med.name);
                  return (
                    <tr key={med.id}>
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-3">
                          <PillIcon
                            color={med.color || look?.color}
                            shape={med.shape || look?.shape}
                            className="w-10"
                          />
                          <div>
                            <p className="font-semibold">{med.name}</p>
                            <p className="text-muted-foreground">{med.dosage}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        {daysRecorded > 0
                          ? `${Math.min(total, daysRecorded)} of ${daysRecorded}`
                          : total || "Not recorded"}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {streak} {streak === 1 ? "day" : "days"}
                      </td>
                      <td className="px-6 py-3 text-right">{describeDaysAgo(daysAgo)}</td>
                    </tr>
                  );
                })}
                {medStats.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-muted-foreground">
                      No medicines added yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className={cn(card, "overflow-hidden")}>
          <div className="flex flex-col gap-3 p-6 pb-4 md:flex-row md:items-center md:justify-between">
            <h2 className="text-lg font-semibold">Activity log</h2>
            <div className="flex gap-2 print:hidden">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="search"
                  placeholder="Search"
                  aria-label="Search events"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={cn(field, "h-10 py-0 pl-9 text-sm")}
                />
              </div>
              <select
                aria-label="Filter events"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className={cn(field, "h-10 w-auto py-0 text-sm")}
              >
                <option value="all">All events</option>
                <option value="medication_taken">Medicines taken</option>
                <option value="note_added">Care notes</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr className="border-y border-border">
                  <th className="px-6 py-3 font-medium">Event</th>
                  <th className="px-3 py-3 font-medium">Recorded by</th>
                  <th className="px-6 py-3 text-right font-medium">Date and time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {events.map(({ event, text }) => (
                  <tr key={event.id}>
                    <td className="px-6 py-3">
                      <p className="font-medium">{text}</p>
                      {event.note && event.note !== text && (
                        <p className="text-muted-foreground">{event.note}</p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">
                      {ACTORS[event.actor || ""] || "Not recorded"}
                    </td>
                    <td className="whitespace-nowrap px-6 py-3 text-right text-muted-foreground">
                      {new Date(event.timestamp).toLocaleString("en-IN", {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </td>
                  </tr>
                ))}
                {events.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-6 py-8 text-muted-foreground">
                      {data.timeline.length === 0
                        ? "Nothing recorded yet"
                        : "No events match your search"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
