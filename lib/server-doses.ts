/**
 * @file server-doses.ts
 * @description Shared logic for marking a dose taken or skipped.  Server-only.
 */

import { NextResponse } from "next/server";
import { supabase } from "./supabase";
import { toLocalDateString } from "./utils";
import {
    actorTypeOf,
    errorResponse,
    logIfError,
    requireRowInCircle,
} from "./server-auth";

/**
 * Records today's dose for a medication.  Uses an upsert on
 * (medication_id, date), so tapping twice, or two people marking the same
 * dose at once, still leaves exactly one log row.
 */
export async function recordDose(
    req: Request,
    medicationId: string,
    taken: boolean,
): Promise<NextResponse> {
    try {
        const { user, row: medication } = await requireRowInCircle(
            req,
            "medications",
            medicationId,
        );
        const body = await req.json().catch(() => ({}));
        const note =
            typeof body.note === "string" && body.note.trim()
                ? body.note.trim().slice(0, 500)
                : null;

        const { data: log, error } = await supabase
            .from("medication_logs")
            .upsert(
                {
                    medication_id: medicationId,
                    date: toLocalDateString(),
                    taken,
                    taken_at: taken ? new Date().toISOString() : null,
                    marked_by: user.id,
                },
                { onConflict: "medication_id,date" },
            )
            .select()
            .single();
        if (error) throw error;

        logIfError(
            "dose timeline event",
            await supabase.from("timeline_events").insert({
                care_relationship_id: medication.care_relationship_id,
                type: taken ? "medication_taken" : "medication_skipped",
                medication_id: medicationId,
                actor_id: user.id,
                actor_type: actorTypeOf(user),
                note: taken ? null : note,
            }),
        );

        return NextResponse.json(
            {
                message: taken
                    ? "Medication marked as taken"
                    : "Medication marked as skipped",
                log,
            },
            { status: 201 },
        );
    } catch (error) {
        return errorResponse(
            error,
            taken
                ? "Failed to mark medication as taken"
                : "Failed to mark medication as skipped",
        );
    }
}
