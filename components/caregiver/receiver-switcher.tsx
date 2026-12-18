"use client";

/**
 * @file receiver-switcher.tsx
 * @description Lets a caregiver who looks after several people pick whose
 * dashboard is open, or link to someone new.
 */

import { useRouter } from "next/navigation";
import { Check, ChevronDown, UserPlus, Crown } from "lucide-react";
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

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary text-sm font-medium
                   hover:bg-secondary/80 transition-colors focus:outline-none focus:ring-2 focus:ring-ring"
                aria-label="Switch care receiver"
            >
                <span>Caring for {current?.care_receiver.name || "…"}</span>
                <ChevronDown className="w-4 h-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-64">
                <DropdownMenuLabel>People you care for</DropdownMenuLabel>
                {circles.map((c) => (
                    <DropdownMenuItem
                        key={c.id}
                        onSelect={() => switchCircle(c.id)}
                        className="flex items-center justify-between gap-3 py-2"
                    >
                        <span className="flex items-center gap-2">
                            {c.care_receiver.name}
                            {c.access === "primary" && (
                                <span title="You are the primary caregiver">
                                    <Crown className="w-3.5 h-3.5 text-sahay-pending" />
                                </span>
                            )}
                        </span>
                        {c.id === user.care_relationship_id && <Check className="w-4 h-4" />}
                    </DropdownMenuItem>
                ))}
                {pendingCircles.map((c) => (
                    <DropdownMenuItem key={c.id} disabled className="py-2">
                        {c.care_receiver.name} — waiting for approval
                    </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => router.push("/care-code")} className="py-2">
                    <UserPlus className="w-4 h-4 mr-2" />
                    Care for someone else
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
