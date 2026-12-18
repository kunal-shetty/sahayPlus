import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { actorTypeOf, errorResponse, logIfError, requireCircle } from "@/lib/server-auth";

// POST /api/safety-check/trigger — start an "Are you okay?" check
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const { care_relationship_id } = body;
        const { user } = await requireCircle(req, care_relationship_id);

        const { data, error } = await supabase
            .from("safety_checks")
            .insert({
                care_relationship_id,
                status: "pending_check",
                triggered_at: new Date().toISOString(),
            })
            .select()
            .single();
        if (error) throw error;

        logIfError(
            "safety check timeline event",
            await supabase.from("timeline_events").insert({
                care_relationship_id,
                type: "safety_check_triggered",
                note: "Safety check triggered",
                actor_type: actorTypeOf(user),
                actor_id: user.id,
            }),
        );

        return NextResponse.json(
            { message: "Safety check triggered", safetyCheck: data },
            { status: 201 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to trigger safety check");
    }
}
