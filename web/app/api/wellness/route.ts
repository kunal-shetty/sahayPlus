/**
 * @file route.ts
 * @description Daily wellness check-ins ("How are you feeling?").
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { toLocalDateString } from "@/lib/utils";
import {
    actorTypeOf,
    errorResponse,
    HttpError,
    logIfError,
    requireCircle,
} from "@/lib/server-auth";

const VALID_LEVELS = ["great", "okay", "not_great"];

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
        const { care_relationship_id, level, note } = body;
        const { user } = await requireCircle(req, care_relationship_id);

        const normalizedLevel = level === "notGreat" ? "not_great" : level;
        if (!VALID_LEVELS.includes(normalizedLevel)) {
            throw new HttpError(400, `Invalid level. Must be one of: ${VALID_LEVELS.join(", ")}`);
        }
        const cleanNote = typeof note === "string" ? note.slice(0, 1000) : null;

        const { data, error } = await supabase
            .from("wellness_entries")
            .insert({
                care_relationship_id,
                user_id: user.id,
                date: toLocalDateString(),
                level: normalizedLevel,
                note: cleanNote || null,
            })
            .select()
            .single();
        if (error) throw error;

        logIfError(
            "wellness timeline event",
            await supabase.from("timeline_events").insert({
                care_relationship_id,
                type: "wellness_logged",
                note: `Feeling ${level}${cleanNote ? `: ${cleanNote}` : ""}`,
                actor_id: user.id,
                actor_type: actorTypeOf(user),
            }),
        );

        return NextResponse.json(
            { message: "Wellness entry logged", entry: data },
            { status: 201 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to log wellness entry");
    }
}
