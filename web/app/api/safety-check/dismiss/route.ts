import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
    actorTypeOf,
    errorResponse,
    HttpError,
    logIfError,
    requireRowInCircle,
} from "@/lib/server-auth";

// POST /api/safety-check/dismiss — "I'm okay"
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const { safety_check_id } = body;
        if (!safety_check_id) throw new HttpError(400, "Missing required field: safety_check_id");

        const { user } = await requireRowInCircle(req, "safety_checks", safety_check_id);

        const { data, error } = await supabase
            .from("safety_checks")
            .update({ status: "idle", resolved_at: new Date().toISOString() })
            .eq("id", safety_check_id)
            .select()
            .single();
        if (error) throw error;

        logIfError(
            "safety dismiss timeline event",
            await supabase.from("timeline_events").insert({
                care_relationship_id: data.care_relationship_id,
                type: "safety_check_dismissed",
                note: "Safety check dismissed",
                actor_type: actorTypeOf(user),
                actor_id: user.id,
            }),
        );

        return NextResponse.json(
            { message: "Safety check dismissed", safetyCheck: data },
            { status: 200 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to dismiss safety check");
    }
}
