import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { errorResponse, requireCircle } from "@/lib/server-auth";

// GET /api/day/history?care_relationship_id=… — closed days, newest first
export async function GET(req: NextRequest) {
    try {
        const crId = new URL(req.url).searchParams.get("care_relationship_id");
        await requireCircle(req, crId);

        const { data, error } = await supabase
            .from("day_closures")
            .select("*")
            .eq("care_relationship_id", crId!)
            .order("date", { ascending: false });
        if (error) throw error;

        return NextResponse.json({ closures: data }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to fetch day closure history");
    }
}
