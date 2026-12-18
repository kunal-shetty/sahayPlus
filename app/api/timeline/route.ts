/**
 * @file route.ts
 * @description The care timeline for a circle.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
    actorTypeOf,
    clampInt,
    errorResponse,
    HttpError,
    isUuid,
    requireCircle,
    requireRowInCircle,
} from "@/lib/server-auth";

/**
 * Event types a client may post directly.  Doses, notes, wellness, day
 * closures, handovers and safety checks are written by their own routes.
 */
const CLIENT_EVENT_TYPES = [
    "check_in",
    "fine_check_in",
    "help_requested",
    "voice_confirmed",
    "message_sent",
    "refill_noted",
    "dose_changed",
    "medication_added",
    "medication_removed",
    "routine_changed",
    "safety_check_escalated",
];

/** GET /api/timeline?care_relationship_id=…&limit=…&offset=… */
export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const crId = searchParams.get("care_relationship_id");
        const limit = clampInt(searchParams.get("limit"), 50, 1, 200);
        const offset = clampInt(searchParams.get("offset"), 0, 0, 100_000);
        await requireCircle(req, crId);

        const { data, error, count } = await supabase
            .from("timeline_events")
            .select("*", { count: "exact" })
            .eq("care_relationship_id", crId!)
            .order("created_at", { ascending: false })
            .range(offset, offset + limit - 1);
        if (error) throw error;

        return NextResponse.json(
            { events: data, limit, offset, total: count },
            { status: 200 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to fetch timeline");
    }
}

/** POST /api/timeline — the actor is always the signed-in user. */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const { care_relationship_id, type, note, medication_id } = body;
        const { user } = await requireCircle(req, care_relationship_id);

        if (!CLIENT_EVENT_TYPES.includes(type)) {
            throw new HttpError(400, "Unsupported timeline event type");
        }
        if (medication_id !== undefined && medication_id !== null) {
            if (!isUuid(medication_id)) throw new HttpError(400, "Invalid medication_id");
            const { data: med } = await supabase
                .from("medications")
                .select("care_relationship_id")
                .eq("id", medication_id)
                .maybeSingle();
            if (med?.care_relationship_id !== care_relationship_id) {
                throw new HttpError(400, "That medication is not in this care circle");
            }
        }

        const { data, error } = await supabase
            .from("timeline_events")
            .insert({
                care_relationship_id,
                type,
                note: typeof note === "string" ? note.slice(0, 1000) : null,
                actor_type: actorTypeOf(user),
                actor_id: user.id,
                medication_id: medication_id || null,
            })
            .select()
            .single();
        if (error) throw error;

        return NextResponse.json({ event: data }, { status: 201 });
    } catch (error) {
        return errorResponse(error, "Failed to create timeline event");
    }
}

/**
 * PATCH /api/timeline — mark help request(s) as resolved.
 * Body: { id } for one event, or { care_relationship_id } for every open
 * help request in the circle.
 */
export async function PATCH(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const { id, care_relationship_id } = body;
        const resolvedNote =
            typeof body.note === "string" && body.note.trim()
                ? body.note.slice(0, 1000)
                : "resolved";

        let query = supabase
            .from("timeline_events")
            .update({ note: resolvedNote })
            .eq("type", "help_requested");

        if (isUuid(id)) {
            await requireRowInCircle(req, "timeline_events", id);
            query = query.eq("id", id);
        } else if (care_relationship_id) {
            await requireCircle(req, care_relationship_id);
            query = query
                .eq("care_relationship_id", care_relationship_id)
                .not("note", "ilike", "%resolved%");
        } else {
            throw new HttpError(400, "Must provide a valid UUID id or care_relationship_id");
        }

        const { data, error } = await query.select();
        if (error) throw error;

        return NextResponse.json({ event: data?.[0] || null }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to update timeline event");
    }
}
