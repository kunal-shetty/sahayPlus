import { NextResponse } from "next/server";
import { enforceRateLimit, errorResponse, requireUser } from "@/lib/server-auth";
import { transcribe } from "@/lib/transcribe";

// POST /api/voice/transcribe — speech to text (signed-in users only)
export async function POST(req: Request) {
    try {
        const user = await requireUser(req);
        enforceRateLimit(`transcribe:${user.id}`, 30, 10 * 60_000);
        return NextResponse.json({ text: await transcribe(await req.formData()) });
    } catch (error) {
        return errorResponse(error, "Failed to transcribe audio");
    }
}
