/**
 * @file route.ts
 * @description Pharmacist contacts for a care circle.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
    errorResponse,
    HttpError,
    requireCircle,
    requireRowInCircle,
} from "@/lib/server-auth";

/** GET /api/pharmacist-contacts?care_relationship_id=… */
export async function GET(req: NextRequest) {
    try {
        const crId = new URL(req.url).searchParams.get("care_relationship_id");
        await requireCircle(req, crId);

        const { data, error } = await supabase
            .from("pharmacist_contacts")
            .select("*")
            .eq("care_relationship_id", crId!)
            .order("created_at", { ascending: false });
        if (error) throw error;

        return NextResponse.json({ contacts: data }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to fetch pharmacist contacts");
    }
}

/** POST /api/pharmacist-contacts — primary caregiver only. */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const { care_relationship_id, name, phone, address, note } = body;
        await requireCircle(req, care_relationship_id, { manage: true });

        if (typeof name !== "string" || !name.trim()) {
            throw new HttpError(400, "Missing required field: name");
        }

        const { data, error } = await supabase
            .from("pharmacist_contacts")
            .insert({
                care_relationship_id,
                name: name.trim().slice(0, 100),
                phone: typeof phone === "string" ? phone.slice(0, 20) : null,
                address: typeof address === "string" ? address.slice(0, 500) : null,
                note: typeof note === "string" ? note.slice(0, 1000) : null,
            })
            .select()
            .single();
        if (error) throw error;

        return NextResponse.json(
            { message: "Pharmacist contact added", contact: data },
            { status: 201 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to add pharmacist contact");
    }
}

/** DELETE /api/pharmacist-contacts?id=… — primary caregiver only. */
export async function DELETE(req: NextRequest) {
    try {
        const id = new URL(req.url).searchParams.get("id");
        if (!id) throw new HttpError(400, "Missing required query param: id");
        await requireRowInCircle(req, "pharmacist_contacts", id, { manage: true });

        const { error } = await supabase.from("pharmacist_contacts").delete().eq("id", id);
        if (error) throw error;

        return NextResponse.json({ message: "Pharmacist contact deleted" }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to delete pharmacist contact");
    }
}
