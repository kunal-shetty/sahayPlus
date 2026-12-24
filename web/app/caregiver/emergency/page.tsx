"use client";

import { useState } from "react";
import { Phone, Plus, Star, Trash2 } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { cn, EMERGENCY_NUMBER } from "@/lib/utils";
import {
  card,
  dangerButton,
  field,
  iconButton,
  PageHeader,
  primaryButton,
  quietButton,
} from "@/components/caregiver/ui";

const STEPS = [
  {
    action: "Check breathing and response",
    detail: `If either is wrong, call ${EMERGENCY_NUMBER} first.`,
  },
  {
    action: "Call the primary contact",
    detail: "The family member or doctor who leads on care.",
  },
  {
    action: "Have the medicine list ready",
    detail: "Names and doses are on the Doctor prep page.",
  },
  {
    action: "Tell the other contacts",
    detail: "Work down the list on this page.",
  },
];

/** Who to call in an emergency, and what to do first. */
export default function EmergencyPage() {
  const { data, addEmergencyContact, removeEmergencyContact, setPrimaryContact, canManage } =
    useSahay();

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newRelationship, setNewRelationship] = useState("");

  const contacts = data.emergencyContacts || [];
  const primaryContacts = contacts.filter((c) => c.isPrimary);
  const otherContacts = contacts.filter((c) => !c.isPrimary);

  const handleAdd = () => {
    if (!newName.trim() || !newPhone.trim()) return;
    addEmergencyContact({
      name: newName.trim(),
      phone: newPhone.trim(),
      relationship: newRelationship.trim(),
      isPrimary: contacts.length === 0,
    });
    setNewName("");
    setNewPhone("");
    setNewRelationship("");
    setShowAddForm(false);
  };

  return (
    <div className="p-6">
      <div className="mx-auto max-w-6xl space-y-8">
        <PageHeader title="Emergency center" description="Who to call, and what to do first">
          {canManage && !showAddForm && (
            <button onClick={() => setShowAddForm(true)} className={quietButton}>
              <Plus className="h-4 w-4" />
              Add contact
            </button>
          )}
        </PageHeader>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-3">
          <div className="space-y-8 lg:col-span-2">
            {showAddForm && (
              <section className={cn(card, "p-6")}>
                <h2 className="mb-4 text-lg font-semibold">New emergency contact</h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label htmlFor="contact-name" className="mb-1 block text-sm font-medium">
                      Name
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className={field}
                      autoFocus
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-phone" className="mb-1 block text-sm font-medium">
                      Phone number
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="+91 00000 00000"
                      className={field}
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-relationship" className="mb-1 block text-sm font-medium">
                      Relationship (optional)
                    </label>
                    <input
                      id="contact-relationship"
                      type="text"
                      value={newRelationship}
                      onChange={(e) => setNewRelationship(e.target.value)}
                      placeholder="e.g. Cardiologist"
                      className={field}
                    />
                  </div>
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  <button onClick={() => setShowAddForm(false)} className={quietButton}>
                    Cancel
                  </button>
                  <button
                    onClick={handleAdd}
                    disabled={!newName.trim() || !newPhone.trim()}
                    className={quietButton}
                  >
                    Save contact
                  </button>
                </div>
              </section>
            )}

            {primaryContacts.map((contact) => (
              <section
                key={contact.id}
                className={cn(
                  card,
                  "flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between",
                )}
              >
                <div>
                  <h2 className="text-sm text-muted-foreground">Primary contact</h2>
                  <p className="text-2xl font-semibold">{contact.name}</p>
                  {contact.relationship && (
                    <p className="text-muted-foreground">{contact.relationship}</p>
                  )}
                </div>
                <a href={`tel:${contact.phone}`} className={cn(primaryButton, "h-12 px-6 text-base")}>
                  <Phone className="h-5 w-5" />
                  <span>Call now: {contact.phone}</span>
                </a>
              </section>
            ))}

            <section className={card}>
              <h2 className="p-6 pb-4 text-lg font-semibold">
                {primaryContacts.length > 0 ? "Other contacts" : "Contacts"}
              </h2>
              <ul className="divide-y divide-border border-t border-border px-6">
                {otherContacts.map((contact) => (
                  <li
                    key={contact.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-4"
                  >
                    <div>
                      <p className="font-semibold">{contact.name}</p>
                      {contact.relationship && (
                        <p className="text-sm text-muted-foreground">{contact.relationship}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <a href={`tel:${contact.phone}`} className={quietButton}>
                        <Phone className="h-4 w-4" />
                        {contact.phone}
                      </a>
                      {canManage && (
                        <>
                          <button
                            onClick={() => setPrimaryContact(contact.id)}
                            className={iconButton}
                            title="Make primary"
                            aria-label={`Set ${contact.name} as primary`}
                          >
                            <Star className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => removeEmergencyContact(contact.id)}
                            className={iconButton}
                            title="Remove"
                            aria-label={`Remove ${contact.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
                {otherContacts.length === 0 && (
                  <li className="py-6 text-muted-foreground">
                    {contacts.length === 0
                      ? "No contacts yet. Add the person to call first."
                      : "Nobody else added yet"}
                  </li>
                )}
              </ul>
            </section>
          </div>

          <section className={cn(card, "p-6 lg:sticky lg:top-6")}>
            <h2 className="mb-4 text-lg font-semibold">In an emergency</h2>
            <a
              href={`tel:${EMERGENCY_NUMBER}`}
              className={cn(dangerButton, "mb-6 h-12 w-full text-base")}
            >
              <Phone className="h-5 w-5" />
              Call {EMERGENCY_NUMBER}
            </a>
            <ol className="space-y-4 text-sm">
              {STEPS.map((step, i) => (
                <li key={step.action} className="flex gap-3">
                  <span className="w-4 shrink-0 tabular-nums text-muted-foreground">{i + 1}</span>
                  <div>
                    <p className="font-semibold">{step.action}</p>
                    <p className="text-muted-foreground">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
