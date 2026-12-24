import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { errorResponse, requireRowInCircle } from "@/lib/server-auth";

// DELETE /api/emergency-contacts/:id — primary caregiver only
export async function DELETE(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await params;
        await requireRowInCircle(req, "emergency_contacts", id, { manage: true });

        const { error } = await supabase.from("emergency_contacts").delete().eq("id", id);
        if (error) throw error;

        return NextResponse.json({ message: "Emergency contact removed", id }, { status: 200 });
    } catch (error) {
        return errorResponse(error, "Failed to remove emergency contact");
    }
}
