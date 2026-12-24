import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
    errorResponse,
    HttpError,
    logIfError,
    requireCircle,
    requireUser,
} from "@/lib/server-auth";

type Params = { params: Promise<{ id: string; userId: string }> };

async function getMember(relationshipId: string, userId: string) {
    const { data } = await supabase
        .from("care_members")
        .select("id, member_role, status")
        .eq("care_relationship_id", relationshipId)
        .eq("user_id", userId)
        .maybeSingle();
    if (!data) throw new HttpError(404, "That person is not in this care team.");
    return data;
}

/**
 * PATCH /api/care-relationships/:id/members/:userId
 * Body: { action: "approve" | "make_primary" }   (primary caregiver only)
 */
export async function PATCH(req: NextRequest, { params }: Params) {
    try {
        const { id, userId } = await params;
        const { user, relationship } = await requireCircle(req, id, { manage: true });
        const body = await req.json().catch(() => ({}));
        const member = await getMember(id, userId);

        if (body.action === "approve") {
            if (member.status === "active") {
                return NextResponse.json({ message: "Already approved" });
            }
            const { error } = await supabase
                .from("care_members")
                .update({
                    status: "active",
                    approved_by: user.id,
                    approved_at: new Date().toISOString(),
                })
                .eq("id", member.id);
            if (error) throw error;

            logIfError(
                "notify approved member",
                await supabase.from("notifications").insert({
                    user_id: userId,
                    type: "message",
                    title: "You're in",
                    body: `${user.name} approved you as a caregiver.`,
                    sent_at: new Date().toISOString(),
                }),
            );
            return NextResponse.json({ message: "Caregiver approved" });
        }

        if (body.action === "make_primary") {
            if (userId === user.id) {
                return NextResponse.json({ message: "You are already the primary caregiver" });
            }
            if (member.status !== "active") {
                throw new HttpError(400, "Approve this caregiver before making them primary.");
            }
            // Demote first: only one primary is allowed per circle.
            const demote = await supabase
                .from("care_members")
                .update({ member_role: "member" })
                .eq("care_relationship_id", id)
                .eq("user_id", user.id);
            if (demote.error) throw demote.error;

            const promote = await supabase
                .from("care_members")
                .update({ member_role: "primary" })
                .eq("id", member.id);
            if (promote.error) {
                // Put the old primary back so the circle is never left without one.
                await supabase
                    .from("care_members")
                    .update({ member_role: "primary" })
                    .eq("care_relationship_id", id)
                    .eq("user_id", user.id);
                throw promote.error;
            }

            logIfError(
                "update primary on relationship",
                await supabase
                    .from("care_relationships")
                    .update({ caregiver_id: userId })
                    .eq("id", relationship.id),
            );
            return NextResponse.json({ message: "Primary caregiver changed" });
        }

        throw new HttpError(400, 'action must be "approve" or "make_primary"');
    } catch (error) {
        return errorResponse(error, "Failed to update the care team");
    }
}

/**
 * DELETE /api/care-relationships/:id/members/:userId
 * - Anyone can remove themselves (leave), except the primary caregiver,
 *   who must hand over the primary role first.
 * - The primary caregiver can remove anyone else, or decline a request.
 */
export async function DELETE(req: NextRequest, { params }: Params) {
    try {
        const { id, userId } = await params;
        // A pending member isn't "in" the circle yet, so they can't pass
        // requireCircle; let them cancel their own request directly.
        const me = await requireUser(req);

        if (me.id === userId) {
            const member = await getMember(id, userId);
            if (member.member_role === "primary") {
                throw new HttpError(
                    400,
                    "Make someone else the primary caregiver before leaving.",
                );
            }
            const { error } = await supabase.from("care_members").delete().eq("id", member.id);
            if (error) throw error;
            return NextResponse.json({ message: "You left the care team" });
        }

        await requireCircle(req, id, { manage: true });
        const member = await getMember(id, userId);
        if (member.member_role === "primary") {
            throw new HttpError(400, "The primary caregiver can't be removed.");
        }
        const { error } = await supabase.from("care_members").delete().eq("id", member.id);
        if (error) throw error;

        return NextResponse.json({
            message: member.status === "pending" ? "Request declined" : "Caregiver removed",
        });
    } catch (error) {
        return errorResponse(error, "Failed to update the care team");
    }
}
