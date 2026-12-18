/**
 * @file route.ts
 * @description Dose logs for every medication in a care circle.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { errorResponse, requireCircle } from "@/lib/server-auth";

/** GET /api/medication-logs?care_relationship_id=…[&date=YYYY-MM-DD] */
export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const crId = searchParams.get("care_relationship_id");
        const date = searchParams.get("date");
        await requireCircle(req, crId);

        const { data: meds, error: medsError } = await supabase
            .from("medications")
            .select("id")
            .eq("care_relationship_id", crId!);
        if (medsError) throw medsError;

        const medIds = (meds || []).map((m) => m.id);
        if (medIds.length === 0) {
            return NextResponse.json({ logs: [] }, { status: 200 });
        }

        let query = supabase
            .from("medication_logs")
            .select("*")
            .in("medication_id", medIds)
            .order("created_at", { ascending: false });
        if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
            query = query.eq("date", date);
        }

        const { data: logs, error } = await query;
        if (error) throw error;

        return NextResponse.json({ logs: logs || [] }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to fetch logs");
    }
}
