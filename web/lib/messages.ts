/**
 * @file messages.ts
 * @description Turns the server's messages into the thread on screen.
 */

import type { CareMessage } from "./types";

/** How long a message the server doesn't list yet may still be on its way. */
const SENDING = 30_000;

/** The server's messages (newest first) as a thread, oldest first. */
export function toThread(rows: any[], me: string, receiverId?: string): CareMessage[] {
    return rows
        .map((m): CareMessage => ({
            id: String(m.id),
            // With several caregivers, another caregiver's message is still "caregiver".
            from: m.from_role === "care_receiver" || String(m.from_user_id) === receiverId ? "careReceiver" : "caregiver",
            senderName: m.from_user_id === me ? undefined : m.from_name || undefined,
            text: m.text,
            timestamp: m.created_at,
            isRead: !!m.is_read,
            isQuickMessage: false,
        }))
        .reverse();
}

/** A fresh thread that keeps what this browser knows first: messages just read, and ones still being sent. */
export function mergeThread(shown: CareMessage[], fresh: CareMessage[], now = Date.now()): CareMessage[] {
    const before = new Map(shown.map((m) => [m.id, m]));
    const ids = new Set(fresh.map((m) => m.id));
    const added = fresh.filter((m) => !before.has(m.id) && !m.senderName);
    const sending = shown.filter((m) => {
        if (ids.has(m.id) || m.senderName || now - new Date(m.timestamp).getTime() > SENDING) return false;
        const saved = added.findIndex((a) => a.text === m.text); // it's there already, under its real id
        if (saved >= 0) added.splice(saved, 1);
        return saved < 0;
    });
    return [...fresh.map((m) => (before.get(m.id)?.isRead ? { ...m, isRead: true } : m)), ...sending];
}
