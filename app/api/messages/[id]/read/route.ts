import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { errorResponse, requireRowInCircle } from "@/lib/server-auth";

// PATCH /api/messages/:id/read — mark a message you received as read
export async function PATCH(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await params;
        const { user, row } = await requireRowInCircle(req, "messages", id);

        // Reading your own message doesn't count.
        if (row.from_user_id === user.id) {
            return NextResponse.json({ message: "Own message", data: row }, { status: 200 });
        }

        // The column is is_read (there is no read_at column).
        const { data, error } = await supabase
            .from("messages")
            .update({ is_read: true })
            .eq("id", id)
            .select()
            .single();
        if (error) throw error;

        return NextResponse.json({ message: "Message marked as read", data }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to mark message as read");
    }
}
