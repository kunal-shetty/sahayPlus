import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { refreshPhones } from "@/lib/push";
import { errorResponse, HttpError, requireRowInCircle } from "@/lib/server-auth";

type Params = { params: Promise<{ id: string }> };

const VALID_TIMES = ["morning", "afternoon", "evening"];

/** Columns a client may change, and whether changing them needs the primary. */
const EDITABLE: Record<string, { primaryOnly: boolean }> = {
    name: { primaryOnly: true },
    dosage: { primaryOnly: true },
    time_of_day: { primaryOnly: true },
    time: { primaryOnly: true },
    notes: { primaryOnly: true },
    simple_explanation: { primaryOnly: true },
    is_active: { primaryOnly: true },
    // Day-to-day upkeep any caregiver can do:
    refill_days_left: { primaryOnly: false },
    pharmacist_note: { primaryOnly: false },
};

/** GET /api/medications/:id */
export async function GET(req: NextRequest, { params }: Params) {
    try {
        const { id } = await params;
        const { row } = await requireRowInCircle(req, "medications", id);
        return NextResponse.json({ medication: row }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to fetch medication");
    }
}

/**
 * PATCH /api/medications/:id — only the columns in EDITABLE are accepted;
 * anything else (ids, care_relationship_id, timestamps) is rejected.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
    try {
        const { id } = await params;
        const body = await req.json().catch(() => ({}));

        const unknown = Object.keys(body).filter((k) => !(k in EDITABLE));
        if (unknown.length) {
            throw new HttpError(400, `These fields can't be changed: ${unknown.join(", ")}`);
        }
        const updates: Record<string, any> = {};
        for (const key of Object.keys(EDITABLE)) {
            if (body[key] !== undefined) updates[key] = body[key];
        }
        if (Object.keys(updates).length === 0) {
            throw new HttpError(400, "Nothing to update");
        }
        if (updates.time_of_day !== undefined && !VALID_TIMES.includes(updates.time_of_day)) {
            throw new HttpError(400, "Invalid time_of_day");
        }
        if (
            updates.refill_days_left !== undefined &&
            updates.refill_days_left !== null &&
            (!Number.isInteger(updates.refill_days_left) || updates.refill_days_left < 0)
        ) {
            throw new HttpError(400, "refill_days_left must be a whole number of days");
        }

        const needsPrimary = Object.keys(updates).some((k) => EDITABLE[k].primaryOnly);
        const { user, relationship } = await requireRowInCircle(req, "medications", id, {
            manage: needsPrimary,
            caregiverOnly: true,
        });

        const { data, error } = await supabase
            .from("medications")
            .update({ ...updates, updated_at: new Date().toISOString() })
            .eq("id", id)
            .select()
            .single();
        if (error) throw error;
        await refreshPhones(relationship, user.id);

        return NextResponse.json(
            { message: "Medication updated", medication: data },
            { status: 200 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to update medication");
    }
}

/** DELETE /api/medications/:id — primary caregiver only. */
export async function DELETE(req: NextRequest, { params }: Params) {
    try {
        const { id } = await params;
        const { user, relationship } = await requireRowInCircle(req, "medications", id, { manage: true });

        const { error } = await supabase.from("medications").delete().eq("id", id);
        if (error) throw error;
        await refreshPhones(relationship, user.id);

        return NextResponse.json({ message: "Medication removed", id }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to remove medication");
    }
}
