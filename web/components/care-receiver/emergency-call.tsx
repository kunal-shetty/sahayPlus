"use client";

/**
 * @file emergency-call.tsx
 * @description The care receiver's call screen: one tap to phone an emergency
 * contact, with the primary contact first and the national emergency number
 * always at the bottom.
 */

import { ArrowLeft, Phone } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { cn, EMERGENCY_NUMBER } from "@/lib/utils";

interface EmergencyCallProps {
  isNight?: boolean;
  /** Returns to the home screen. */
  onClose: () => void;
}

export function EmergencyCall({ isNight = false, onClose }: EmergencyCallProps) {
  const { data } = useSahay();

  const contacts = data.emergencyContacts || [];
  const primaryContact = contacts.find((c) => c.isPrimary);
  const otherContacts = contacts.filter((c) => !c.isPrimary);

  return (
    <main className={cn("min-h-dvh bg-background text-foreground", isNight && "dark")}>
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6 sm:px-6">
        <button
          type="button"
          onClick={onClose}
          className="mb-6 flex h-14 w-14 items-center justify-center rounded-xl border border-border bg-card transition-colors touch-manipulation hover:bg-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Go back"
        >
          <ArrowLeft className="h-6 w-6" />
        </button>

        <h1 className="text-3xl font-semibold">Need help?</h1>
        <p className="mb-6 mt-1 text-xl text-muted-foreground">
          {contacts.length > 0 ? "Tap a name to call" : "No contacts yet. Your caregiver can add them."}
        </p>

        {primaryContact && (
          <a
            href={`tel:${primaryContact.phone}`}
            className="flex w-full items-center gap-4 rounded-2xl bg-primary p-6 text-primary-foreground transition-colors touch-manipulation hover:bg-primary/90 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Phone className="h-8 w-8 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-2xl font-semibold break-words">{primaryContact.name}</span>
              <span className="block text-lg">{primaryContact.relationship}</span>
            </span>
          </a>
        )}

        {otherContacts.length > 0 && (
          <ul className="mt-3 space-y-3">
            {otherContacts.map((contact) => (
              <li key={contact.id}>
                <a
                  href={`tel:${contact.phone}`}
                  className="flex w-full items-center gap-4 rounded-2xl border border-border bg-card px-6 py-4 transition-colors touch-manipulation hover:bg-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Phone className="h-6 w-6 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xl font-semibold break-words">{contact.name}</span>
                    <span className="block text-lg text-muted-foreground">{contact.relationship}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto pt-8">
          <p className="mb-2 text-center text-lg text-muted-foreground">For a medical emergency</p>
          <a
            href={`tel:${EMERGENCY_NUMBER}`}
            className="flex w-full items-center justify-center gap-3 rounded-2xl border border-destructive bg-card p-5 text-xl font-semibold text-destructive transition-colors touch-manipulation hover:bg-destructive/10 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Phone className="h-6 w-6" />
            Call {EMERGENCY_NUMBER}
          </a>
        </div>
      </div>
    </main>
  );
}
