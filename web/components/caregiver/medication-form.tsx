"use client";

/**
 * @file medication-form.tsx
 * @description Full-screen form to add a medicine or edit one.
 */

import { useState } from "react";
import { useSahay } from "@/lib/sahay-context";
import {
  type TimeOfDay,
  type Medication,
  type MedicationColor,
  type MedicationShape,
  type FoodInstruction,
  timeOfDayLabels,
} from "@/lib/types";
import { Camera, Check, Cloud, Moon, Sun, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { PillIcon } from "@/components/pill-visualizer";
import { dangerButton, field, PageHeader, pageWidth, primaryButton, quietButton } from "@/components/caregiver/ui";
import { getLocalMedMeta } from "@/lib/medication-meta";

const FOOD_OPTIONS: { id: FoodInstruction; label: string }[] = [
  { id: "before_meal", label: "Before meal" },
  { id: "with_meal", label: "With meal" },
  { id: "after_meal", label: "After meal" },
  { id: "anytime", label: "Any time" },
];

const choiceClass = (selected: boolean) =>
  cn(
    "flex flex-col items-center justify-center gap-2 rounded-lg border px-2 py-3 text-sm font-medium transition-colors",
    selected ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-secondary",
  );

interface MedicationFormProps {
  /** Left out when adding a new medicine. */
  medication?: Medication | null;
  onClose: () => void;
}

/** One half of the form: a card on a desktop, plain on a phone. */
const column = "space-y-6 lg:rounded-2xl lg:border lg:border-border lg:bg-card lg:p-6";

export function MedicationForm({ medication, onClose }: MedicationFormProps) {
  const {
    addMedication,
    updateMedication,
    removeMedication,
    updateRefillStatus,
  } = useSahay();
  const isEditing = !!medication;
  const localMeta = medication ? getLocalMedMeta(medication.id, medication.name) : null;

  const [name, setName] = useState(medication?.name || "");
  const [dosage, setDosage] = useState(medication?.dosage || "");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(
    medication?.timeOfDay || "morning",
  );
  const [notes, setNotes] = useState(medication?.notes || "");
  const [simpleExplanation, setSimpleExplanation] = useState(
    medication?.simpleExplanation || localMeta?.simpleExplanation || ""
  );
  const [time, setTime] = useState(medication?.time || "");
  const [refillDaysLeft, setRefillDaysLeft] = useState<number | undefined>(
    medication?.refillDaysLeft,
  );
  const [color, setColor] = useState<MedicationColor>(
    medication?.color || localMeta?.color || "yellow",
  );
  const [shape, setShape] = useState<MedicationShape>(
    medication?.shape || localMeta?.shape || "oval",
  );
  const [imageUrl, setImageUrl] = useState<string>(
    medication?.imageUrl || localMeta?.imageUrl || "",
  );
  const [foodInstruction, setFoodInstruction] = useState<FoodInstruction | undefined>(
    // Left empty until someone chooses: it is shown to the care receiver and the doctor.
    medication?.foodInstruction || localMeta?.foodInstruction,
  );
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  /**
   * Resizes and compresses uploaded photos via HTML5 canvas
   * so they fit into storage and API payloads effortlessly (~25KB).
   */
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxDim = 400;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL("image/jpeg", 0.75);
          setImageUrl(compressed);
        } else {
          setImageUrl(event.target?.result as string);
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  /**
   * Validates and persists the medication data.
   * If in edit mode, updates the existing medication; otherwise, adds a new one.
   * Also updates the refill status if a refill value is provided.
   */
  const handleSubmit = () => {
    if (!name.trim() || !dosage.trim()) return;

    if (isEditing && medication) {
      updateMedication(medication.id, {
        name: name.trim(),
        dosage: dosage.trim(),
        timeOfDay,
        time: time || undefined,
        notes: notes.trim() || undefined,
        simpleExplanation: simpleExplanation.trim() || undefined,
        refillDaysLeft,
        color,
        shape,
        imageUrl: imageUrl || undefined,
        foodInstruction,
      });
      if (refillDaysLeft !== undefined) {
        updateRefillStatus(medication.id, refillDaysLeft);
      }
    } else {
      addMedication({
        name: name.trim(),
        dosage: dosage.trim(),
        timeOfDay,
        time: time || undefined,
        notes: notes.trim() || undefined,
        simpleExplanation: simpleExplanation.trim() || undefined,
        refillDaysLeft,
        color,
        shape,
        imageUrl: imageUrl || undefined,
        foodInstruction,
      });
    }
    onClose();
  };

  /**
   * Removes the current medication from the system and closes the form.
   */
  const handleDelete = () => {
    if (medication) {
      removeMedication(medication.id);
      onClose();
    }
  };

  /** Mapping of time of day slugs to their corresponding Lucide icons. */
  const timeIcons: Record<TimeOfDay, typeof Sun> = {
    morning: Sun,
    afternoon: Cloud,
    evening: Moon,
  };

  return (
    <div className="flex min-h-full flex-col lg:h-full">
      {/* Header */}
      <div className="border-b border-border py-4">
        <div className={cn(pageWidth, "px-6 lg:px-8")}>
          <PageHeader title={isEditing ? "Edit medication" : "Add medication"} onBack={onClose} />
        </div>
      </div>

      {/* Form content */}
      <div className="flex-1 overflow-y-auto py-6 lg:py-8">
        <div className={cn(pageWidth, "grid grid-cols-1 items-start gap-6 px-6 lg:grid-cols-2 lg:px-8")}>
          <div className={column}>
            {/* Medication name */}
            <div>
              <label
                htmlFor="medName"
                className="mb-2 block font-medium"
              >
                Medication name
              </label>
              <input
                id="medName"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Aspirin"
                className={field}
                autoComplete="off"
              />
            </div>

            {/* Dosage */}
            <div>
              <label
                htmlFor="medDosage"
                className="mb-2 block font-medium"
              >
                Dosage
              </label>
              <input
                id="medDosage"
                type="text"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="e.g., 1 tablet"
                className={field}
                autoComplete="off"
              />
            </div>

            {/* Time of day */}
            <div>
              <p className="mb-2 font-medium">
                When should it be taken?
              </p>
              <div className="grid grid-cols-3 gap-3">
                {(Object.keys(timeOfDayLabels) as TimeOfDay[]).map((time) => {
                  const Icon = timeIcons[time];
                  const isSelected = timeOfDay === time;
                  return (
                    <button
                      key={time}
                      type="button"
                      onClick={() => setTimeOfDay(time)}
                      className={choiceClass(isSelected)}
                      aria-pressed={isSelected}
                    >
                      <Icon className="h-5 w-5" />
                      {timeOfDayLabels[time]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Specific Time (optional) */}
            <div>
              <label
                htmlFor="medTime"
                className="mb-2 block font-medium"
              >
                Exact time{" "}
                <span className="text-muted-foreground font-normal">
                  (optional)
                </span>
              </label>
              <input
                id="medTime"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={field}
              />
              <p className="text-muted-foreground text-sm mt-2">
                The reminder rings at this time
              </p>
            </div>

            {/* Medicine Description & Instructions for Senior */}
            <div>
              <label
                htmlFor="medExplanation"
                className="mb-2 block font-medium"
              >
                Instructions for the care receiver
              </label>
              <textarea
                id="medExplanation"
                rows={2}
                value={simpleExplanation}
                onChange={(e) => setSimpleExplanation(e.target.value)}
                placeholder="e.g., Take 1 tablet with a full glass of water after breakfast"
                className={field}
              />
              <p className="text-muted-foreground text-sm mt-1.5">
                Shown in large text with the reminder
              </p>
            </div>

            {/* Caregiver Notes (optional) */}
            <div>
              <label
                htmlFor="medNotes"
                className="mb-2 block font-medium"
              >
                Notes for caregivers{" "}
                <span className="text-muted-foreground font-normal">
                  (optional)
                </span>
              </label>
              <input
                id="medNotes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Doctor advised checking blood sugar"
                className={field}
                autoComplete="off"
              />
            </div>

            {/* Meal / Food Instruction */}
            <div>
              <p className="mb-2 font-medium">
                With or without food
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-2">
                {FOOD_OPTIONS.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFoodInstruction(id)}
                    aria-pressed={foodInstruction === id}
                    className={choiceClass(foodInstruction === id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

          </div>

          <div className={column}>
            {/* Visual Pill Identification: Color & Shape */}
            <div className="space-y-6">
              <div>
                <p className="mb-2 font-medium">
                  Pill colour
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  {(["white", "blue", "pink", "yellow", "orange", "green", "red"] as MedicationColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={cn(
                        "rounded-lg border bg-card p-1.5 transition-colors",
                        color === c ? "border-primary ring-1 ring-primary" : "border-border hover:bg-secondary",
                      )}
                      aria-pressed={color === c}
                      aria-label={`Pill colour ${c}`}
                    >
                      <PillIcon color={c} shape={shape} className="w-10" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Pill Shape */}
              <div>
                <p className="mb-2 font-medium">
                  Pill shape
                </p>
                <div className="grid grid-cols-4 gap-2 lg:grid-cols-2 xl:grid-cols-4">
                  {[
                    { id: "round" as MedicationShape, label: "Round" },
                    { id: "oval" as MedicationShape, label: "Oval" },
                    { id: "capsule" as MedicationShape, label: "Capsule" },
                    { id: "rectangle" as MedicationShape, label: "Oblong" },
                  ].map((s) => {
                    const isSelected = shape === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setShape(s.id)}
                        aria-pressed={isSelected}
                        className={choiceClass(isSelected)}
                      >
                        <PillIcon color={color} shape={s.id} className="w-10" />
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pill Photo Upload */}
              <div>
                <p className="mb-2 font-medium">
                  Pill photo
                </p>
                {imageUrl ? (
                  <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageUrl}
                      alt="Pill preview"
                      className="w-16 h-16 rounded-lg object-cover border border-border"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">Photo attached</p>
                      <p className="text-xs text-muted-foreground">Shown with the reminder</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setImageUrl("")}
                      className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      aria-label="Remove photo"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                ) : (
                  <label className={cn(quietButton, "cursor-pointer focus-within:ring-2 focus-within:ring-ring")}>
                    <Camera className="h-4 w-4" />
                    Add a photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Refill awareness (optional) */}
            <div>
              <label htmlFor="medRefill" className="mb-2 block font-medium">
                Days of supply left{" "}
                <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <p className="text-muted-foreground text-sm mb-3">
                You get a warning when this runs low
              </p>
              <div>
                <input
                  id="medRefill"
                  type="number"
                  min={0}
                  max={90}
                  value={refillDaysLeft ?? ""}
                  onChange={(e) =>
                    setRefillDaysLeft(
                      e.target.value ? Number(e.target.value) : undefined,
                    )
                  }
                  className={cn(field, "w-28")}
                />
              </div>
              {refillDaysLeft !== undefined && refillDaysLeft <= 7 && (
                <p className="mt-2 text-warning text-sm">
                  This is low enough to order a refill
                </p>
              )}
            </div>

            {/* Delete button (only when editing) */}
            {isEditing && !showDeleteConfirm && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className={cn(quietButton, "text-destructive")}
              >
                Remove this medication
              </button>
            )}

            {/* Delete confirmation */}
            {isEditing && showDeleteConfirm && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                <p className="mb-4">
                  Remove {medication?.name}? Its reminders stop.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    className={quietButton}
                  >
                    Keep it
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className={dangerButton}
                  >
                    <Trash2 className="w-4 h-4" />
                    Remove
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer with save button */}
      <footer className="sticky bottom-0 border-t border-border bg-card py-4">
        <div className={cn(pageWidth, "flex justify-end px-6 lg:px-8")}>
          <button
            onClick={handleSubmit}
            disabled={!name.trim() || !dosage.trim()}
            className={cn(primaryButton, "h-12 w-full px-8 text-base lg:w-auto")}
          >
            <Check className="h-5 w-5" />
            {isEditing ? "Save changes" : "Add medication"}
          </button>
        </div>
      </footer>
    </div>
  );
}
