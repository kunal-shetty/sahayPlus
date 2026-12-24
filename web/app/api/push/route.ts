/**
 * @file route.ts
 * @description Registers the phones and browsers that get notifications.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { vapidPublicKey } from "@/lib/push";
import { errorResponse, HttpError, requireUser } from "@/lib/server-auth";

/** The push services browsers use. The server calls these addresses, so no others are accepted. */
const PUSH_HOSTS =
    /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;

function isPushEndpoint(value: unknown): value is string {
    try {
        const url = new URL(String(value));
        return url.protocol === "https:" && !url.port && PUSH_HOSTS.test(url.hostname);
    } catch {
        return false;
    }
}

/** GET /api/push — the key a browser needs to subscribe, or null when push isn't set up. */
export async function GET() {
    return NextResponse.json({ key: vapidPublicKey() });
}

/** POST /api/push — { kind: "android", token } or { kind: "web", subscription } */
export async function POST(req: NextRequest) {
    try {
        const user = await requireUser(req);
        const body = await req.json().catch(() => ({}));
        let address: string;
        let keys: { p256dh: string; auth: string } | null = null;

        if (body.kind === "android") {
            if (typeof body.token !== "string" || !body.token || body.token.length > 4096) {
                throw new HttpError(400, "token is required");
            }
            address = body.token;
        } else if (body.kind === "web") {
            const s = body.subscription;
            if (!isPushEndpoint(s?.endpoint) || typeof s.keys?.p256dh !== "string" || typeof s.keys?.auth !== "string") {
                throw new HttpError(400, "That is not a push subscription");
            }
            address = s.endpoint;
            keys = { p256dh: s.keys.p256dh, auth: s.keys.auth };
        } else {
            throw new HttpError(400, 'kind must be "android" or "web"');
        }

        // The device moves to whoever signed in on it last.
        const { error } = await supabase
            .from("push_devices")
            .upsert(
                { user_id: user.id, kind: body.kind, address, keys, updated_at: new Date().toISOString() },
                { onConflict: "address" },
            );
        if (error) throw error;
        return NextResponse.json({ ok: true });
    } catch (error) {
        return errorResponse(error, "Could not turn on notifications");
    }
}

/** DELETE /api/push — { address } stops notifications on one device. */
export async function DELETE(req: NextRequest) {
    try {
        const user = await requireUser(req);
        const body = await req.json().catch(() => ({}));
        const { error } = await supabase
            .from("push_devices")
            .delete()
            .eq("user_id", user.id)
            .eq("address", String(body.address || ""));
        if (error) throw error;
        return NextResponse.json({ ok: true });
    } catch (error) {
        return errorResponse(error, "Could not turn off notifications");
    }
}
