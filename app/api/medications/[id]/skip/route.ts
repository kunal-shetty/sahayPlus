import { NextRequest } from "next/server";
import { recordDose } from "@/lib/server-doses";

// POST /api/medications/:id/skip — Mark medication as skipped (anyone in the care circle)
export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params;
    return recordDose(req, id, false);
}
