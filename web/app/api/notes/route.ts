/**
 * @file route.ts
 * @description Short contextual notes linked to a day or a medication.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { toLocalDateString } from "@/lib/utils";
import {
    actorTypeOf,
    errorResponse,
    HttpError,
    isUuid,
    logIfError,
    requireCircle,
} from "@/lib/server-auth";

/** GET /api/notes?care_relationship_id=… */
export async function GET(req: NextRequest) {
    try {
        const crId = new URL(req.url).searchParams.get("care_relationship_id");
        await requireCircle(req, crId);

        const { data, error } = await supabase
            .from("contextual_notes")
            .select("*")
            .eq("care_relationship_id", crId!)
            .order("created_at", { ascending: false });
        if (error) throw error;

        return NextResponse.json({ notes: data }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to fetch notes");
    }
}

/** POST /api/notes — created_by is always the signed-in user. */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const { care_relationship_id, text, linked_type, linked_medication_id, linked_date } = body;
        const { user } = await requireCircle(req, care_relationship_id);

        if (typeof text !== "string" || !text.trim()) {
            throw new HttpError(400, "Note text is required");
        }
        if (!["medication", "day"].includes(linked_type)) {
            throw new HttpError(400, 'linked_type must be "medication" or "day"');
        }

        const row: Record<string, any> = {
            care_relationship_id,
            text: text.trim().slice(0, 2000),
            linked_type,
            created_by: user.id,
            linked_medication_id: null,
            linked_date: null,
        };

        if (linked_type === "medication") {
            if (!isUuid(linked_medication_id)) {
                throw new HttpError(400, "linked_medication_id is required for medication notes");
            }
            const { data: med } = await supabase
                .from("medications")
                .select("care_relationship_id")
                .eq("id", linked_medication_id)
                .maybeSingle();
            if (med?.care_relationship_id !== care_relationship_id) {
                throw new HttpError(400, "That medication is not in this care circle");
            }
            row.linked_medication_id = linked_medication_id;
        } else {
            // The table requires a date for day notes; default to today.
            row.linked_date =
                typeof linked_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(linked_date)
                    ? linked_date
                    : toLocalDateString();
        }

        const { data, error } = await supabase
            .from("contextual_notes")
            .insert(row)
            .select()
            .single();
        if (error) throw error;

        logIfError(
            "note timeline event",
            await supabase.from("timeline_events").insert({
                care_relationship_id,
                type: "note_added",
                note: row.text,
                actor_id: user.id,
                actor_type: actorTypeOf(user),
            }),
        );

        return NextResponse.json({ message: "Note added", note: data }, { status: 201 });
    } catch (error) {
        return errorResponse(error, "Failed to add note");
    }
}
