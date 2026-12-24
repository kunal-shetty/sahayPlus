import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { errorResponse, HttpError, logIfError, requireCircle } from "@/lib/server-auth";

// POST /api/handover/start — primary caregiver hands care over for a while
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const { care_relationship_id, to_person_name, start_date, end_date } = body;
        const { user } = await requireCircle(req, care_relationship_id, { manage: true });

        if (typeof to_person_name !== "string" || !to_person_name.trim()) {
            throw new HttpError(400, "Missing required field: to_person_name");
        }
        for (const d of [start_date, end_date]) {
            if (d && isNaN(Date.parse(d))) throw new HttpError(400, "Invalid date");
        }
        const toName = to_person_name.trim().slice(0, 100);

        // Only one active handover at a time.
        logIfError(
            "close previous handovers",
            await supabase
                .from("handovers")
                .update({ is_active: false })
                .eq("care_relationship_id", care_relationship_id)
                .eq("is_active", true),
        );

        const { data, error } = await supabase
            .from("handovers")
            .insert({
                care_relationship_id,
                from_caregiver_id: user.id,
                to_person_name: toName,
                start_date: start_date || new Date().toISOString(),
                end_date: end_date || null,
                is_active: true,
            })
            .select()
            .single();
        if (error) throw error;

        logIfError(
            "handover timeline event",
            await supabase.from("timeline_events").insert({
                care_relationship_id,
                type: "handover_started",
                note: `Care handed over to ${toName}`,
                actor_id: user.id,
                actor_type: "caregiver",
            }),
        );

        return NextResponse.json({ message: "Handover started", handover: data }, { status: 201 });
    } catch (error) {
        return errorResponse(error, "Failed to start handover");
    }
}
