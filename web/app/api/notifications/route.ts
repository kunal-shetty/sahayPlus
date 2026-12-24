/**
 * @file route.ts
 * @description The signed-in user's notifications.  They are only ever created
 * on the server (lib/push.ts), next to the change they are about.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { clampInt, errorResponse, requireUser } from "@/lib/server-auth";

/** GET /api/notifications — the signed-in user's own notifications. */
export async function GET(req: NextRequest) {
    try {
        const user = await requireUser(req);
        const { searchParams } = new URL(req.url);
        const limit = clampInt(searchParams.get("limit"), 50, 1, 100);
        const offset = clampInt(searchParams.get("offset"), 0, 0, 100_000);

        const { data, error, count } = await supabase
            .from("notifications")
            .select("*", { count: "exact" })
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .range(offset, offset + limit - 1);
        if (error) throw error;

        return NextResponse.json(
            { notifications: data, limit, offset, total: count },
            { status: 200 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to fetch notifications");
    }
}
