"use client";

/**
 * @file settings-panel.tsx
 * @description The caregiver's account, their pharmacist, and signing out.
 */

import { useState } from "react";
import { NotificationSettings } from "@/components/caregiver/notification-settings";
import { useSahay } from "@/lib/sahay-context";
import { cn } from "@/lib/utils";
import { card, field, PageHeader, primaryButton, quietButton } from "@/components/caregiver/ui";

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const { data, logout, resetApp, updatePharmacist, addPharmacistNote } = useSahay();
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showPharmacistForm, setShowPharmacistForm] = useState(false);
  const [pharmacistName, setPharmacistName] = useState(data.pharmacist?.name || "");
  const [noteMedId, setNoteMedId] = useState("");
  const [pharmacistNote, setPharmacistNote] = useState("");

  const medCount = data.medications.length;

  const handleSavePharmacist = () => {
    updatePharmacist({ name: pharmacistName.trim() || undefined });
    setShowPharmacistForm(false);
  };

  const handleAddPharmacistNote = () => {
    if (!noteMedId || !pharmacistNote.trim()) return;
    addPharmacistNote(noteMedId, pharmacistNote.trim());
    setNoteMedId("");
    setPharmacistNote("");
  };

  return (
    <main className="min-h-screen bg-background">
      <div className="border-b border-border px-6 py-4">
        <div className="mx-auto max-w-lg">
          <PageHeader title="Settings" onBack={onClose} />
        </div>
      </div>

      <div className="mx-auto max-w-lg space-y-6 p-6">
        <section className={cn(card, "p-6")}>
          <h2 className="text-lg font-semibold">{data.caregiver?.name || "Name not recorded"}</h2>
          <p className="text-muted-foreground">
            {data.careReceiver?.name && `Caring for ${data.careReceiver.name} · `}
            {medCount} {medCount === 1 ? "medicine" : "medicines"}
          </p>
        </section>

        <NotificationSettings />

        <section className={cn(card, "p-6")}>
          <h2 className="text-lg font-semibold">Local pharmacist</h2>
          {showPharmacistForm ? (
            <div className="mt-3 space-y-3">
              <input
                type="text"
                value={pharmacistName}
                onChange={(e) => setPharmacistName(e.target.value)}
                placeholder="Pharmacist or pharmacy name"
                aria-label="Pharmacist or pharmacy name"
                className={field}
                autoFocus
              />
              <div className="flex gap-2">
                <button onClick={handleSavePharmacist} className={primaryButton}>
                  Save
                </button>
                <button onClick={() => setShowPharmacistForm(false)} className={quietButton}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <p>{data.pharmacist?.name || "Not added yet"}</p>
              {data.pharmacist?.lastRefillConfirm && (
                <p className="text-sm text-muted-foreground">
                  Last refill{" "}
                  {new Date(data.pharmacist.lastRefillConfirm).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
              )}
              <button
                onClick={() => setShowPharmacistForm(true)}
                className={cn(quietButton, "mt-3")}
              >
                {data.pharmacist?.name ? "Change name" : "Add name"}
              </button>
            </>
          )}

          {medCount > 0 && !showPharmacistForm && (
            <div className="mt-6 border-t border-border pt-6">
              <label htmlFor="pharmacist-note-med" className="mb-2 block font-medium">
                Note down their advice about
              </label>
              <select
                id="pharmacist-note-med"
                value={noteMedId}
                onChange={(e) => setNoteMedId(e.target.value)}
                className={field}
              >
                <option value="">Choose a medicine</option>
                {data.medications.map((med) => (
                  <option key={med.id} value={med.id}>
                    {med.name}
                  </option>
                ))}
              </select>
              {noteMedId && (
                <div className="mt-3 space-y-3">
                  <input
                    type="text"
                    value={pharmacistNote}
                    onChange={(e) => setPharmacistNote(e.target.value)}
                    placeholder="e.g., Take with food"
                    aria-label="Pharmacist note"
                    className={field}
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleAddPharmacistNote}
                      disabled={!pharmacistNote.trim()}
                      className={primaryButton}
                    >
                      Add note
                    </button>
                    <button
                      onClick={() => {
                        setNoteMedId("");
                        setPharmacistNote("");
                      }}
                      className={quietButton}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <section className={cn(card, "divide-y divide-border px-6")}>
          <div className="flex items-center justify-between gap-4 py-5">
            <div>
              <h2 className="font-semibold">Sign out</h2>
              <p className="text-sm text-muted-foreground">
                To use another account. This browser stops getting alerts.
              </p>
            </div>
            <button onClick={logout} className={quietButton}>
              Sign out
            </button>
          </div>

          {/* resetApp only empties the app's memory; nothing is deleted on the server. */}
          <div className="py-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-semibold">Clear this screen</h2>
                <p className="text-sm text-muted-foreground">
                  Nothing is deleted. Your data loads again when you refresh.
                </p>
              </div>
              {!showResetConfirm && (
                <button onClick={() => setShowResetConfirm(true)} className={quietButton}>
                  Clear
                </button>
              )}
            </div>
            {showResetConfirm && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <p className="mr-2">Clear everything shown here?</p>
                <button onClick={resetApp} className={quietButton}>
                  Yes, clear
                </button>
                <button onClick={() => setShowResetConfirm(false)} className={quietButton}>
                  Keep
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
