/**
 * @file route.ts
 * @description Finds the pending safety check closest to a trigger time.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { errorResponse, HttpError, requireCircle } from "@/lib/server-auth";

/** GET /api/safety-checks?care_relationship_id=…&triggered_at=ISO */
export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const crId = searchParams.get("care_relationship_id");
        const triggeredAt = searchParams.get("triggered_at");
        await requireCircle(req, crId);

        const t = triggeredAt ? Date.parse(triggeredAt) : NaN;
        if (isNaN(t)) throw new HttpError(400, "triggered_at must be an ISO date");

        const { data, error } = await supabase
            .from("safety_checks")
            .select("*")
            .eq("care_relationship_id", crId!)
            .eq("status", "pending_check")
            .gte("triggered_at", new Date(t - 60000).toISOString())
            .lte("triggered_at", new Date(t + 60000).toISOString())
            .order("triggered_at", { ascending: false })
            .limit(1)
            .maybeSingle();
        if (error) throw error;

        return NextResponse.json({ safety_check: data }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to fetch safety check");
    }
}
