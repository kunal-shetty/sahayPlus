import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { errorResponse, logIfError, requireCircle } from "@/lib/server-auth";

// GET /api/handover/current?care_relationship_id=… — the active handover, if any
export async function GET(req: NextRequest) {
    try {
        const crId = new URL(req.url).searchParams.get("care_relationship_id");
        await requireCircle(req, crId);

        const { data, error } = await supabase
            .from("handovers")
            .select("*")
            .eq("care_relationship_id", crId!)
            .eq("is_active", true)
            .order("start_date", { ascending: false })
            .limit(1)
            .maybeSingle();
        if (error) throw error;

        // Expire it once its end date has passed.
        if (data && data.end_date && new Date(data.end_date).getTime() <= Date.now()) {
            const closed = await supabase
                .from("handovers")
                .update({ is_active: false })
                .eq("id", data.id)
                .eq("is_active", true)
                .select("id");
            logIfError("expire handover", closed);

            // Only the request that actually flipped it writes the event,
            // so polling clients don't add duplicates.
            if (closed.data && closed.data.length > 0) {
                logIfError(
                    "handover expired timeline event",
                    await supabase.from("timeline_events").insert({
                        care_relationship_id: data.care_relationship_id,
                        type: "handover_ended",
                        note: `Care handover to ${data.to_person_name} expired. Primary caregiver restored.`,
                        actor_id: data.from_caregiver_id,
                        actor_type: "caregiver",
                    }),
                );
            }
            return NextResponse.json({ handover: null, expired: true }, { status: 200 });
        }

        return NextResponse.json({ handover: data }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to fetch current handover");
    }
}
