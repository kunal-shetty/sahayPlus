/**
 * @file push.ts
 * @description Notifications: saves each one, then sends it to the person's
 * phones (Firebase) and browsers (Web Push).  Server-only.
 *
 * The saved row is the source of truth.  Push only makes it arrive sooner: the
 * Android app also asks for new rows by itself, and uses the row id to never
 * show one twice.  So a push that fails is logged and nothing else.
 */

import { createSign } from "crypto";
import { sendNotification } from "web-push";
import { supabase } from "./supabase";
import { circleCaregiverIds } from "./server-auth";

export type NoteType =
    | "medication_reminder"
    | "refill_warning"
    | "safety_alert"
    | "wellness_reminder"
    | "message"
    | "check_in_suggestion"
    | "medication_taken";

export interface Note {
    type: NoteType;
    title: string;
    body: string;
    /** Same key, same person: only the first one is saved and sent. */
    once?: string;
}

interface Device {
    user_id: string;
    kind: "android" | "web";
    address: string;
    keys: { p256dh: string; auth: string } | null;
}

const TIMEOUT_MS = 6_000;

// ---- What to send ----

/**
 * Saves a notification for each person and pushes it to their devices.
 * @returns how many people got it (0 when `once` had already gone out).
 */
export async function notify(userIds: string[], note: Note): Promise<number> {
    const people = [...new Set(userIds)];
    if (people.length === 0) return 0;

    const rows = people.map((user_id) => ({
        user_id,
        type: note.type,
        title: note.title.slice(0, 200),
        body: note.body.slice(0, 1000),
        sent_at: new Date().toISOString(),
        ...(note.once ? { dedupe_key: note.once } : {}),
    }));
    const table = supabase.from("notifications");
    const { data, error } = note.once
        ? await table
              .upsert(rows, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true })
              .select("id, user_id")
        : await table.insert(rows).select("id, user_id");
    if (error) {
        console.error("[push] notification not saved:", error.message);
        return 0;
    }

    const saved = new Map((data || []).map((r: any) => [String(r.user_id), String(r.id)]));
    if (saved.size === 0) return 0;
    await deliver([...saved.keys()], (userId) => ({
        id: saved.get(userId)!,
        type: note.type,
        title: note.title.slice(0, 200),
        body: note.body.slice(0, 1000),
    }));
    return saved.size;
}

/** Everyone in a circle except one person: the receiver and active caregivers. */
export async function others(
    relationship: { id: string; care_receiver_id: string },
    exceptUserId: string,
): Promise<string[]> {
    const caregivers = await circleCaregiverIds(relationship.id);
    return [relationship.care_receiver_id, ...caregivers].filter((id) => id !== exceptUserId);
}

/**
 * Tells phones to load the day again without showing anything, e.g. so the
 * receiver's alarms follow a changed medicine time.
 */
export async function refreshPhones(
    relationship: { id: string; care_receiver_id: string },
    exceptUserId: string,
): Promise<void> {
    await deliver(await others(relationship, exceptUserId), () => ({ type: "refresh" }), "android");
}

// ---- Delivery ----

export const firebaseReady = () => !!serviceAccount();
export const vapidPublicKey = () =>
    process.env.VAPID_PRIVATE_KEY ? process.env.VAPID_PUBLIC_KEY || null : null;

async function deliver(
    userIds: string[],
    payloadFor: (userId: string) => Record<string, string>,
    only?: Device["kind"],
): Promise<void> {
    try {
        if (!firebaseReady() && !vapidPublicKey()) return;
        const { data, error } = await supabase
            .from("push_devices")
            .select("user_id, kind, address, keys")
            .in("user_id", userIds);
        if (error) throw error;

        const devices = ((data || []) as Device[]).filter((d) => !only || d.kind === only);
        const gone = await Promise.all(
            devices.map(async (d) => {
                try {
                    const payload = payloadFor(d.user_id);
                    const ok =
                        d.kind === "android" ? await sendAndroid(d, payload) : await sendWeb(d, payload);
                    return ok ? null : d.address;
                } catch (e) {
                    console.error(`[push] ${d.kind} failed:`, e instanceof Error ? e.message : e);
                    return null;
                }
            }),
        );
        const dead = gone.filter((a): a is string => a !== null);
        if (dead.length) await supabase.from("push_devices").delete().in("address", dead);
    } catch (e: any) {
        console.error("[push] not delivered:", e?.message || e);
    }
}

/** @returns false when the browser has unsubscribed, so the row can go. */
async function sendWeb(d: Device, payload: Record<string, string>): Promise<boolean> {
    const key = vapidPublicKey();
    if (!key || !d.keys) return true;
    try {
        await sendNotification(
            { endpoint: d.address, keys: d.keys },
            JSON.stringify(payload),
            {
                vapidDetails: {
                    subject: process.env.VAPID_SUBJECT || "https://sahay-plus.vercel.app",
                    publicKey: key,
                    privateKey: process.env.VAPID_PRIVATE_KEY!,
                },
                TTL: 24 * 60 * 60,
                urgency: "high",
                timeout: TIMEOUT_MS,
            },
        );
        return true;
    } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) return false;
        throw e;
    }
}

interface ServiceAccount {
    project_id: string;
    client_email: string;
    private_key: string;
}

/** The Firebase service account key file, as JSON in one variable. */
function serviceAccount(): ServiceAccount | null {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) return null;
    try {
        const a = JSON.parse(raw);
        return a.project_id && a.client_email && a.private_key ? a : null;
    } catch {
        console.error("[push] FIREBASE_SERVICE_ACCOUNT is not valid JSON");
        return null;
    }
}

let googleToken: { value: string; until: number } | null = null;

async function firebaseToken(account: ServiceAccount): Promise<string> {
    if (googleToken && googleToken.until > Date.now()) return googleToken.value;
    const now = Math.floor(Date.now() / 1000);
    const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const unsigned = `${part({ alg: "RS256", typ: "JWT" })}.${part({
        iss: account.client_email,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
    })}`;
    const signature = createSign("RSA-SHA256")
        .update(unsigned)
        .sign(account.private_key)
        .toString("base64url");

    const res = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        body: new URLSearchParams({
            grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
            assertion: `${unsigned}.${signature}`,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Google sign-in answered ${res.status}`);
    const body = await res.json();
    googleToken = { value: body.access_token, until: Date.now() + (body.expires_in - 300) * 1000 };
    return googleToken.value;
}

/**
 * Data only, so the app builds the notification itself (and can wake the
 * screen for an SOS) even when it is closed.
 * @returns false when the app was uninstalled, so the row can go.
 */
async function sendAndroid(d: Device, payload: Record<string, string>): Promise<boolean> {
    const account = serviceAccount();
    if (!account) return true;
    const res = await fetch(
        `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${await firebaseToken(account)}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                message: {
                    token: d.address,
                    data: payload,
                    android: { priority: "HIGH", ttl: "86400s" },
                },
            }),
            signal: AbortSignal.timeout(TIMEOUT_MS),
        },
    );
    if (res.ok) return true;
    if (res.status === 404) return false;
    throw new Error(`Firebase answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
