/**
 * @file route.ts
 * @description Signing in from the Android app, which has no Supabase client.
 * The web app signs in with supabase-js directly and doesn't use this.
 */

import { NextRequest, NextResponse } from "next/server";
import { createClient, type Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { clientIp, enforceRateLimit, errorResponse, HttpError } from "@/lib/server-auth";

/** A new client each time, so one person's session can never leak into another request. */
const auth = () =>
    createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
    }).auth;

const tokens = (s: Session) =>
    NextResponse.json({ access_token: s.access_token, refresh_token: s.refresh_token });

/**
 * POST /api/auth/session
 * { action: "login", email, password } | { action: "refresh", refresh_token }
 * | { action: "logout", access_token, device? }
 */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));

        if (body.action === "login") {
            const email = String(body.email || "").trim().toLowerCase();
            enforceRateLimit(`login:${clientIp(req)}`, 20, 15 * 60_000);
            enforceRateLimit(`login:${email}`, 10, 15 * 60_000);
            const { data, error } = await auth().signInWithPassword({
                email,
                password: String(body.password || ""),
            });
            if (data?.session) return tokens(data.session);
            if (error?.status === 429) throw new HttpError(429, "Too many attempts. Please wait a few minutes.");
            if (error?.status && error.status < 500) throw new HttpError(401, "That email and password don't match.");
            throw error || new Error("No session");
        }

        if (body.action === "refresh") {
            const { data, error } = await auth().refreshSession({
                refresh_token: String(body.refresh_token || ""),
            });
            if (data?.session) return tokens(data.session);
            // Only a refused token signs the phone out; an outage must not.
            if (error?.status === 429 || !error?.status || error.status >= 500) {
                throw new HttpError(503, "Couldn't refresh your sign-in. Try again.");
            }
            throw new HttpError(401, "Please sign in again.");
        }

        if (body.action === "logout") {
            const token = String(body.access_token || "");
            const { data } = await supabase.auth.getClaims(token);
            const userId = data?.claims?.sub;
            if (userId) {
                if (typeof body.device === "string") {
                    await supabase.from("push_devices").delete().eq("user_id", userId).eq("address", body.device);
                }
                await supabase.auth.admin.signOut(token, "local");
            }
            return NextResponse.json({ ok: true });
        }

        throw new HttpError(400, "Unknown action");
    } catch (error) {
        return errorResponse(error, "Could not sign in");
    }
}
