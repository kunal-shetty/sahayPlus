import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { toLocalDateString } from "@/lib/utils";
import {
    actorTypeOf,
    errorResponse,
    logIfError,
    requireCircle,
} from "@/lib/server-auth";

const count = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : 0);

/**
 * POST /api/day/close — close today for the circle.  Closing again the
 * same day updates the existing closure instead of failing.
 */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const { care_relationship_id } = body;
        const { user } = await requireCircle(req, care_relationship_id, { caregiverOnly: true });

        const total = count(body.total_meds);
        const taken = Math.min(count(body.taken_count), total);

        const { data, error } = await supabase
            .from("day_closures")
            .upsert(
                {
                    care_relationship_id,
                    date: toLocalDateString(),
                    closed_at: new Date().toISOString(),
                    all_taken: Boolean(body.all_taken),
                    total_meds: total,
                    taken_count: taken,
                    closed_by: user.id,
                },
                { onConflict: "care_relationship_id,date" },
            )
            .select()
            .single();
        if (error) throw error;

        logIfError(
            "day closed timeline event",
            await supabase.from("timeline_events").insert({
                care_relationship_id,
                type: "day_closed",
                note: `Day closed with ${taken}/${total} taken`,
                actor_id: user.id,
                actor_type: actorTypeOf(user),
            }),
        );

        return NextResponse.json(
            { message: "Day closed successfully", closure: data },
            { status: 201 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to close day");
    }
}
