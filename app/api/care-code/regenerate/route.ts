import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { generateUniqueCareCode } from "@/lib/circles";
import {
    enforceRateLimit,
    errorResponse,
    HttpError,
    requireUser,
} from "@/lib/server-auth";

/**
 * POST /api/care-code/regenerate — a care receiver replaces their care
 * code, e.g. after sharing it with the wrong person.  The old code stops
 * working immediately; caregivers already in the circle are unaffected.
 */
export async function POST(req: NextRequest) {
    try {
        const user = await requireUser(req);
        if (user.role !== "care_receiver") {
            throw new HttpError(403, "Only care receivers have a care code.");
        }
        enforceRateLimit(`regen:${user.id}`, 5, 60 * 60_000);

        const care_code = await generateUniqueCareCode();
        const { error } = await supabase
            .from("users")
            .update({ care_code })
            .eq("id", user.id);
        if (error) throw error;

        return NextResponse.json({ care_code });
    } catch (error) {
        return errorResponse(error, "Could not create a new code");
    }
}
