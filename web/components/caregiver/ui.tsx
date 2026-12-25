/**
 * @file ui.tsx
 * @description Shared pieces of the caregiver screens: the page header, the
 * segmented control, and the class strings for buttons, fields and cards.
 */

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonBase =
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed";

/** The one main action of a view. */
export const primaryButton = `${buttonBase} bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-secondary disabled:text-muted-foreground`;
export const quietButton = `${buttonBase} border border-border bg-card hover:bg-secondary disabled:text-muted-foreground disabled:hover:bg-card`;
/** Removes or ends something, after a confirmation. */
export const dangerButton = `${buttonBase} bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:bg-secondary disabled:text-muted-foreground`;
/** Icon-only: always give it an aria-label. */
export const iconButton =
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground";
export const linkButton = "text-sm font-medium text-primary hover:underline";

export const field =
  "w-full rounded-lg border border-border bg-card px-3 py-2.5 outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20";

/** How wide a page's content gets, the same on every page. */
export const pageWidth = "mx-auto w-full max-w-6xl 2xl:max-w-7xl";
/** The content of a page inside the caregiver menu. */
export const page = `${pageWidth} space-y-8 p-6 lg:p-8`;

export const card = "rounded-2xl border border-border bg-card";

/** Page title, one line about the page, and its actions on the right. */
export function PageHeader({
  title,
  description,
  onBack,
  children,
}: {
  title: string;
  description?: ReactNode;
  onBack?: () => void;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        {onBack && (
          <button onClick={onBack} aria-label="Go back" className={cn(iconButton, "-ml-2 print:hidden")}>
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
        <div>
          <h1 className="text-2xl font-extrabold lg:text-3xl">{title}</h1>
          {description && <p className="text-sm text-muted-foreground lg:text-base">{description}</p>}
        </div>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 lg:shrink-0 print:hidden">{children}</div>}
    </header>
  );
}

/** A small set of choices where exactly one is on. */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full overflow-x-auto rounded-lg bg-secondary p-1 no-scrollbar"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          disabled={option.disabled}
          aria-pressed={value === option.value}
          className={cn(
            "h-8 shrink-0 rounded-md px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed",
            value === option.value
              ? "bg-card text-foreground"
              : "text-muted-foreground hover:text-foreground disabled:hover:text-muted-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Copies text and says whether it worked, so nothing claims "Copied" falsely. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // No clipboard permission: fall back to a selection copy.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    return copied;
  }
}
