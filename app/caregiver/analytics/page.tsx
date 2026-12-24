"use client";

import { useSahay } from "@/lib/sahay-context";
import {
  calculateConfidence,
  formatTime12h,
  getConfidenceMessage,
  timeOfDayLabels,
} from "@/lib/types";
import { getLocalMedMeta } from "@/lib/medication-meta";
import { PillIcon } from "@/components/pill-visualizer";
import { computeHabitPatternInsights } from "@/lib/overdue-utils";

/**
 * Analytics Page
 * Comprehensive oversight of care adherence and wellness trends.
 */
export default function AnalyticsPage() {
  const { data, getWeeklyAdherence, getMedicationStats } = useSahay();

  const weeklyData = getWeeklyAdherence();
  const confidence = calculateConfidence(data.timeline, data.dayClosures);
  const confidenceMessage = getConfidenceMessage(confidence);
  const habitInsights = computeHabitPatternInsights(data.medications, data.timeline, 7);

  const totalTaken = weeklyData.reduce((sum, d) => sum + d.taken, 0);
  const totalPossible = weeklyData.reduce((sum, d) => sum + d.total, 0);
  const adherencePercent =
    totalPossible > 0 ? Math.round((totalTaken / totalPossible) * 100) : 0;

  return (
    <div className="p-6">
      <header className="flex items-center justify-between mb-8 max-w-6xl mx-auto">
        <div className="flex items-center gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Care insights</h1>
            <p className="text-muted-foreground text-sm">
              Which doses are taken, and when they slip
            </p>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto space-y-8">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border lg:grid-cols-4">
          {[
            { label: "Weekly adherence", value: totalPossible > 0 ? `${adherencePercent}%` : "–", note: `${totalTaken} of ${totalPossible} doses` },
            { label: "Current streak", value: data.currentStreak, note: data.currentStreak === 1 ? "day" : "days" },
            { label: "Longest streak", value: data.longestStreak || 0, note: data.longestStreak === 1 ? "day" : "days" },
            { label: "Care confidence", value: null, note: confidenceMessage },
          ].map((stat) => (
            <div key={stat.label} className="bg-card p-5">
              <dt className="text-sm text-muted-foreground">{stat.label}</dt>
              {stat.value !== null && (
                <dd className="mt-1 text-3xl font-semibold tabular-nums">{stat.value}</dd>
              )}
              <dd className={stat.value === null ? "mt-1 text-lg font-semibold" : "text-sm text-muted-foreground"}>
                {stat.note}
              </dd>
            </div>
          ))}
        </dl>

        <section className="rounded-2xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold">Doses taken, past 7 days</h2>
          <div className="mt-6 flex h-56 gap-3 sm:gap-6">
            {weeklyData.map((day, i) => {
              const percent = day.total > 0 ? Math.min(100, (day.taken / day.total) * 100) : 0;
              const isToday = i === weeklyData.length - 1;
              return (
                <div key={i} className="flex flex-1 flex-col items-center gap-2 text-sm">
                  <span className="tabular-nums text-muted-foreground">
                    {day.total > 0 ? `${day.taken}/${day.total}` : "–"}
                  </span>
                  <div className="relative w-full max-w-16 flex-1 border-b border-border">
                    <div
                      className={`absolute inset-x-0 bottom-0 rounded-t ${isToday ? "bg-primary" : "bg-primary/35"}`}
                      style={{ height: `${percent}%` }}
                    />
                  </div>
                  <span className={isToday ? "font-semibold" : "text-muted-foreground"}>{day.day}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">Habit pattern insights &amp; delay analytics</h2>
            <p className="text-sm text-muted-foreground">
              {habitInsights.overallStabilityScore === null
                ? "No doses recorded in the past 7 days"
                : `${habitInsights.overallStabilityScore}% on time overall`}
            </p>
          </div>

          <dl className="mt-4 divide-y divide-border">
            {(["morning", "afternoon", "evening"] as const).map((key) => {
              const slot = habitInsights.slots[key];
              const late = slot.status === "needs_attention" || slot.severeDelayCount > 0;
              return (
                <div key={key} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-4 sm:grid-cols-[12rem_1fr_auto]">
                  <dt className="font-medium">{slot.label}</dt>
                  <dd className="order-last col-span-2 text-sm text-muted-foreground sm:order-none sm:col-span-1">
                    {slot.totalScheduled === 0
                      ? "No medicines at this time"
                      : slot.totalTaken === 0
                        ? "No doses recorded"
                        : slot.delayedCount > 0
                          ? `${slot.delayedCount} ${slot.delayedCount === 1 ? "dose" : "doses"} more than 15 minutes late, ${slot.avgDelayMinutes} minutes on average`
                          : "Taken within 15 minutes of the set time"}
                  </dd>
                  <dd className={`text-xl font-semibold tabular-nums ${late ? "text-warning" : ""}`}>
                    {slot.totalTaken === 0 ? "–" : `${slot.consistencyRate}%`}
                  </dd>
                </div>
              );
            })}
          </dl>

          <h3 className="mt-6 font-semibold">Proactive schedule recommendations</h3>
          <ul className="mt-2 space-y-2">
            {habitInsights.proactiveRecommendations.map((rec) => (
              <li key={rec}>{rec}</li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted-foreground">
            Generated from rolling 7-day intake timestamps vs scheduled doses
          </p>
        </section>

        <section className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="flex flex-wrap items-baseline justify-between gap-2 p-6 pb-4">
            <h2 className="text-lg font-semibold">By medicine</h2>
            <p className="text-sm text-muted-foreground">
              {data.medications.filter((m) => m.taken).length} of {data.medications.length} taken today
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr className="border-y border-border">
                  <th className="px-6 py-3 font-medium">Medicine</th>
                  <th className="px-3 py-3 font-medium">Time</th>
                  <th className="px-3 py-3 text-right font-medium">Adherence</th>
                  <th className="px-3 py-3 text-right font-medium">Streak</th>
                  <th className="px-3 py-3 text-right font-medium">Doses taken</th>
                  <th className="px-6 py-3 text-right font-medium">Supply</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.medications.map((med) => {
                  const stats = getMedicationStats(med.id);
                  const look = getLocalMedMeta(med.id, med.name);
                  const low = med.refillDaysLeft !== undefined && med.refillDaysLeft <= 7;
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
                      <td className="px-3 py-3">
                        {med.time ? formatTime12h(med.time) : timeOfDayLabels[med.timeOfDay]}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold">{data.dayClosures.length > 0 ? `${stats.adherenceRate ?? 0}%` : "–"}</td>
                      <td className="px-3 py-3 text-right">
                        {stats.streak} {stats.streak === 1 ? "day" : "days"}
                      </td>
                      <td className="px-3 py-3 text-right">{stats.total}</td>
                      <td className={`px-6 py-3 text-right ${low ? "font-semibold text-warning" : ""}`}>
                        {med.refillDaysLeft === undefined
                          ? "Not tracked"
                          : `${med.refillDaysLeft} ${med.refillDaysLeft === 1 ? "day" : "days"}`}
                      </td>
                    </tr>
                  );
                })}
                {data.medications.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-muted-foreground">
                      No medicines added yet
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
