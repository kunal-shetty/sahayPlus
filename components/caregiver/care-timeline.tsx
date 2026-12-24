"use client";

/**
 * @file care-timeline.tsx
 * @description Everything recorded lately, newest first and grouped by day,
 * with search and a filter for medicines, alerts and notes.
 */

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { describeEvent, type TimelineEvent, type TimelineEventType } from "@/lib/types";
import { cn, toLocalDateString } from "@/lib/utils";
import { card, field, PageHeader, quietButton, Segmented } from "@/components/caregiver/ui";

type Filter = "all" | "medicines" | "alerts" | "notes";

const FILTER_TYPES: Record<Exclude<Filter, "all">, TimelineEventType[]> = {
  medicines: [
    "medication_taken",
    "medication_skipped",
    "voice_confirmed",
    "dose_changed",
    "medication_added",
    "medication_removed",
    "refill_noted",
  ],
  alerts: [
    "help_requested",
    "safety_check_triggered",
    "safety_check_escalated",
    "medication_skipped",
  ],
  notes: ["note_added", "check_in", "fine_check_in", "wellness_logged", "safety_check_dismissed"],
};

/** Colour only for the events someone should look at. */
const EVENT_COLORS: Partial<Record<TimelineEventType, string>> = {
  medication_skipped: "text-warning",
  safety_check_triggered: "text-warning",
  safety_check_escalated: "text-destructive",
  help_requested: "text-destructive",
};

function matchesFilter(event: TimelineEvent, filter: Filter) {
  if (filter === "all") return true;
  return FILTER_TYPES[filter].includes(event.type) || (filter === "notes" && !!event.note);
}

/** `day` is a YYYY-MM-DD date in the app's timezone. */
function formatDay(day: string) {
  if (day === toLocalDateString()) return "Today";
  if (day === toLocalDateString(Date.now() - 24 * 60 * 60 * 1000)) return "Yesterday";
  return new Date(`${day}T12:00:00`).toLocaleDateString("en-IN", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function CareTimeline() {
  const { data } = useSahay();
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const days = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const groups = new Map<string, { event: TimelineEvent; text: string }[]>();
    [...(data.timeline || [])]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .forEach((event) => {
        // Events loaded from the server carry only the medicine's id.
        const medicationName =
          event.medicationName ||
          data.medications.find((m) => String(m.id) === String(event.medicationId))?.name;
        const text = describeEvent({ ...event, medicationName });
        if (!matchesFilter(event, filter)) return;
        if (!`${text} ${event.note || ""}`.toLowerCase().includes(query)) return;
        const day = toLocalDateString(event.timestamp);
        groups.set(day, [...(groups.get(day) || []), { event, text }]);
      });
    return [...groups];
  }, [data.timeline, data.medications, filter, searchQuery]);

  const isFiltered = !!searchQuery.trim() || filter !== "all";

  return (
    <div className="p-6">
      <div className="mx-auto max-w-4xl space-y-8">
        <PageHeader title="Care timeline" description="Recent doses, notes and alerts, newest first" />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              aria-label="Search the timeline"
              className={cn(field, "h-10 py-0 pl-9")}
            />
          </div>
          <Segmented<Filter>
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All" },
              { value: "medicines", label: "Medicines" },
              { value: "alerts", label: "Alerts" },
              { value: "notes", label: "Notes" },
            ]}
          />
        </div>

        {days.length === 0 ? (
          <div className={cn(card, "p-6")}>
            <p className="font-semibold">
              {isFiltered ? "Nothing matches" : "Nothing recorded yet"}
            </p>
            {isFiltered ? (
              <button
                onClick={() => {
                  setSearchQuery("");
                  setFilter("all");
                }}
                className={cn(quietButton, "mt-4")}
              >
                Show everything
              </button>
            ) : (
              <p className="mt-1 text-muted-foreground">
                Doses, notes and alerts appear here as they happen
              </p>
            )}
          </div>
        ) : (
          days.map(([day, items]) => (
            <section key={day}>
              <h2 className="mb-2 font-semibold">{formatDay(day)}</h2>
              <ul className={cn(card, "divide-y divide-border px-6")}>
                {items.map(({ event, text }) => (
                  <li key={event.id} className="flex gap-4 py-3">
                    <span className="w-20 shrink-0 text-sm leading-6 tabular-nums text-muted-foreground">
                      {formatTime(event.timestamp)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={cn("font-medium", EVENT_COLORS[event.type])}>{text}</p>
                      {event.note && event.note !== text && (
                        <p className="text-muted-foreground">{event.note}</p>
                      )}
                    </div>
                    {(event.actor === "caregiver" || event.actor === "pharmacist") && (
                      <span className="shrink-0 text-sm leading-6 text-muted-foreground">
                        {event.actor === "pharmacist" ? "Pharmacist" : "Caregiver"}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
