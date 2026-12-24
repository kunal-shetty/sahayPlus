"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { cn, toLocalDateString } from "@/lib/utils";
import {
  card,
  field,
  iconButton,
  PageHeader,
  primaryButton,
  quietButton,
} from "@/components/caregiver/ui";

const DAY_MS = 24 * 60 * 60 * 1000;

function formatDate(iso: string) {
  const day = toLocalDateString(iso);
  if (day === toLocalDateString()) return "Today";
  if (day === toLocalDateString(Date.now() - DAY_MS)) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-IN", { month: "short", day: "numeric" });
}

/** Short notes about a day or a medicine. Each one is shown here for 7 days. */
export default function NotesPage() {
  const { data, addContextualNote, removeContextualNote } = useSahay();
  const [isAdding, setIsAdding] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [linkedMedId, setLinkedMedId] = useState<string | undefined>();

  const now = Date.now();
  const activeNotes = (data.contextualNotes || [])
    .filter((note) => new Date(note.fadingAt).getTime() > now)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const closeForm = () => {
    setIsAdding(false);
    setNoteText("");
    setLinkedMedId(undefined);
  };

  const handleAddNote = () => {
    if (!noteText.trim()) return;
    addContextualNote(
      noteText.trim(),
      linkedMedId ? { type: "medication", id: linkedMedId } : { type: "day" },
    );
    closeForm();
  };

  return (
    <div className="p-6">
      <div className="mx-auto max-w-4xl space-y-8">
        <PageHeader title="Notes" description="Each one stays on this page for 7 days">
          {!isAdding && (
            <button onClick={() => setIsAdding(true)} className={primaryButton}>
              <Plus className="h-4 w-4" />
              Add a note
            </button>
          )}
        </PageHeader>

        {isAdding && (
          <section className={cn(card, "p-6")}>
            <textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Why did something change? What should you remember?"
              aria-label="Note"
              className={cn(field, "resize-none")}
              rows={3}
              autoFocus
            />
            <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
              <div>
                <label htmlFor="note-about" className="mb-1 block text-sm font-medium">
                  About
                </label>
                <select
                  id="note-about"
                  value={linkedMedId || ""}
                  onChange={(e) => setLinkedMedId(e.target.value || undefined)}
                  className={cn(field, "h-10 w-auto py-0")}
                >
                  <option value="">The day in general</option>
                  {data.medications.map((med) => (
                    <option key={med.id} value={med.id}>
                      {med.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <button onClick={closeForm} className={quietButton}>
                  Cancel
                </button>
                <button
                  onClick={handleAddNote}
                  disabled={!noteText.trim()}
                  className={primaryButton}
                >
                  Save note
                </button>
              </div>
            </div>
          </section>
        )}

        {activeNotes.length > 0 ? (
          <ul className={cn(card, "divide-y divide-border px-6")}>
            {activeNotes.map((note) => {
              const medName = data.medications.find((m) => m.id === note.linkedTo?.id)?.name;
              const daysLeft = Math.ceil((new Date(note.fadingAt).getTime() - now) / DAY_MS);
              return (
                <li key={note.id} className="flex items-start justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <p className="break-words">{note.text}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {[
                        formatDate(note.createdAt),
                        medName,
                        `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <button
                    onClick={() => removeContextualNote(note.id)}
                    className={cn(iconButton, "-mr-2")}
                    aria-label={`Remove: ${note.text.slice(0, 40)}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          !isAdding && (
            <div className={cn(card, "p-6")}>
              <p className="font-semibold">Nothing written this week</p>
              <p className="mt-1 text-muted-foreground">
                Write down side effects, doctor&apos;s advice or a change in routine. They also
                appear in the summary for the doctor.
              </p>
            </div>
          )
        )}
      </div>
    </div>
  );
}
