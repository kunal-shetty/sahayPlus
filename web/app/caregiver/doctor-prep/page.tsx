"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, Mail, MessageCircle, Printer } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import {
  foodInstructionLabels,
  formatTime12h,
  timeOfDayLabels,
  type Medication,
  type TimeOfDay,
  type WellnessLevel,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  card,
  copyText,
  PageHeader,
  primaryButton,
  quietButton,
  Segmented,
} from "@/components/caregiver/ui";

const LEVEL_LABELS: Record<WellnessLevel, string> = {
  great: "Great",
  okay: "Okay",
  notGreat: "Not great",
};
const NOT_RECORDED = "Not recorded";
const ALLERGIES = "not recorded in Sahay+, please ask";
const FOOD_CAVEAT =
  "“After meal” was filled in automatically by earlier versions of Sahay+, so please confirm food timing.";
const NO_CHANGES =
  "None logged in Sahay+ for this period. Please ask about earlier changes.";

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function describeSchedule(med: Medication) {
  const slot = timeOfDayLabels[med.timeOfDay];
  return med.time ? `${formatTime12h(med.time)}, ${slot.toLowerCase()}` : slot;
}

/**
 * A summary to hand to a doctor. Everything on it comes from what was recorded
 * in the chosen period; anything missing says so instead of showing a default.
 */
export default function DoctorPrepPage() {
  const { data, user, getDoctorPrepData } = useSahay();
  const [daysRange, setDaysRange] = useState<7 | 14 | 30>(7);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  const cutoff = Date.now() - daysRange * 24 * 60 * 60 * 1000;
  const inRange = (iso: string) => new Date(iso).getTime() >= cutoff;
  const newestFirst = (a: string, b: string) => new Date(b).getTime() - new Date(a).getTime();
  const medicineName = (id?: string) =>
    data.medications.find((m) => String(m.id) === String(id))?.name;

  const patientName = data.careReceiver?.name || "Name not recorded";
  const caregiverName = data.caregiver?.name || user?.name || NOT_RECORDED;
  const contact =
    data.emergencyContacts?.find((c) => c.isPrimary) || data.emergencyContacts?.[0];
  const contactLine = contact
    ? `${contact.name}${contact.relationship ? ` (${contact.relationship})` : ""}, ${contact.phone}`
    : NOT_RECORDED;

  // getDoctorPrepData falls back to today's doses and to older entries when the
  // period is empty. The report only uses what falls inside the period.
  const { adherenceRate, adherenceDetail } = getDoctorPrepData(daysRange);
  const { taken, scheduled, closedDays } = adherenceDetail ?? { taken: 0, scheduled: 0, closedDays: 0 };
  const hasDoses =
    closedDays > 0 ||
    data.timeline.some(
      (e) =>
        (e.type === "medication_taken" || e.type === "medication_skipped") && inRange(e.timestamp),
    );
  const dosesValue = hasDoses ? `${adherenceRate}%` : NOT_RECORDED;
  // Days with no record are not in the percentage, so say how many it covers.
  const dosesDetail = !hasDoses
    ? "No doses recorded in this period"
    : closedDays > 0
      ? `${taken} of ${scheduled} doses, on ${closedDays} of ${daysRange} days with records`
      : `${taken} of ${scheduled} logged doses only, no full day recorded`;

  const checkIns = (data.wellnessEntries || [])
    .filter((w) => inRange(w.timestamp || w.date))
    .sort((a, b) => newestFirst(a.timestamp || a.date, b.timestamp || b.date));
  const checkInSummary = (Object.keys(LEVEL_LABELS) as WellnessLevel[])
    .map((level) => ({ level, count: checkIns.filter((w) => w.level === level).length }))
    .filter(({ count }) => count > 0)
    .map(({ level, count }) => `${count} ${LEVEL_LABELS[level].toLowerCase()}`)
    .join(", ");

  const changes = data.timeline
    .filter((e) => e.type === "dose_changed" && inRange(e.timestamp))
    .sort((a, b) => newestFirst(a.timestamp, b.timestamp))
    .map((e) => ({
      id: e.id,
      date: formatDay(e.timestamp),
      title: e.medicationName || medicineName(e.medicationId) || "Medicine not recorded",
      note: e.note || "Dose changed",
    }));

  const notes = (data.contextualNotes || [])
    .filter((n) => inRange(n.createdAt))
    .sort((a, b) => newestFirst(a.createdAt, b.createdAt))
    .map((n) => ({
      id: n.id,
      date: formatDay(n.createdAt),
      title: medicineName(n.linkedTo?.id),
      note: n.text,
    }));

  const usesDefaultFood = data.medications.some((m) => m.foodInstruction === "after_meal");
  const slotCounts = (Object.keys(timeOfDayLabels) as TimeOfDay[])
    .map((slot) => ({
      slot,
      count: data.medications.filter((m) => m.timeOfDay === slot).length,
    }))
    .filter(({ count }) => count > 0)
    .map(({ slot, count }) => `${count} ${timeOfDayLabels[slot].toLowerCase()}`)
    .join(", ");

  const foodLabel = (med: Medication) =>
    med.foodInstruction ? foodInstructionLabels[med.foodInstruction] : NOT_RECORDED;

  const generateShareText = () => {
    const bullets = (lines: string[], empty: string) =>
      (lines.length > 0 ? lines : [empty]).map((line) => `• ${line}`).join("\n");

    return [
      `*Care summary, last ${daysRange} days*`,
      `Patient: ${patientName}`,
      `Allergies: ${ALLERGIES}`,
      `Prepared by: ${caregiverName}`,
      `Emergency contact: ${contactLine}`,
      `Date: ${formatDay(new Date().toISOString())}`,
      "",
      "*Current medicines*",
      bullets(
        data.medications.map(
          (m) =>
            `${m.name}, ${m.dosage}. ${describeSchedule(m)}. Food: ${foodLabel(m).toLowerCase()}`,
        ),
        "None entered",
      ),
      ...(usesDefaultFood ? [FOOD_CAVEAT] : []),
      "",
      "*Summary*",
      `• Doses taken: ${dosesValue} (${dosesDetail})`,
      `• Morning check-ins: ${checkInSummary || NOT_RECORDED}`,
      "",
      "*Dose changes*",
      bullets(
        changes.map((c) => `${c.date}, ${c.title}: ${c.note}`),
        NO_CHANGES,
      ),
      "",
      "*Notes from the caregiver*",
      bullets(
        notes.map((n) => `${n.date}${n.title ? `, ${n.title}` : ""}: ${n.note}`),
        "None recorded",
      ),
      "",
      "Sent from Sahay+",
    ].join("\n");
  };

  const handleCopy = async () => {
    setCopyState((await copyText(generateShareText())) ? "copied" : "failed");
    setTimeout(() => setCopyState("idle"), 2500);
  };

  const handleWhatsAppShare = () => {
    const text = encodeURIComponent(generateShareText());
    window.open(`https://api.whatsapp.com/send?text=${text}`, "_blank", "noopener,noreferrer");
  };

  const handleEmailShare = () => {
    const subject = encodeURIComponent(`Care summary for ${patientName}, last ${daysRange} days`);
    const body = encodeURIComponent(generateShareText());
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  return (
    <div className="p-6 print:p-0">
      <div className="mx-auto max-w-4xl space-y-8 print:max-w-full print:space-y-4">
        <div className="print:hidden">
          <PageHeader
            title="Doctor visit prep"
            description="A summary to print or send before an appointment"
          >
            <button onClick={handleCopy} className={quietButton}>
              {copyState === "copied" ? (
                <Check className="h-4 w-4 text-success" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copyState === "copied" ? "Copied" : copyState === "failed" ? "Could not copy" : "Copy"}
            </button>
            <button onClick={handleWhatsAppShare} className={quietButton}>
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </button>
            <button onClick={handleEmailShare} className={quietButton}>
              <Mail className="h-4 w-4" />
              Email
            </button>
            <button onClick={() => window.print()} className={primaryButton}>
              <Printer className="h-4 w-4" />
              Print
            </button>
          </PageHeader>
        </div>

        <div className="print:hidden">
          <Segmented<7 | 14 | 30>
            label="Period"
            value={daysRange}
            onChange={setDaysRange}
            options={([7, 14, 30] as const).map((r) => ({ value: r, label: `${r} days` }))}
          />
        </div>

        <section className={cn(card, "break-inside-avoid overflow-hidden")}>
          <div className="flex flex-col justify-between gap-4 p-6 sm:flex-row">
            <div>
              <h2 className="text-2xl font-semibold">{patientName}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Last {daysRange} days, prepared on {formatDay(new Date().toISOString())}
              </p>
              {/* The app has no allergy field, so the report must not imply an answer. */}
              <p className="mt-3 text-sm">
                <span className="font-semibold">Allergies:</span> {ALLERGIES}
              </p>
            </div>
            <dl className="space-y-3 text-sm sm:text-right">
              <div>
                <dt className="text-muted-foreground">Prepared by</dt>
                <dd className="font-semibold">{caregiverName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Emergency contact</dt>
                <dd className="font-semibold">{contactLine}</dd>
              </div>
            </dl>
          </div>

          <dl className="grid grid-cols-1 gap-px border-t border-border bg-border sm:grid-cols-3 print:grid-cols-3">
            <Stat label="Doses taken" value={dosesValue} detail={dosesDetail} />
            <Stat
              label="Morning check-ins"
              value={checkIns.length > 0 ? checkIns.length : NOT_RECORDED}
              detail={checkInSummary || "None in this period"}
            />
            <Stat
              label="Medicines"
              value={data.medications.length}
              detail={slotCounts || "None entered"}
            />
          </dl>
        </section>

        <section className={cn(card, "break-inside-avoid overflow-hidden")}>
          <div className="p-6 pb-4">
            <h2 className="text-lg font-semibold">Current active medications &amp; regimen</h2>
            <p className="text-sm text-muted-foreground">
              As entered by the caregiver.{usesDefaultFood && ` ${FOOD_CAVEAT}`}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr className="border-y border-border">
                  <th className="px-6 py-3 font-medium">Medicine</th>
                  <th className="px-3 py-3 font-medium">Dose</th>
                  <th className="px-3 py-3 font-medium">Time</th>
                  <th className="px-3 py-3 font-medium">Food</th>
                  <th className="px-6 py-3 text-right font-medium">Supply</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.medications.map((med) => (
                  <tr key={med.id}>
                    <td className="px-6 py-3 font-semibold">{med.name}</td>
                    <td className="px-3 py-3">{med.dosage}</td>
                    <td className="px-3 py-3">{describeSchedule(med)}</td>
                    <td className="px-3 py-3">{foodLabel(med)}</td>
                    <td
                      className={cn(
                        "px-6 py-3 text-right",
                        med.refillDaysLeft !== undefined &&
                          med.refillDaysLeft <= 7 &&
                          "font-semibold text-warning",
                      )}
                    >
                      {med.refillDaysLeft === undefined
                        ? "Not tracked"
                        : `${med.refillDaysLeft} ${med.refillDaysLeft === 1 ? "day" : "days"} left`}
                    </td>
                  </tr>
                ))}
                {data.medications.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-muted-foreground">
                      No medicines entered
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <ReportList title="Dose changes" items={changes} empty={NO_CHANGES} />

        <ReportList
          title="Notes from the caregiver"
          items={notes}
          empty="None recorded in this period"
        />

        <ReportList
          title="Morning check-ins"
          items={checkIns.map((w) => ({
            id: w.id,
            date: formatDay(w.timestamp || w.date),
            title: LEVEL_LABELS[w.level] ?? NOT_RECORDED,
            note: w.note,
          }))}
          empty="None recorded in this period"
        />

        {/* Space to write in during the appointment, on paper only. */}
        <section className={cn(card, "hidden break-inside-avoid p-6 print:block")}>
          <h2 className="font-semibold">Doctor&apos;s notes</h2>
          <div className="mt-10 border-b border-border" />
          <div className="mt-10 border-b border-border" />
          <div className="mt-10 border-b border-border" />
          <div className="mt-10 grid grid-cols-2 gap-8 text-sm">
            <p className="border-t border-border pt-2">Signature</p>
            <p className="border-t border-border pt-2">Next appointment</p>
          </div>
        </section>

        <p className="text-sm text-muted-foreground">
          Made by Sahay+ from what the family recorded. It is not a medical diagnosis.
        </p>
      </div>
    </div>
  );
}

function Stat({ label, value, detail }: { label: string; value: ReactNode; detail: string }) {
  return (
    <div className="bg-card p-6">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
      <dd className="text-sm text-muted-foreground">{detail}</dd>
    </div>
  );
}

function ReportList({
  title,
  items,
  empty,
}: {
  title: string;
  items: { id: string; date: string; title?: string; note?: string }[];
  empty: string;
}) {
  return (
    <section className={cn(card, "p-6")}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-2 text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {items.map((item) => (
            <li key={item.id} className="flex gap-4 py-3">
              <span className="w-24 shrink-0 text-sm tabular-nums text-muted-foreground">
                {item.date}
              </span>
              <div className="min-w-0">
                {item.title && <p className="font-semibold">{item.title}</p>}
                {item.note && <p>{item.note}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
