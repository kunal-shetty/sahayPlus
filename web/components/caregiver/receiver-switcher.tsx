"use client";

/**
 * @file receiver-switcher.tsx
 * @description Lets a caregiver who looks after several people pick whose
 * dashboard is open, or link to someone new.
 */

import { useRouter } from "next/navigation";
import { Check, ChevronDown, UserPlus } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function ReceiverSwitcher() {
  const { user, circles, pendingCircles, switchCircle } = useSahay();
  const router = useRouter();
  if (!user || user.role !== "caregiver") return null;

  const current = circles.find((c) => c.id === user.care_relationship_id);
  const label = current ? `Caring for ${current.care_receiver.name}` : "Choose who to care for";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-secondary"
        aria-label={`${label}. Switch care receiver`}
      >
        {label}
        <ChevronDown className="h-4 w-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-64">
        <DropdownMenuLabel>People you care for</DropdownMenuLabel>
        {circles.map((c) => (
          <DropdownMenuItem
            key={c.id}
            onSelect={() => switchCircle(c.id)}
            className="flex items-center justify-between gap-3 py-2"
          >
            <span>
              {c.care_receiver.name}
              {c.access === "primary" && (
                <span className="text-muted-foreground"> · You are primary</span>
              )}
            </span>
            {c.id === user.care_relationship_id && <Check className="h-4 w-4" />}
          </DropdownMenuItem>
        ))}
        {pendingCircles.map((c) => (
          <DropdownMenuItem key={c.id} disabled className="py-2">
            {c.care_receiver.name} · Waiting for approval
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/care-code")} className="py-2">
          <UserPlus className="h-4 w-4" />
          Care for someone else
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
