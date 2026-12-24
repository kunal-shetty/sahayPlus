import { NextRequest, NextResponse } from "next/server";
import { recordDose } from "@/lib/record";
import { errorResponse, requireRowInCircle } from "@/lib/server-auth";

// POST /api/medications/:id/skip — anyone in the care circle
export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await params;
        const who = await requireRowInCircle(req, "medications", id);
        const body = await req.json().catch(() => ({}));
        const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : null;
        const log = await recordDose(who, id, false, { note });
        return NextResponse.json({ message: "Medication marked as skipped", log }, { status: 201 });
    } catch (error) {
        return errorResponse(error, "Failed to mark medication as skipped");
    }
}
