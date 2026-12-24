import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
    enforceRateLimit,
    errorResponse,
    HttpError,
    logIfError,
    requireUser,
} from "@/lib/server-auth";

/**
 * POST /api/care-relationships/link — a caregiver enters a care receiver's
 * 6-character code.
 *
 * - No circle yet for that receiver: one is created and the caller becomes
 *   its primary caregiver (active straight away).
 * - Circle already exists: the caller joins as a member with status
 *   "pending" and the primary caregiver is asked to approve.
 *
 * A wrong code is always a 404; there is no fallback that could link the
 * caller to someone else.
 */
export async function POST(req: NextRequest) {
    try {
        const user = await requireUser(req);
        if (user.role !== "caregiver") {
            throw new HttpError(403, "Only caregivers can link with a care code.");
        }
        // 10 tries per 15 minutes stops anyone guessing codes.
        enforceRateLimit(`link:${user.id}`, 10, 15 * 60_000);

        const body = await req.json().catch(() => ({}));
        const code = String(body.care_code || "").toUpperCase().trim();
        if (!/^[A-Z0-9]{6}$/.test(code)) {
            throw new HttpError(400, "A care code is 6 letters or numbers.");
        }

        const { data: receiver } = await supabase
            .from("users")
            .select("id, name, role")
            .eq("care_code", code)
            .maybeSingle();

        if (!receiver || receiver.role !== "care_receiver") {
            throw new HttpError(
                404,
                "No care receiver found with that code. Please check and try again.",
            );
        }
        if (receiver.id === user.id) {
            throw new HttpError(400, "You can't link to yourself.");
        }

        const careReceiver = { id: receiver.id, name: receiver.name };

        let { data: relationship } = await supabase
            .from("care_relationships")
            .select("id, caregiver_id")
            .eq("care_receiver_id", receiver.id)
            .maybeSingle();

        // First caregiver: create the circle and become its primary.
        if (!relationship) {
            const { data: created, error: createError } = await supabase
                .from("care_relationships")
                .insert({ caregiver_id: user.id, care_receiver_id: receiver.id })
                .select("id, caregiver_id")
                .single();

            if (created) {
                const { error: memberError } = await supabase
                    .from("care_members")
                    .insert({
                        care_relationship_id: created.id,
                        user_id: user.id,
                        member_role: "primary",
                        status: "active",
                        approved_at: new Date().toISOString(),
                    });
                if (memberError) {
                    await supabase.from("care_relationships").delete().eq("id", created.id);
                    throw memberError;
                }
                return NextResponse.json({
                    status: "active",
                    access: "primary",
                    relationship_id: created.id,
                    care_receiver: careReceiver,
                });
            }

            // Someone else created it at the same moment (unique
            // care_receiver_id): fall through and join as a member.
            if (createError?.code !== "23505") throw createError;
            const again = await supabase
                .from("care_relationships")
                .select("id, caregiver_id")
                .eq("care_receiver_id", receiver.id)
                .single();
            relationship = again.data;
            if (!relationship) throw new Error("Circle vanished after conflict");
        }

        const { data: existing } = await supabase
            .from("care_members")
            .select("member_role, status")
            .eq("care_relationship_id", relationship.id)
            .eq("user_id", user.id)
            .maybeSingle();

        if (existing) {
            return NextResponse.json({
                status: existing.status,
                access: existing.member_role,
                relationship_id: relationship.id,
                care_receiver: careReceiver,
                message:
                    existing.status === "active"
                        ? "Already linked"
                        : "Waiting for the primary caregiver to approve you",
            });
        }

        const { error: joinError } = await supabase.from("care_members").insert({
            care_relationship_id: relationship.id,
            user_id: user.id,
            member_role: "member",
            status: "pending",
        });
        if (joinError && joinError.code !== "23505") throw joinError;

        // Let the primary caregiver know someone is waiting.
        logIfError(
            "notify primary of join request",
            await supabase.from("notifications").insert({
                user_id: relationship.caregiver_id,
                type: "message",
                title: "New caregiver request",
                body: `${user.name} wants to help care for ${receiver.name}. Open Care Roles to approve.`,
                sent_at: new Date().toISOString(),
            }),
        );

        return NextResponse.json({
            status: "pending",
            access: "member",
            relationship_id: relationship.id,
            care_receiver: careReceiver,
            message: "Request sent. The primary caregiver needs to approve you.",
        });
    } catch (error) {
        return errorResponse(error, "Failed to link care code");
    }
}
