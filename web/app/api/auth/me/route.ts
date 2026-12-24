import { NextRequest, NextResponse } from "next/server";
import { listCircles } from "@/lib/circles";
import { errorResponse, requireUser } from "@/lib/server-auth";

/**
 * GET /api/auth/me — the signed-in user's profile and every care circle
 * they belong to (active and pending).
 */
export async function GET(req: NextRequest) {
    try {
        const user = await requireUser(req);
        const circles = await listCircles(user.id);
        return NextResponse.json({ user, circles }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Could not load your account");
    }
}
