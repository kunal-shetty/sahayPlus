/**
 * @file pill-visualizer.tsx
 * @description Draws a medicine in the colour and shape the caregiver chose, so
 * it can be recognised without reading the name.
 */

import { type MedicationColor, type MedicationShape } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Fill, shaded underside and outline for each pill colour. */
const COLORS: Record<
  MedicationColor,
  { fill: string; shade: string; line: string; label: string }
> = {
  white: { fill: "#fbfaf7", shade: "#e4e1d9", line: "#b9b4a8", label: "White" },
  blue: { fill: "#7fb2dc", shade: "#5c93c2", line: "#3f7099", label: "Blue" },
  pink: { fill: "#eda9b8", shade: "#d98a9c", line: "#a95f71", label: "Pink" },
  yellow: { fill: "#f2d06b", shade: "#dcb448", line: "#a5822a", label: "Yellow" },
  orange: { fill: "#ec9f5b", shade: "#d3833d", line: "#9b5c26", label: "Orange" },
  green: { fill: "#8fc09a", shade: "#6ea47a", line: "#4a7a56", label: "Green" },
  red: { fill: "#d5675f", shade: "#b84d46", line: "#86342f", label: "Red" },
};

const SHAPES: Record<
  MedicationShape,
  { w: number; h: number; r: number; label: string }
> = {
  round: { w: 60, h: 60, r: 30, label: "round tablet" },
  oval: { w: 84, h: 52, r: 26, label: "oval tablet" },
  capsule: { w: 92, h: 38, r: 19, label: "capsule" },
  rectangle: { w: 84, h: 40, r: 12, label: "oblong tablet" },
};

/** "White oval tablet" */
function describePill(color: MedicationColor, shape: MedicationShape) {
  return `${(COLORS[color] || COLORS.white).label} ${(SHAPES[shape] || SHAPES.oval).label}`;
}

interface PillProps {
  color?: MedicationColor;
  shape?: MedicationShape;
  className?: string;
}

/** The pill drawing on its own. Size it with a width class. */
export function PillIcon({ color = "yellow", shape = "oval", className }: PillProps) {
  const c = COLORS[color] || COLORS.white;
  const s = SHAPES[shape] || SHAPES.oval;
  const x = 50 - s.w / 2;
  const y = 34 - s.h / 2;
  const body = { x, y, width: s.w, height: s.h, rx: s.r };
  const clip = `pill-${shape}`;

  return (
    <svg
      viewBox="0 0 100 72"
      role="img"
      aria-label={describePill(color, shape)}
      className={cn("shrink-0", className)}
    >
      <defs>
        <clipPath id={clip}>
          <rect {...body} />
        </clipPath>
      </defs>
      <ellipse cx="50" cy={y + s.h + 1} rx={s.w * 0.42} ry="3.5" fill="#000" opacity="0.12" />
      <g clipPath={`url(#${clip})`}>
        <rect {...body} fill={c.shade} />
        <rect {...body} y={y - 5} fill={c.fill} />
        {shape === "capsule" && (
          <rect x={50} y={y} width={s.w / 2} height={s.h} fill="#fff" opacity="0.55" />
        )}
      </g>
      {/* Score line, or the seam where the two halves of a capsule meet. */}
      <line
        x1="50"
        x2="50"
        y1={shape === "capsule" ? y : y + 8}
        y2={shape === "capsule" ? y + s.h : y + s.h - 10}
        stroke={c.line}
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.7"
      />
      <rect {...body} fill="none" stroke={c.line} strokeWidth="1.5" />
    </svg>
  );
}

const PILL_WIDTHS = { sm: "w-16", md: "w-28", lg: "w-36", xl: "w-52 sm:w-60" };

/** The pill drawing with its description underneath. */
export function PillVisualizer({
  color = "yellow",
  shape = "oval",
  size = "lg",
  showLabel = true,
  className,
}: PillProps & { size?: keyof typeof PILL_WIDTHS; showLabel?: boolean }) {
  return (
    <div className={cn("flex flex-col items-center", className)}>
      <PillIcon color={color} shape={shape} className={PILL_WIDTHS[size]} />
      {showLabel && <PillBadge color={color} shape={shape} size={size === "xl" ? "lg" : "sm"} />}
    </div>
  );
}

/** "White oval tablet" as plain text, for captions under a photo. */
export function PillBadge({
  color = "yellow",
  shape = "oval",
  size = "md",
  className,
}: PillProps & { size?: "sm" | "md" | "lg" }) {
  return (
    <p
      className={cn(
        "text-muted-foreground",
        { sm: "text-sm", md: "text-base", lg: "text-lg" }[size],
        className,
      )}
    >
      {describePill(color, shape)}
    </p>
  );
}
