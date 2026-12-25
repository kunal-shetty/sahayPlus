"use client";

import { useState } from "react";
import { Check, ChevronRight, Copy, Share2 } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { type CareRoleStatus, type TimeOfDay, timeOfDayLabels } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CareTeam } from "@/components/caregiver/care-team";
import {
  card,
  copyText,
  field,
  page,
  PageHeader,
  primaryButton,
  quietButton,
} from "@/components/caregiver/ui";

const optionClass = (selected: boolean) =>
  cn(
    "flex w-full items-center justify-between gap-4 rounded-lg border p-4 text-left transition-colors",
    selected ? "border-primary bg-primary/10" : "border-border hover:bg-secondary",
  );

/** Who helps, who leads for now, and what the care receiver does alone. */
export default function RolesPage() {
  const {
    data,
    user,
    updateCaregiverStatus,
    setCareReceiverIndependence,
    startHandover,
    endHandover,
    canManage,
  } = useSahay();
  const [awayDays, setAwayDays] = useState(1);
  const [showHandoverSetup, setShowHandoverSetup] = useState(false);
  const [handoverName, setHandoverName] = useState("");
  const [handoverEmail, setHandoverEmail] = useState("");
  const [handoverDays, setHandoverDays] = useState("3");
  const [copiedCode, setCopiedCode] = useState(false);

  const currentStatus = data.caregiver?.roleStatus || "active";
  const awayUntil = data.caregiver?.awayUntil;
  const independentTimes = data.careReceiver?.independentTimes || [];
  const receiverName = data.careReceiver?.name || "Care receiver";
  const handover = data.caregiver?.handover;
  const careCode = data.careReceiver?.careCode || user?.care_code || undefined;
  const handoverCode = handover?.inviteCode || careCode;
  const awayLabel = `${awayDays} ${awayDays === 1 ? "day" : "days"}`;

  const handleStatusChange = (status: CareRoleStatus) => {
    if (status === "away") {
      const until = new Date();
      until.setDate(until.getDate() + awayDays);
      updateCaregiverStatus(status, until.toISOString());
    } else {
      updateCaregiverStatus(status, undefined);
    }
  };

  const toggleIndependentTime = (time: TimeOfDay) => {
    setCareReceiverIndependence(
      independentTimes.includes(time)
        ? independentTimes.filter((t) => t !== time)
        : [...independentTimes, time],
    );
  };

  const handleCopyCode = async () => {
    if (!handoverCode || !(await copyText(handoverCode))) return;
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleStartHandover = () => {
    const end = new Date();
    end.setDate(end.getDate() + parseInt(handoverDays, 10));
    startHandover(handoverName.trim(), end.toISOString(), handoverEmail.trim() || undefined, careCode);
    setShowHandoverSetup(false);
  };

  return (
    <div className={page}>
      <PageHeader
        title="Care roles"
        description="Who helps, and who leads when you are away"
      />

      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-2">
        <div className="space-y-8">
          <CareTeam />

          <section className={cn(card, "p-6")}>
            <h2 className="text-lg font-semibold">Temporary care handover</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Let someone else lead for a few days. It comes back to you when the time is up.
            </p>

            {handover?.isActive ? (
              <div className="space-y-4">
                <div>
                  <p className="font-semibold">Handed to {handover.targetName}</p>
                  <p className="text-sm text-muted-foreground">
                    {handover.endDate
                      ? `Until ${new Date(handover.endDate).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })}`
                      : "No end date recorded"}
                    {handover.secondaryEmail && ` · ${handover.secondaryEmail}`}
                  </p>
                </div>

                {handoverCode && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-secondary p-4">
                    <div>
                      <p className="text-sm text-muted-foreground">Care code</p>
                      <p className="font-mono text-lg font-semibold tracking-wider">{handoverCode}</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={handleCopyCode} className={quietButton}>
                        {copiedCode ? (
                          <Check className="h-4 w-4 text-success" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                        {copiedCode ? "Copied" : "Copy"}
                      </button>
                      <a
                        href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                          `Hi ${handover.targetName}, the Sahay+ care code for ${receiverName} is ${handoverCode}. Sign in to Sahay+ as a caregiver and enter it to join.`,
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={quietButton}
                      >
                        <Share2 className="h-4 w-4" />
                        WhatsApp
                      </a>
                    </div>
                  </div>
                )}

                {canManage && (
                  <button onClick={endHandover} className={quietButton}>
                    Resume full care (end handover)
                  </button>
                )}
              </div>
            ) : !canManage ? (
              <p className="text-muted-foreground">
                Only the primary caregiver can start a handover.
              </p>
            ) : (
              <>
                <button
                  onClick={() => setShowHandoverSetup(!showHandoverSetup)}
                  aria-expanded={showHandoverSetup}
                  className={quietButton}
                >
                  Start a handover
                  <ChevronRight
                    className={cn("h-4 w-4 transition-transform", showHandoverSetup && "rotate-90")}
                  />
                </button>

                {showHandoverSetup && (
                  <div className="mt-6 space-y-4 border-t border-border pt-6">
                    <div>
                      <label htmlFor="handover-name" className="mb-1 block text-sm font-medium">
                        Their name
                      </label>
                      <input
                        id="handover-name"
                        type="text"
                        value={handoverName}
                        onChange={(e) => setHandoverName(e.target.value)}
                        placeholder="e.g., sister, sibling, friend"
                        className={field}
                      />
                    </div>
                    <div>
                      <label htmlFor="handover-email" className="mb-1 block text-sm font-medium">
                        Their email (optional)
                      </label>
                      <input
                        id="handover-email"
                        type="email"
                        value={handoverEmail}
                        onChange={(e) => setHandoverEmail(e.target.value)}
                        placeholder="e.g., sister@example.com"
                        className={field}
                      />
                    </div>
                    <div>
                      <label htmlFor="handover-days" className="mb-1 block text-sm font-medium">
                        For how long
                      </label>
                      <select
                        id="handover-days"
                        value={handoverDays}
                        onChange={(e) => setHandoverDays(e.target.value)}
                        className={field}
                      >
                        <option value="3">3 days</option>
                        <option value="5">5 days</option>
                        <option value="7">1 week</option>
                        <option value="14">2 weeks</option>
                      </select>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      If they are not on the care team yet, share the code above. You approve them
                      before they can see anything.
                    </p>
                    <button
                      onClick={handleStartHandover}
                      disabled={!handoverName.trim()}
                      className={primaryButton}
                    >
                      Confirm handover
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        <div className="space-y-8">
          <section className={cn(card, "p-6")}>
            <h2 className="text-lg font-semibold">Your status</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Reminders and alerts keep coming either way
            </p>
            <div className="space-y-3">
              <button
                onClick={() => handleStatusChange("active")}
                aria-pressed={currentStatus === "active"}
                className={optionClass(currentStatus === "active")}
              >
                <span className="font-semibold">Caring as usual</span>
                {currentStatus === "active" && <Check className="h-5 w-5 text-primary" />}
              </button>

              <div
                className={cn(
                  "rounded-lg border p-4",
                  currentStatus === "away" ? "border-primary bg-primary/10" : "border-border",
                )}
              >
                <div className="flex items-center justify-between gap-4">
                  <p className="font-semibold">
                    Away
                    {currentStatus === "away" &&
                      awayUntil &&
                      ` until ${new Date(awayUntil).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`}
                  </p>
                  {currentStatus === "away" && <Check className="h-5 w-5 text-primary" />}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  <input
                    type="range"
                    min={1}
                    max={14}
                    value={awayDays}
                    onChange={(e) => setAwayDays(Number(e.target.value))}
                    aria-label="Days away"
                    aria-valuetext={awayLabel}
                    className="min-w-40 flex-1 accent-primary"
                  />
                  <button onClick={() => handleStatusChange("away")} className={quietButton}>
                    Mark as away for {awayLabel}
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section className={cn(card, "p-6")}>
            <h2 className="text-lg font-semibold">What {receiverName} does alone</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Times of day when they take their medicines without help. Reminders still ring.
            </p>
            <div className="space-y-3">
              {(Object.keys(timeOfDayLabels) as TimeOfDay[]).map((time) => {
                const isIndependent = independentTimes.includes(time);
                return (
                  <button
                    key={time}
                    onClick={() => toggleIndependentTime(time)}
                    aria-pressed={isIndependent}
                    className={optionClass(isIndependent)}
                  >
                    <span className="font-semibold">{timeOfDayLabels[time]}</span>
                    {isIndependent && <Check className="h-5 w-5 text-primary" />}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
