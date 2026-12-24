import { NextRequest, NextResponse } from "next/server";
import { loadHome } from "@/lib/home";
import { errorResponse, requireUser } from "@/lib/server-auth";

/** GET /api/home — today, for the Android app (lib/home.ts). */
export async function GET(req: NextRequest) {
    try {
        const user = await requireUser(req);
        return NextResponse.json({
            user: { id: user.id, name: user.name, role: user.role, care_code: user.care_code },
            ...(await loadHome(user.id)),
        });
    } catch (error) {
        return errorResponse(error, "Could not load today");
    }
}
