import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { errorResponse, HttpError, requireRowInCircle } from "@/lib/server-auth";

// DELETE /api/notes/:id — the note's author or the primary caregiver
export async function DELETE(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await params;
        const { user, access, row } = await requireRowInCircle(req, "contextual_notes", id);
        if (row.created_by !== user.id && access !== "primary") {
            throw new HttpError(403, "Only the person who wrote this note can remove it.");
        }

        const { error } = await supabase.from("contextual_notes").delete().eq("id", id);
        if (error) throw error;

        return NextResponse.json({ message: "Note removed", id }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to remove note");
    }
}
