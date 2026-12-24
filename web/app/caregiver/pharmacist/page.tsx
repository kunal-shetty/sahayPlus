"use client";

import { useEffect, useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { type Medication, timeOfDayLabels } from "@/lib/types";
import { getLocalMedMeta } from "@/lib/medication-meta";
import { cn } from "@/lib/utils";
import { PillIcon } from "@/components/pill-visualizer";
import {
  card,
  copyText,
  field,
  linkButton,
  PageHeader,
  primaryButton,
  quietButton,
  Segmented,
} from "@/components/caregiver/ui";

const ADDRESS_KEY = "sahay_delivery_address";
const LOW_SUPPLY_DAYS = 7;

const daysLabel = (days: number) => `${days} ${days === 1 ? "day" : "days"} left`;

/** wa.me needs the country code, so a bare 10-digit Indian number gets 91. */
function whatsAppUrl(phone: string, message: string) {
  const digits = phone.replace(/\D/g, "").replace(/^0+/, "");
  const number = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

/** Refill orders for the chemist, days of supply left, and pharmacist notes. */
export default function PharmacistPage() {
  const { data, user, updatePharmacist, addPharmacistNote, updateRefillStatus, addTimelineEvent } =
    useSahay();

  const [editingContact, setEditingContact] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [editingAddress, setEditingAddress] = useState(false);
  const [addressInput, setAddressInput] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [refillScope, setRefillScope] = useState<"low_stock" | "all">("low_stock");

  useEffect(() => {
    setDeliveryAddress(localStorage.getItem(ADDRESS_KEY) || "");
  }, []);

  const chemistName = data.pharmacist?.name || "";
  const chemistPhone = data.pharmacist?.phone || "";
  const caregiverName = data.caregiver?.name || user?.name || "";
  const receiverName = data.careReceiver?.name || "";
  // The primary contact can be a doctor, so only use a number saved under the caregiver's own name.
  const caregiverPhone = data.emergencyContacts?.find((c) => c.name === caregiverName)?.phone;

  const lowSupplyMeds = data.medications.filter(
    (m) => m.refillDaysLeft !== undefined && m.refillDaysLeft <= LOW_SUPPLY_DAYS,
  );
  const lowOnly = refillScope === "low_stock" && lowSupplyMeds.length > 0;
  const hasMeds = data.medications.length > 0;

  /** The order as it is sent. It asks for "1 month", since pack sizes are not recorded. */
  const buildOrder = (meds: Medication[], urgent = false) => {
    const lines = [`Namaste${chemistName ? ` ${chemistName}` : ""},`];
    if (caregiverName) {
      lines.push(
        `This is ${caregiverName}${receiverName ? `, caring for ${receiverName}` : ""}` +
          (caregiverPhone ? ` (Ph: ${caregiverPhone})` : ""),
      );
    }
    if (deliveryAddress) lines.push(`Deliver to: ${deliveryAddress}`);
    lines.push("", `*Refill order${urgent ? " (urgent, running low)" : ""}*`);
    for (const m of meds) {
      const left = m.refillDaysLeft !== undefined ? ` [${daysLabel(m.refillDaysLeft)}]` : "";
      lines.push(`• ${m.name} (${m.dosage}), 1 month supply${left}`);
    }
    lines.push(
      "",
      `Please confirm stock and share the total bill.${
        deliveryAddress ? " Payment by UPI or cash on delivery." : ""
      } Thank you.`,
    );
    return lines.join("\n");
  };

  const refillMessage = buildOrder(lowOnly ? lowSupplyMeds : data.medications, lowOnly);

  const sendOrder = (message: string) =>
    window.open(whatsAppUrl(chemistPhone, message), "_blank", "noopener,noreferrer");

  const handleSaveContact = () => {
    updatePharmacist({ name: name.trim() || undefined, phone: phone.trim() || undefined });
    setEditingContact(false);
  };

  const handleSaveAddress = () => {
    const address = addressInput.trim();
    setDeliveryAddress(address);
    if (address) localStorage.setItem(ADDRESS_KEY, address);
    else localStorage.removeItem(ADDRESS_KEY);
    setEditingAddress(false);
  };

  const handleCopy = async () => {
    setCopyState((await copyText(refillMessage)) ? "copied" : "failed");
    setTimeout(() => setCopyState("idle"), 3000);
  };

  return (
    <div className="p-6">
      <div className="mx-auto max-w-6xl space-y-8">
        <PageHeader
          title="Pharmacist panel"
          description="Order refills and keep track of how much is left"
        />

        <section className={cn(card, "grid grid-cols-1 gap-6 p-6 md:grid-cols-2")}>
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-4">
              <h2 className="text-lg font-semibold">Local pharmacy</h2>
              {!editingContact && (
                <button
                  onClick={() => {
                    setName(chemistName);
                    setPhone(chemistPhone);
                    setEditingContact(true);
                  }}
                  aria-label="Edit pharmacy"
                  className={linkButton}
                >
                  Edit
                </button>
              )}
            </div>
            {editingContact ? (
              <div className="mt-2 space-y-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Pharmacy name"
                  aria-label="Pharmacy name"
                  className={field}
                />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="WhatsApp number, e.g. +91 98765 43210"
                  aria-label="WhatsApp number"
                  className={field}
                />
                <EditActions onSave={handleSaveContact} onCancel={() => setEditingContact(false)} />
              </div>
            ) : (
              <>
                <p>{chemistName || "Not added yet"}</p>
                {chemistPhone && <p className="text-sm text-muted-foreground">{chemistPhone}</p>}
              </>
            )}
          </div>

          <div>
            <div className="mb-1 flex items-baseline justify-between gap-4">
              <h2 className="text-lg font-semibold">Delivery address</h2>
              {!editingAddress && (
                <button
                  onClick={() => {
                    setAddressInput(deliveryAddress);
                    setEditingAddress(true);
                  }}
                  aria-label="Edit delivery address"
                  className={linkButton}
                >
                  Edit
                </button>
              )}
            </div>
            {editingAddress ? (
              <div className="mt-2 space-y-2">
                <input
                  type="text"
                  value={addressInput}
                  onChange={(e) => setAddressInput(e.target.value)}
                  placeholder="Address and landmark"
                  aria-label="Delivery address"
                  className={field}
                />
                <EditActions onSave={handleSaveAddress} onCancel={() => setEditingAddress(false)} />
              </div>
            ) : (
              <>
                <p>{deliveryAddress || "Not added yet"}</p>
                <p className="text-sm text-muted-foreground">
                  Added to refill orders. Saved on this device.
                </p>
              </>
            )}
          </div>
        </section>

        <section className={cn(card, "p-6")}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Chemist direct refill</h2>
            <Segmented<"low_stock" | "all">
              label="Medicines in the order"
              value={lowOnly ? "low_stock" : "all"}
              onChange={setRefillScope}
              options={[
                {
                  value: "low_stock",
                  label: `Running low (${lowSupplyMeds.length})`,
                  disabled: lowSupplyMeds.length === 0,
                },
                { value: "all", label: `All (${data.medications.length})` },
              ]}
            />
          </div>

          {hasMeds ? (
            <p className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-secondary p-4 text-sm">
              {refillMessage}
            </p>
          ) : (
            <p className="text-muted-foreground">Add a medicine first to order a refill</p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            <p role="status" className="text-sm text-destructive">
              {copyState === "failed" && "Could not copy. Select the text instead."}
            </p>
            <button onClick={handleCopy} disabled={!hasMeds} className={quietButton}>
              {copyState === "copied" ? (
                <Check className="h-4 w-4 text-success" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copyState === "copied" ? "Copied" : "Copy text"}
            </button>
            <button
              onClick={() => sendOrder(refillMessage)}
              disabled={!hasMeds}
              className={primaryButton}
            >
              <MessageCircle className="h-4 w-4" />
              1-tap WhatsApp refill
            </button>
          </div>
        </section>

        <section className={cn(card, "overflow-hidden")}>
          <div className="p-6 pb-4">
            <h2 className="text-lg font-semibold">Medication notes</h2>
            <p className="text-sm text-muted-foreground">
              Days left for each medicine, and what the pharmacist said about it
            </p>
          </div>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr className="border-y border-border">
                  <th className="px-6 py-3 font-medium">Medicine</th>
                  <th className="px-3 py-3 font-medium">Supply</th>
                  <th className="px-3 py-3 font-medium">Pharmacist note</th>
                  <th className="px-6 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.medications.map((med) => (
                  <MedicineRow
                    key={med.id}
                    med={med}
                    onOrder={() => sendOrder(buildOrder([med]))}
                    onRestock={() => {
                      updateRefillStatus(med.id, (med.refillDaysLeft || 0) + 30);
                      addTimelineEvent("refill_noted", med.id, "30 days of supply added");
                    }}
                    onSaveNote={(note) => addPharmacistNote(med.id, note)}
                  />
                ))}
                {!hasMeds && (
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
      </div>
    </div>
  );
}

function EditActions({ onSave, onCancel }: { onSave: () => void; onCancel: () => void }) {
  return (
    <div className="flex justify-end gap-2">
      <button onClick={onCancel} className={quietButton}>
        Cancel
      </button>
      <button onClick={onSave} className={quietButton}>
        Save
      </button>
    </div>
  );
}

function MedicineRow({
  med,
  onOrder,
  onRestock,
  onSaveNote,
}: {
  med: Medication;
  onOrder: () => void;
  onRestock: () => void;
  onSaveNote: (note: string) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [note, setNote] = useState("");
  const [restocked, setRestocked] = useState(false);

  const look = getLocalMedMeta(med.id, med.name);
  const daysLeft = med.refillDaysLeft;

  const handleRestock = () => {
    onRestock();
    setRestocked(true);
    setTimeout(() => setRestocked(false), 3000);
  };

  const handleSaveNote = () => {
    if (!note.trim()) return;
    onSaveNote(note.trim());
    setIsEditing(false);
  };

  return (
    <tr>
      <td className="px-6 py-3">
        <div className="flex items-center gap-3">
          <PillIcon
            color={med.color || look?.color}
            shape={med.shape || look?.shape}
            className="w-10"
          />
          <div>
            <p className="font-semibold">{med.name}</p>
            <p className="text-muted-foreground">
              {med.dosage} · {timeOfDayLabels[med.timeOfDay]}
            </p>
          </div>
        </div>
      </td>
      <td
        className={cn(
          "whitespace-nowrap px-3 py-3",
          daysLeft === undefined
            ? "text-muted-foreground"
            : daysLeft <= 3
              ? "font-semibold text-destructive"
              : daysLeft <= LOW_SUPPLY_DAYS && "font-semibold text-warning",
        )}
      >
        {daysLeft === undefined ? "Not tracked" : daysLabel(daysLeft)}
      </td>
      <td className="px-3 py-3">
        {isEditing ? (
          <div className="flex gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSaveNote()}
              placeholder="e.g. Keep refrigerated"
              aria-label={`Pharmacist note for ${med.name}`}
              className={cn(field, "h-10 min-w-40 py-0")}
              autoFocus
            />
            <button onClick={handleSaveNote} disabled={!note.trim()} className={quietButton}>
              Save
            </button>
          </div>
        ) : (
          <span className={med.pharmacistNote ? undefined : "text-muted-foreground"}>
            {med.pharmacistNote || "Not recorded"}
          </span>
        )}
      </td>
      <td className="px-6 py-3">
        <div className="flex justify-end gap-2">
          <button
            onClick={onOrder}
            aria-label={`Order ${med.name} on WhatsApp`}
            className={quietButton}
          >
            Order
          </button>
          <button
            onClick={handleRestock}
            aria-label={`Add 30 days of ${med.name}`}
            className={quietButton}
          >
            {restocked ? "Added" : "+30 days"}
          </button>
          <button
            onClick={() => {
              setNote(med.pharmacistNote || "");
              setIsEditing(!isEditing);
            }}
            aria-label={isEditing ? "Cancel note" : `Edit note for ${med.name}`}
            className={quietButton}
          >
            {isEditing ? "Cancel" : "Edit note"}
          </button>
        </div>
      </td>
    </tr>
  );
}
