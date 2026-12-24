/**
 * @file route.ts
 * @description Daily wellness check-ins ("How are you feeling?").
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { recordWellness } from "@/lib/record";
import { errorResponse, requireCircle } from "@/lib/server-auth";

/** GET /api/wellness?care_relationship_id=… */
export async function GET(req: NextRequest) {
    try {
        const crId = new URL(req.url).searchParams.get("care_relationship_id");
        await requireCircle(req, crId);

        const { data, error } = await supabase
            .from("wellness_entries")
            .select("*")
            .eq("care_relationship_id", crId!)
            .order("date", { ascending: false })
            .order("created_at", { ascending: false });
        if (error) throw error;

        return NextResponse.json({ entries: data }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to fetch wellness entries");
    }
}

/** POST /api/wellness — logged as the signed-in user. */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const who = await requireCircle(req, body.care_relationship_id);
        const data = await recordWellness(who, { level: body.level, note: body.note });

        return NextResponse.json(
            { message: "Wellness entry logged", entry: data },
            { status: 201 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to log wellness entry");
    }
}
