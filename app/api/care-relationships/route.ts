/**
 * @file route.ts
 * @description Lists the signed-in user's care circles.
 * Circles are created by linking with a care code
 * (POST /api/care-relationships/link), never directly.
 */

import { NextRequest, NextResponse } from "next/server";
import { listCircles } from "@/lib/circles";
import { errorResponse, requireUser } from "@/lib/server-auth";

/** GET /api/care-relationships — every circle the caller belongs to. */
export async function GET(req: NextRequest) {
    try {
        const user = await requireUser(req);
        const circles = await listCircles(user.id);
        return NextResponse.json({ circles }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to fetch care relationships");
    }
}
