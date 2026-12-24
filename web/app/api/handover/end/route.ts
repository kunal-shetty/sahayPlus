import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { errorResponse, HttpError, logIfError, requireRowInCircle } from "@/lib/server-auth";

// POST /api/handover/end — primary caregiver ends an active handover
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const { handover_id } = body;
        if (!handover_id) throw new HttpError(400, "Missing required field: handover_id");

        const { user } = await requireRowInCircle(req, "handovers", handover_id, { manage: true });

        const { data, error } = await supabase
            .from("handovers")
            .update({ is_active: false, end_date: new Date().toISOString() })
            .eq("id", handover_id)
            .select()
            .single();
        if (error) throw error;

        logIfError(
            "handover end timeline event",
            await supabase.from("timeline_events").insert({
                care_relationship_id: data.care_relationship_id,
                type: "handover_ended",
                note: "Care handover ended",
                actor_id: user.id,
                actor_type: "caregiver",
            }),
        );

        return NextResponse.json({ message: "Handover ended", handover: data }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to end handover");
    }
}
