/**
 * @file server-auth.ts
 * @description Authentication and authorization helpers for API routes.
 *
 * Every API route uses the service-role Supabase client, which bypasses
 * Row Level Security.  So the routes themselves must decide who may do what.
 * The rule is simple:
 *
 *   1. Identify the caller from the Supabase access token in the
 *      `Authorization: Bearer <token>` header (never from the request body).
 *   2. Check that the caller belongs to the care circle being touched:
 *        - the care receiver of the circle            -> "receiver"
 *        - the circle's primary caregiver (active)     -> "primary"
 *        - any other approved caregiver in the circle  -> "member"
 *   3. Actions that change the care plan (medications, contacts, team,
 *      handover) need "primary".
 *
 * Server-only: never import this from a client component.
 */

import { NextResponse } from "next/server";
import { supabase } from "./supabase";

/** An error that maps straight to an HTTP response. */
export class HttpError extends Error {
    status: number;
    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

export type UserRole = "caregiver" | "care_receiver" | "pharmacist";

/** The caller's profile row from public.users. */
export interface AppUser {
    id: string;
    email: string;
    name: string;
    nickname: string | null;
    role: UserRole | null;
    care_code: string | null;
}

/** How the caller relates to a care circle. */
export type CircleAccess = "receiver" | "primary" | "member";

export interface CircleContext {
    user: AppUser;
    relationship: {
        id: string;
        caregiver_id: string;
        care_receiver_id: string;
        [key: string]: any;
    };
    access: CircleAccess;
}

const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
    return typeof value === "string" && UUID_RE.test(value);
}

/**
 * Identifies the caller from the bearer token.
 * @throws HttpError 401 when the token is missing, invalid or expired.
 */
export async function requireUser(req: Request): Promise<AppUser> {
    const header = req.headers.get("authorization") || "";
    const token = header.toLowerCase().startsWith("bearer ")
        ? header.slice(7).trim()
        : "";
    if (!token) throw new HttpError(401, "Please sign in again.");

    // Verifies the signature and expiry.  With asymmetric JWT signing keys
    // this happens locally (no round trip); otherwise supabase-js asks the
    // Auth server.
    const { data, error } = await supabase.auth.getClaims(token);
    const userId = data?.claims?.sub;
    if (error || !userId) {
        throw new HttpError(401, "Your session has expired. Please sign in again.");
    }

    const { data: profile } = await supabase
        .from("users")
        .select("id, email, name, nickname, role, care_code")
        .eq("id", userId)
        .maybeSingle();

    if (!profile) throw new HttpError(401, "Account not found.");
    return profile as AppUser;
}

/**
 * Works out how `userId` relates to the care circle `relationshipId`.
 * @returns null when the user is not part of the circle (or it does not exist).
 */
export async function getCircleAccess(
    userId: string,
    relationshipId: string,
): Promise<{ relationship: CircleContext["relationship"]; access: CircleAccess } | null> {
    if (!isUuid(relationshipId)) return null;

    const { data: relationship } = await supabase
        .from("care_relationships")
        .select("*")
        .eq("id", relationshipId)
        .maybeSingle();
    if (!relationship) return null;

    if (relationship.care_receiver_id === userId) {
        return { relationship, access: "receiver" };
    }

    const { data: member } = await supabase
        .from("care_members")
        .select("member_role, status")
        .eq("care_relationship_id", relationshipId)
        .eq("user_id", userId)
        .maybeSingle();

    if (!member || member.status !== "active") return null;
    return {
        relationship,
        access: member.member_role === "primary" ? "primary" : "member",
    };
}

export interface CircleOptions {
    /** Only the primary caregiver may do this. */
    manage?: boolean;
    /** Only caregivers (primary or member) may do this. */
    caregiverOnly?: boolean;
}

function checkOptions(access: CircleAccess, opts: CircleOptions) {
    if (opts.manage && access !== "primary") {
        throw new HttpError(
            403,
            "Only the primary caregiver can make this change.",
        );
    }
    if (opts.caregiverOnly && access === "receiver") {
        throw new HttpError(403, "Only caregivers can do this.");
    }
}

/**
 * Authenticates the caller and checks they belong to the given circle.
 * @throws HttpError 400 / 401 / 403
 */
export async function requireCircle(
    req: Request,
    relationshipId: string | null | undefined,
    opts: CircleOptions = {},
): Promise<CircleContext> {
    const user = await requireUser(req);
    if (!relationshipId) {
        throw new HttpError(400, "care_relationship_id is required");
    }
    const found = await getCircleAccess(user.id, relationshipId);
    if (!found) {
        throw new HttpError(403, "You don't have access to this person's care.");
    }
    checkOptions(found.access, opts);
    return { user, ...found };
}

/**
 * Like requireCircle, but starts from a row id in a table that has a
 * `care_relationship_id` column (medications, notes, contacts, ...).
 * Returns the row as well.
 * @throws HttpError 404 when the row does not exist or is not visible.
 */
export async function requireRowInCircle(
    req: Request,
    table: string,
    rowId: string,
    opts: CircleOptions = {},
): Promise<CircleContext & { row: any }> {
    const user = await requireUser(req);
    if (!isUuid(rowId)) throw new HttpError(404, "Not found");

    const { data: row } = await supabase
        .from(table)
        .select("*")
        .eq("id", rowId)
        .maybeSingle();
    if (!row) throw new HttpError(404, "Not found");

    const found = await getCircleAccess(user.id, row.care_relationship_id);
    // Same answer as "doesn't exist", so ids from other circles can't be probed.
    if (!found) throw new HttpError(404, "Not found");
    checkOptions(found.access, opts);
    return { user, ...found, row };
}

/** The timeline actor type for this user. */
export function actorTypeOf(user: AppUser): "caregiver" | "care_receiver" {
    return user.role === "care_receiver" ? "care_receiver" : "caregiver";
}

/** User ids of every active caregiver in a circle, optionally minus one. */
export async function circleCaregiverIds(
    relationshipId: string,
    excludeUserId?: string,
): Promise<string[]> {
    const { data } = await supabase
        .from("care_members")
        .select("user_id")
        .eq("care_relationship_id", relationshipId)
        .eq("status", "active");
    return (data || [])
        .map((m: any) => String(m.user_id))
        .filter((id) => id !== excludeUserId);
}

/** Parses an integer query param and keeps it inside [min, max]. */
export function clampInt(
    value: string | null,
    fallback: number,
    min: number,
    max: number,
): number {
    const n = Number.parseInt(value ?? "", 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

/**
 * Very small in-memory rate limiter (per server instance).  Good enough to
 * stop someone hammering the care-code or AI endpoints from one session;
 * use a shared store (e.g. Upstash) if this ever runs on many instances.
 * @returns true when the call is allowed.
 */
const buckets = new Map<string, number[]>();
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
    const now = Date.now();
    const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
    if (hits.length >= limit) {
        buckets.set(key, hits);
        return false;
    }
    hits.push(now);
    buckets.set(key, hits);
    if (buckets.size > 5000) {
        // Drop stale keys so the map can't grow without bound.
        for (const [k, v] of buckets) {
            if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
        }
    }
    return true;
}

/** Throws 429 when the caller is over the limit. */
export function enforceRateLimit(key: string, limit: number, windowMs: number) {
    if (!rateLimit(key, limit, windowMs)) {
        throw new HttpError(429, "Too many attempts. Please wait a few minutes and try again.");
    }
}

/** Best-effort client IP for rate-limiting unauthenticated endpoints. */
export function clientIp(req: Request): string {
    return (
        req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
        req.headers.get("x-real-ip") ||
        "unknown"
    );
}

/**
 * Turns any thrown value into a JSON response.  HttpErrors keep their status
 * and message; anything else is logged and returned as a generic 500 so
 * database internals don't leak to the client.
 */
export function errorResponse(err: unknown, fallback = "Something went wrong"): NextResponse {
    if (err instanceof HttpError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[api]", err);
    return NextResponse.json({ error: fallback }, { status: 500 });
}

/** Logs a failed side-effect (e.g. a timeline insert) instead of ignoring it. */
export function logIfError(label: string, result: { error: any }) {
    if (result?.error) console.error(`[api] ${label} failed:`, result.error.message || result.error);
}
