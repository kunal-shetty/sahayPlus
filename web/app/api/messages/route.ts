/**
 * @file route.ts
 * @description Messages inside a care circle.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { sendMessage } from "@/lib/record";
import { clampInt, errorResponse, requireCircle } from "@/lib/server-auth";

/** GET /api/messages?care_relationship_id=…&limit=…&offset=… */
export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const crId = searchParams.get("care_relationship_id");
        const limit = clampInt(searchParams.get("limit"), 50, 1, 200);
        const offset = clampInt(searchParams.get("offset"), 0, 0, 100_000);
        await requireCircle(req, crId);

        const { data, error, count } = await supabase
            .from("messages")
            .select("*", { count: "exact" })
            .eq("care_relationship_id", crId!)
            .order("created_at", { ascending: false })
            .range(offset, offset + limit - 1);
        if (error) throw error;

        // Sender names, so caregivers can tell each other apart.
        const senderIds = [...new Set((data || []).map((m) => m.from_user_id))];
        const { data: senders } = senderIds.length
            ? await supabase.from("users").select("id, name, role").in("id", senderIds)
            : { data: [] as any[] };
        const byId = new Map((senders || []).map((s: any) => [s.id, s]));

        return NextResponse.json(
            {
                messages: (data || []).map((m) => ({
                    ...m,
                    from_name: byId.get(m.from_user_id)?.name ?? null,
                    from_role: byId.get(m.from_user_id)?.role ?? null,
                })),
                limit,
                offset,
                total: count,
            },
            { status: 200 },
        );
    } catch (error) {
        return errorResponse(error, "Failed to fetch messages");
    }
}

/** POST /api/messages — sent as the signed-in user. */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const who = await requireCircle(req, body.care_relationship_id);
        const data = await sendMessage(who, { text: body.text });

        return NextResponse.json({ message: "Message sent", data }, { status: 201 });
    } catch (error) {
        return errorResponse(error, "Failed to send message");
    }
}
