import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { errorResponse, requireCircle } from "@/lib/server-auth";

/**
 * GET /api/care-relationships/:id/members — the care team.
 * Everyone in the circle sees active members; only the primary caregiver
 * sees pending requests and email addresses.
 */
export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await params;
        const { access } = await requireCircle(req, id);
        const isPrimary = access === "primary";

        let query = supabase
            .from("care_members")
            .select("user_id, member_role, status, created_at, approved_at")
            .eq("care_relationship_id", id)
            .order("created_at", { ascending: true });
        if (!isPrimary) query = query.eq("status", "active");

        const { data: members, error } = await query;
        if (error) throw error;

        const ids = (members || []).map((m) => m.user_id);
        const { data: people } = ids.length
            ? await supabase.from("users").select("id, name, email").in("id", ids)
            : { data: [] as any[] };
        const byId = new Map((people || []).map((p: any) => [p.id, p]));

        return NextResponse.json({
            members: (members || []).map((m) => {
                const person = byId.get(m.user_id);
                return {
                    user_id: m.user_id,
                    name: person?.name || "Caregiver",
                    email: isPrimary ? person?.email : undefined,
                    member_role: m.member_role,
                    status: m.status,
                    joined_at: m.approved_at || m.created_at,
                };
            }),
        });
    } catch (error) {
        return errorResponse(error, "Failed to load the care team");
    }
}
