import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { generateUniqueCareCode } from "@/lib/circles";
import {
    clientIp,
    enforceRateLimit,
    errorResponse,
    HttpError,
} from "@/lib/server-auth";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_ROLES = ["caregiver", "care_receiver"] as const;

/**
 * POST /api/auth/register — create an account with email + password.
 *
 * The account is created with the admin API (email pre-confirmed, so no
 * email delivery is needed), then the browser signs in with
 * supabase.auth.signInWithPassword.  Signing in never goes through this
 * server: Supabase Auth checks the password and rate-limits attempts.
 */
export async function POST(req: NextRequest) {
    try {
        enforceRateLimit(`register:${clientIp(req)}`, 10, 15 * 60_000);

        const body = await req.json().catch(() => ({}));
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const name = String(body.name || "").trim();
        const role = body.role;

        if (!EMAIL_RE.test(email) || email.length > 254) {
            throw new HttpError(400, "Please enter a valid email address.");
        }
        if (password.length < 8 || password.length > 72) {
            throw new HttpError(400, "Password must be 8 to 72 characters long.");
        }
        if (!name || name.length > 100) {
            throw new HttpError(400, "Please enter your name (up to 100 characters).");
        }
        if (!VALID_ROLES.includes(role)) {
            throw new HttpError(400, "Please choose caregiver or care receiver.");
        }

        const { data: created, error: createError } =
            await supabase.auth.admin.createUser({
                email,
                password,
                email_confirm: true,
                user_metadata: { name, role },
            });

        if (createError || !created?.user) {
            const msg = createError?.message?.toLowerCase() || "";
            if (msg.includes("already") || createError?.status === 422) {
                throw new HttpError(
                    409,
                    "An account with this email already exists. Please sign in instead.",
                );
            }
            console.error("[register] createUser failed:", createError);
            throw new HttpError(500, "Could not create the account. Please try again.");
        }

        const care_code =
            role === "care_receiver" ? await generateUniqueCareCode() : null;

        // The handle_new_user trigger normally creates the row; upsert so this
        // still works if the trigger is missing.
        const { data: user, error: profileError } = await supabase
            .from("users")
            .upsert(
                { id: created.user.id, email, name, role, care_code },
                { onConflict: "id" },
            )
            .select("id, email, name, role, care_code")
            .single();

        if (profileError) {
            // Don't leave a half-created account behind.
            await supabase.auth.admin.deleteUser(created.user.id);
            console.error("[register] profile upsert failed:", profileError);
            throw new HttpError(500, "Could not create the account. Please try again.");
        }

        return NextResponse.json({ user }, { status: 201 });
    } catch (error) {
        return errorResponse(error, "Could not create the account");
    }
}
