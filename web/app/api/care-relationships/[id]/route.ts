import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { errorResponse, HttpError, requireCircle } from "@/lib/server-auth";

const STATUSES = ["active", "away", "independent"];
const TIMES = ["morning", "afternoon", "evening"];

/**
 * GET /api/care-relationships/:id — the circle, plus the names of the
 * receiver and primary caregiver and the caller's own access level.
 */
export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await params;
        const { relationship, access } = await requireCircle(req, id);

        const { data: people } = await supabase
            .from("users")
            .select("id, name, nickname, care_code")
            .in("id", [relationship.care_receiver_id, relationship.caregiver_id]);

        const receiver = people?.find((p) => p.id === relationship.care_receiver_id);
        const primary = people?.find((p) => p.id === relationship.caregiver_id);

        return NextResponse.json(
            {
                relationship,
                access,
                care_receiver: receiver
                    ? {
                          id: receiver.id,
                          name: receiver.name,
                          nickname: receiver.nickname,
                          // Only people in the circle see the code; the primary
                          // needs it to invite more caregivers.
                          care_code: receiver.care_code,
                      }
                    : null,
                primary_caregiver: primary
                    ? { id: primary.id, name: primary.name }
                    : null,
            },
            { status: 200 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to fetch care relationship");
    }
}

/**
 * PATCH /api/care-relationships/:id — caregiver status and the receiver's
 * independent times.  No other column can be changed here.
 */
export async function PATCH(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await params;
        await requireCircle(req, id, { caregiverOnly: true });
        const body = await req.json().catch(() => ({}));

        const updates: Record<string, any> = {};
        if (body.caregiver_status !== undefined) {
            if (!STATUSES.includes(body.caregiver_status)) {
                throw new HttpError(400, "Invalid caregiver_status");
            }
            updates.caregiver_status = body.caregiver_status;
        }
        if (body.away_until !== undefined) {
            if (body.away_until !== null && isNaN(Date.parse(body.away_until))) {
                throw new HttpError(400, "Invalid away_until");
            }
            updates.away_until = body.away_until;
        }
        if (body.independent_times !== undefined) {
            if (
                !Array.isArray(body.independent_times) ||
                !body.independent_times.every((t: unknown) => TIMES.includes(t as string))
            ) {
                throw new HttpError(400, "Invalid independent_times");
            }
            updates.independent_times = body.independent_times;
        }
        if (Object.keys(updates).length === 0) {
            throw new HttpError(400, "Nothing to update");
        }

        const { data, error } = await supabase
            .from("care_relationships")
            .update(updates)
            .eq("id", id)
            .select()
            .single();
        if (error) throw error;

        return NextResponse.json(
            { message: "Care relationship updated", relationship: data },
            { status: 200 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to update care relationship");
    }
}
