/**
 * @file route.ts
 * @description In-app notifications.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
    circleCaregiverIds,
    clampInt,
    errorResponse,
    HttpError,
    requireCircle,
    requireUser,
} from "@/lib/server-auth";

const TYPE_ALIASES: Record<string, string> = {
    check_in: "wellness_reminder",
    safety_escalation: "safety_alert",
    help_request: "safety_alert",
    wellness_check_in: "wellness_reminder",
    refill_needed: "refill_warning",
    medication_overdue: "safety_alert",
};

const VALID_TYPES = [
    "medication_reminder",
    "refill_warning",
    "safety_alert",
    "wellness_reminder",
    "message",
    "check_in_suggestion",
    "medication_taken",
];

/** GET /api/notifications — the signed-in user's own notifications. */
export async function GET(req: NextRequest) {
    try {
        const user = await requireUser(req);
        const { searchParams } = new URL(req.url);
        const limit = clampInt(searchParams.get("limit"), 50, 1, 100);
        const offset = clampInt(searchParams.get("offset"), 0, 0, 100_000);

        const { data, error, count } = await supabase
            .from("notifications")
            .select("*", { count: "exact" })
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .range(offset, offset + limit - 1);
        if (error) throw error;

        return NextResponse.json(
            { notifications: data, limit, offset, total: count },
            { status: 200 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to fetch notifications");
    }
}

/**
 * POST /api/notifications — notify every caregiver in a circle (except the
 * sender).  Recipients are worked out on the server; a client can't send a
 * notification to an arbitrary user.
 * Body: { care_relationship_id, type, title, body }
 */
export async function POST(req: NextRequest) {
    try {
        const payload = await req.json().catch(() => ({}));
        const { care_relationship_id, type, title, body } = payload;
        const { user } = await requireCircle(req, care_relationship_id);

        if (typeof title !== "string" || !title.trim() || typeof body !== "string" || !body.trim()) {
            throw new HttpError(400, "Missing required fields: type, title, body");
        }
        const normalizedType = TYPE_ALIASES[type] || type;
        if (!VALID_TYPES.includes(normalizedType)) {
            throw new HttpError(400, `Invalid type. Must be one of: ${VALID_TYPES.join(", ")}`);
        }

        const recipients = await circleCaregiverIds(care_relationship_id, user.id);
        if (recipients.length === 0) {
            return NextResponse.json({ message: "No one to notify", notifications: [] }, { status: 200 });
        }

        const sentAt = new Date().toISOString();
        const { data, error } = await supabase
            .from("notifications")
            .insert(
                recipients.map((user_id) => ({
                    user_id,
                    type: normalizedType,
                    title: title.trim().slice(0, 200),
                    body: body.trim().slice(0, 1000),
                    sent_at: sentAt,
                })),
            )
            .select();
        if (error) throw error;

        return NextResponse.json(
            { message: "Notification created", notifications: data },
            { status: 201 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to create notification");
    }
}
