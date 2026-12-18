/**
 * @file circles.ts
 * @description Server-side helpers for care circles (care_relationships plus
 * their care_members).  Server-only.
 */

import { randomInt } from "crypto";
import { supabase } from "./supabase";
import type { CircleAccess } from "./server-auth";

/** No 0/O/1/I so codes are easy to read aloud. */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A 6-character care code from a cryptographically secure source. */
export function generateCareCode(): string {
    let code = "";
    for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    }
    return code;
}

/** A care code that no other user has yet. */
export async function generateUniqueCareCode(): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt++) {
        const code = generateCareCode();
        const { data } = await supabase
            .from("users")
            .select("id")
            .eq("care_code", code)
            .maybeSingle();
        if (!data) return code;
    }
    throw new Error("Could not generate a unique care code");
}

/** One care circle as seen by the current user. */
export interface CircleSummary {
    id: string;
    access: CircleAccess;
    status: "active" | "pending";
    care_receiver: { id: string; name: string; nickname: string | null };
    primary_caregiver_id: string;
}

/**
 * Every circle the user belongs to: their own circle if they are a care
 * receiver, and every circle they are a caregiver in (including pending
 * requests), oldest first.
 */
export async function listCircles(userId: string): Promise<CircleSummary[]> {
    const [asReceiver, asCaregiver] = await Promise.all([
        supabase
            .from("care_relationships")
            .select("id, caregiver_id, care_receiver_id, created_at")
            .eq("care_receiver_id", userId),
        supabase
            .from("care_members")
            .select(
                "member_role, status, created_at, care_relationships(id, caregiver_id, care_receiver_id)",
            )
            .eq("user_id", userId)
            .order("created_at", { ascending: true }),
    ]);

    const rows: Array<Omit<CircleSummary, "care_receiver"> & { receiverId: string }> = [];

    for (const r of asReceiver.data || []) {
        rows.push({
            id: String(r.id),
            access: "receiver",
            status: "active",
            primary_caregiver_id: String(r.caregiver_id),
            receiverId: String(r.care_receiver_id),
        });
    }
    for (const m of (asCaregiver.data || []) as any[]) {
        const rel = Array.isArray(m.care_relationships)
            ? m.care_relationships[0]
            : m.care_relationships;
        if (!rel) continue;
        rows.push({
            id: String(rel.id),
            access: m.member_role === "primary" ? "primary" : "member",
            status: m.status === "active" ? "active" : "pending",
            primary_caregiver_id: String(rel.caregiver_id),
            receiverId: String(rel.care_receiver_id),
        });
    }

    const receiverIds = [...new Set(rows.map((r) => r.receiverId))];
    const { data: receivers } = receiverIds.length
        ? await supabase
              .from("users")
              .select("id, name, nickname")
              .in("id", receiverIds)
        : { data: [] as any[] };
    const byId = new Map((receivers || []).map((u: any) => [String(u.id), u]));

    return rows.map(({ receiverId, ...rest }) => {
        const u = byId.get(receiverId);
        return {
            ...rest,
            care_receiver: {
                id: receiverId,
                name: u?.name || "Care receiver",
                nickname: u?.nickname ?? null,
            },
        };
    });
}
