/**
 * @file route.ts
 * @description List and add medications for a care circle.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { refreshPhones } from "@/lib/push";
import { errorResponse, HttpError, requireCircle } from "@/lib/server-auth";

const VALID_TIMES = ["morning", "afternoon", "evening"];

/** GET /api/medications?care_relationship_id=… */
export async function GET(req: NextRequest) {
    try {
        const crId = new URL(req.url).searchParams.get("care_relationship_id");
        await requireCircle(req, crId);

        const { data, error } = await supabase
            .from("medications")
            .select("*")
            .eq("care_relationship_id", crId!)
            .order("time_of_day")
            .order("created_at");
        if (error) throw error;

        return NextResponse.json({ medications: data }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to fetch medications");
    }
}

/** POST /api/medications — primary caregiver only. */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const {
            care_relationship_id,
            name,
            dosage,
            time_of_day,
            time,
            notes,
            simple_explanation,
            refill_days_left,
            pharmacist_note,
        } = body;

        const { user, relationship } = await requireCircle(req, care_relationship_id, { manage: true });

        if (!name || !dosage || !time_of_day) {
            throw new HttpError(400, "Missing required fields: name, dosage, time_of_day");
        }
        if (!VALID_TIMES.includes(time_of_day)) {
            throw new HttpError(
                400,
                `Invalid time_of_day. Must be one of: ${VALID_TIMES.join(", ")}`,
            );
        }

        const { data, error } = await supabase
            .from("medications")
            .insert({
                care_relationship_id,
                name: String(name).slice(0, 100),
                dosage: String(dosage).slice(0, 50),
                time_of_day,
                time: time || null,
                notes: notes || null,
                simple_explanation: simple_explanation || null,
                refill_days_left: refill_days_left ?? null,
                pharmacist_note: pharmacist_note || null,
                is_active: true,
            })
            .select()
            .single();
        if (error) throw error;
        await refreshPhones(relationship, user.id);

        return NextResponse.json(
            { message: "Medication added", medication: data },
            { status: 201 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to add medication");
    }
}
