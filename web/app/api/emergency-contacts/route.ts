/**
 * @file route.ts
 * @description Emergency contacts for a care circle.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { errorResponse, HttpError, requireCircle } from "@/lib/server-auth";

/** GET /api/emergency-contacts?care_relationship_id=… */
export async function GET(req: NextRequest) {
    try {
        const crId = new URL(req.url).searchParams.get("care_relationship_id");
        await requireCircle(req, crId);

        const { data, error } = await supabase
            .from("emergency_contacts")
            .select("*")
            .eq("care_relationship_id", crId!)
            .order("is_primary", { ascending: false });
        if (error) throw error;

        return NextResponse.json({ contacts: data }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to fetch emergency contacts");
    }
}

/** POST /api/emergency-contacts — primary caregiver only. */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const { care_relationship_id, name, relationship, phone, is_primary } = body;
        await requireCircle(req, care_relationship_id, { manage: true });

        if (typeof name !== "string" || !name.trim() || typeof phone !== "string" || !phone.trim()) {
            throw new HttpError(400, "Missing required fields: name, phone");
        }

        const { data, error } = await supabase
            .from("emergency_contacts")
            .insert({
                care_relationship_id,
                name: name.trim().slice(0, 100),
                relationship: typeof relationship === "string" ? relationship.slice(0, 50) : null,
                phone: phone.trim().slice(0, 20),
                is_primary: Boolean(is_primary),
            })
            .select()
            .single();
        if (error) throw error;

        return NextResponse.json(
            { message: "Emergency contact added", contact: data },
            { status: 201 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to add emergency contact");
    }
}
