/**
 * @file record.ts
 * @description Everything that happens during a day of care: doses, check-ins,
 * messages, SOS and safety checks.  Each function saves the change, writes the
 * timeline and tells the right people.  Server-only.
 *
 * The web app's routes and the Android app's /api/sync both end up here, so the
 * two always behave the same.  Phones send things again when they don't hear
 * back, so every function is safe to repeat: rows use the id the phone made up,
 * and a dose that is already in the asked-for state changes nothing.
 */

import { randomUUID } from "crypto";
import { supabase } from "./supabase";
import { APP_TIME_ZONE, toLocalDateString } from "./utils";
import { notify, others, refreshPhones } from "./push";
import {
    actorTypeOf,
    circleCaregiverIds,
    type CircleContext,
    HttpError,
    isUuid,
    logIfError,
} from "./server-auth";

const DAY_MS = 86_400_000;
const ALREADY_SAVED = "23505";
/** How late a dose is before the family is told. */
export const MISSED_AFTER_MIN = 15;

// ---- Small helpers ----

/** When it happened on the phone; now if missing, in the future or too old. */
export function happenedAt(at: unknown, now = Date.now()): Date {
    const t = typeof at === "string" ? Date.parse(at) : NaN;
    return Number.isFinite(t) && t <= now && t > now - 7 * DAY_MS ? new Date(t) : new Date(now);
}

function rowId(id: unknown): string {
    if (id === undefined || id === null) return randomUUID();
    if (!isUuid(id)) throw new HttpError(400, "Invalid id");
    return id;
}

const SLOT_TIME: Record<string, string> = { morning: "08:00", afternoon: "13:00", evening: "19:00" };

/** "HH:MM" a medicine is due, from its time or else its part of the day. */
export function dueTime(med: { time?: string | null; time_of_day: string }): string {
    return /^\d{2}:\d{2}/.test(med.time || "") ? med.time!.slice(0, 5) : SLOT_TIME[med.time_of_day] || "08:00";
}

/** The clock time in the app's time zone, as minutes after midnight. */
export function minutesOf(moment: Date): number {
    const [h, m] = new Intl.DateTimeFormat("en-GB", {
        timeZone: APP_TIME_ZONE,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    })
        .format(moment)
        .split(":")
        .map(Number);
    return h * 60 + m;
}

const clock = (moment: Date) =>
    new Intl.DateTimeFormat("en-IN", { timeZone: APP_TIME_ZONE, hour: "numeric", minute: "2-digit" }).format(moment);

async function addEvent(
    who: CircleContext,
    type: string,
    note: string | null,
    at: Date,
    more: Record<string, unknown> = {},
) {
    return supabase.from("timeline_events").insert({
        care_relationship_id: who.relationship.id,
        type,
        note,
        actor_id: who.user.id,
        actor_type: actorTypeOf(who.user),
        created_at: at.toISOString(),
        ...more,
    });
}

async function medicineIn(who: CircleContext, medicationId: unknown): Promise<any> {
    if (!isUuid(medicationId)) throw new HttpError(404, "Not found");
    const { data, error } = await supabase
        .from("medications")
        .select("*")
        .eq("id", medicationId)
        .maybeSingle();
    if (error) throw error;
    if (!data || data.care_relationship_id !== who.relationship.id) throw new HttpError(404, "Not found");
    return data;
}

async function receiverName(who: CircleContext): Promise<string> {
    if (who.access === "receiver") return who.user.name;
    const { data } = await supabase
        .from("users")
        .select("name")
        .eq("id", who.relationship.care_receiver_id)
        .maybeSingle();
    return data?.name || "Your care receiver";
}

// ---- Doses ----

/**
 * Marks a dose taken, or not taken.  Not taken means one of two things: taking
 * back "taken" clears the day's record, so the dose counts as due again;
 * otherwise it is a skip on purpose, and nobody is told it was missed.
 */
export async function recordDose(
    who: CircleContext,
    medicationId: unknown,
    taken: boolean,
    opts: { at?: unknown; note?: string | null; undo?: boolean } = {},
) {
    const med = await medicineIn(who, medicationId);
    const at = happenedAt(opts.at);
    const date = toLocalDateString(at);

    const { data: before, error: readError } = await supabase
        .from("medication_logs")
        .select("*")
        .eq("medication_id", med.id)
        .eq("date", date)
        .maybeSingle();
    if (readError) throw readError;
    if (before && before.taken === taken) return before;
    // Taking back a dose that isn't marked: this was already done.
    if (opts.undo && !before?.taken) return before;
    // Sent late from a phone that was offline: someone confirmed the dose after this.
    if (before?.taken && !taken && Date.parse(before.taken_at) > at.getTime()) return before;

    let log: any = null;
    if (before?.taken) {
        const { error } = await supabase.from("medication_logs").delete().eq("id", before.id);
        if (error) throw error;
    } else {
        const { data, error } = await supabase
            .from("medication_logs")
            .upsert(
                {
                    medication_id: med.id,
                    date,
                    taken,
                    taken_at: taken ? at.toISOString() : null,
                    marked_by: who.user.id,
                },
                { onConflict: "medication_id,date" },
            )
            .select()
            .single();
        if (error) throw error;
        log = data;
    }

    logIfError(
        "dose timeline event",
        await addEvent(who, taken ? "medication_taken" : "medication_skipped", taken ? null : opts.note || null, at, {
            medication_id: med.id,
        }),
    );

    if (date === toLocalDateString()) {
        const name = await receiverName(who);
        const self = who.access === "receiver";
        const caregivers = await circleCaregiverIds(who.relationship.id, who.user.id);
        if (taken) {
            await notify(caregivers, {
                type: "medication_taken",
                title: `${med.name} taken`,
                body: self
                    ? `${name} took ${med.name} at ${clock(at)}.`
                    : `${who.user.name} marked ${name}'s ${med.name} as taken.`,
            });
            if (typeof med.refill_days_left === "number" && med.refill_days_left <= 3) {
                await notify(await circleCaregiverIds(who.relationship.id), {
                    type: "refill_warning",
                    title: "Refill needed soon",
                    body: `${med.name} has ${med.refill_days_left} ${med.refill_days_left === 1 ? "day" : "days"} of supply left for ${name}.`,
                    once: `refill:${med.id}:${date}`,
                });
            }
        } else if (before?.taken) {
            // They were told it was taken, so they have to hear that it wasn't.
            await notify(caregivers, {
                type: "medication_taken",
                title: `${med.name} not taken`,
                body: `${who.user.name} corrected this: ${name} has not taken ${med.name} yet.`,
            });
        }
        await refreshPhones(who.relationship, who.user.id);
    }
    return log;
}

/**
 * A phone noticed a dose that is late.  The server checks that it really is,
 * and tells every caregiver once however many phones report it.
 */
export async function reportMissed(who: CircleContext, medicationId: unknown, now = new Date()) {
    const med = await medicineIn(who, medicationId);
    const date = toLocalDateString(now);
    const [h, m] = dueTime(med).split(":").map(Number);
    const late = minutesOf(now) - (h * 60 + m);
    if (med.is_active === false || late < MISSED_AFTER_MIN) return;
    // Added today after its time: the first dose is tomorrow.
    const added = new Date(med.created_at);
    if (toLocalDateString(added) === date && minutesOf(added) > h * 60 + m) return;

    const { data: log, error } = await supabase
        .from("medication_logs")
        .select("*")
        .eq("medication_id", med.id)
        .eq("date", date)
        .maybeSingle();
    if (error) throw error;
    if (log) return; // taken, or skipped on purpose

    await notify(await circleCaregiverIds(who.relationship.id), {
        type: "medication_reminder",
        title: `${med.name} not taken yet`,
        body: `${await receiverName(who)} has not confirmed ${med.name}${med.dosage ? ` (${med.dosage})` : ""}, due ${clock(new Date(now.getTime() - late * 60_000))}.`,
        once: `missed:${med.id}:${date}`,
    });
}

// ---- Check-ins and messages ----

const LEVELS: Record<string, string> = { great: "great", okay: "okay", not_great: "not so good" };

export async function recordWellness(
    who: CircleContext,
    body: { id?: unknown; level?: unknown; note?: unknown; at?: unknown },
) {
    const level = body.level === "notGreat" ? "not_great" : String(body.level || "");
    if (!(level in LEVELS)) {
        throw new HttpError(400, `Invalid level. Must be one of: ${Object.keys(LEVELS).join(", ")}`);
    }
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
    const at = happenedAt(body.at);
    const { data, error } = await supabase
        .from("wellness_entries")
        .insert({
            id: rowId(body.id),
            care_relationship_id: who.relationship.id,
            user_id: who.user.id,
            date: toLocalDateString(at),
            level,
            note: note || null,
            created_at: at.toISOString(),
        })
        .select()
        .single();
    if (error?.code === ALREADY_SAVED) return null;
    if (error) throw error;

    logIfError(
        "wellness timeline event",
        await addEvent(who, "wellness_logged", `Feeling ${LEVELS[level]}${note ? `: ${note}` : ""}`, at),
    );
    if (who.access === "receiver") {
        await notify(await circleCaregiverIds(who.relationship.id), {
            type: "wellness_reminder",
            title: level === "not_great" ? `${who.user.name} is not feeling good` : `${who.user.name} checked in`,
            body: `Feeling ${LEVELS[level]} today.${note ? ` "${note}"` : ""}`,
        });
    }
    return data;
}

export async function sendMessage(
    who: CircleContext,
    body: { id?: unknown; text?: unknown; at?: unknown },
) {
    if (typeof body.text !== "string" || !body.text.trim()) {
        throw new HttpError(400, "Message text is required");
    }
    const text = body.text.trim().slice(0, 2000);
    const { data, error } = await supabase
        .from("messages")
        .insert({
            id: rowId(body.id),
            care_relationship_id: who.relationship.id,
            from_user_id: who.user.id,
            text,
            created_at: happenedAt(body.at).toISOString(),
        })
        .select()
        .single();
    if (error?.code === ALREADY_SAVED) return null;
    if (error) throw error;

    await notify(await others(who.relationship, who.user.id), {
        type: "message",
        title: who.user.name,
        body: text.length > 200 ? `${text.slice(0, 199)}…` : text,
    });
    return data;
}

/** Marks every message this person received in the circle as read. */
export async function markRead(who: CircleContext) {
    const { error } = await supabase
        .from("messages")
        .update({ is_read: true })
        .eq("care_relationship_id", who.relationship.id)
        .eq("is_read", false)
        .neq("from_user_id", who.user.id);
    if (error) throw error;
}

// ---- SOS ----

export async function raiseSos(who: CircleContext, body: { id?: unknown; at?: unknown }) {
    const at = happenedAt(body.at);
    const name = await receiverName(who);
    const { error } = await addEvent(who, "help_requested", `${name} requested help`, at, {
        id: rowId(body.id),
    });
    // A repeat may mean the first try saved the event and died before telling
    // anyone, so an SOS is announced again rather than possibly never.
    if (error && error.code !== ALREADY_SAVED) throw error;
    const late = Date.now() - at.getTime() > 2 * 60_000;
    const told = await notify(await circleCaregiverIds(who.relationship.id, who.user.id), {
        type: "safety_alert",
        title: "Help requested",
        body: `${name} pressed SOS${late ? ` at ${clock(at)}` : ""}. Call them now.`,
    });
    if (told === 0 && who.access === "receiver") throw new Error("SOS reached nobody");
}

/** Ends every open SOS in the circle and tells the others. */
export async function resolveSos(who: CircleContext) {
    const { data: open, error } = await supabase
        .from("timeline_events")
        .select("id, note")
        .eq("care_relationship_id", who.relationship.id)
        .eq("type", "help_requested")
        .not("note", "ilike", "%resolved%");
    if (error) throw error;
    if (!open?.length) return;
    for (const e of open) {
        const { error: failed } = await supabase
            .from("timeline_events")
            .update({ note: `${e.note} (resolved)` })
            .eq("id", e.id);
        if (failed) throw failed;
    }
    const self = who.access === "receiver";
    await notify(await others(who.relationship, who.user.id), {
        type: "message",
        title: self ? `${who.user.name} is safe` : "Your alert was answered",
        body: self ? "They ended the SOS on their phone." : `${who.user.name} has seen your SOS.`,
    });
}

// ---- "Are you okay?" ----

/** The phone felt a hard jolt and is asking its owner. */
export async function startCheck(who: CircleContext, body: { id?: unknown; at?: unknown }) {
    const at = happenedAt(body.at);
    const { error } = await supabase.from("safety_checks").insert({
        id: rowId(body.id),
        care_relationship_id: who.relationship.id,
        status: "pending_check",
        triggered_at: at.toISOString(),
    });
    if (error?.code === ALREADY_SAVED) return;
    if (error) throw error;
    logIfError(
        "safety check timeline event",
        await addEvent(who, "safety_check_triggered", "The phone felt a hard jolt", at),
    );
}

async function checkIn(who: CircleContext, checkId: unknown) {
    if (!isUuid(checkId)) throw new HttpError(404, "Not found");
    const { data, error } = await supabase.from("safety_checks").select("*").eq("id", checkId).maybeSingle();
    if (error) throw error;
    if (!data || data.care_relationship_id !== who.relationship.id) throw new HttpError(404, "Not found");
    return data;
}

export async function endCheck(who: CircleContext, checkId: unknown) {
    const check = await checkIn(who, checkId);
    if (check.status === "idle") return;
    const { error } = await supabase
        .from("safety_checks")
        .update({ status: "idle", resolved_at: new Date().toISOString() })
        .eq("id", check.id);
    if (error) throw error;
    logIfError(
        "safety dismiss timeline event",
        await addEvent(who, "safety_check_dismissed", `${who.user.name} confirmed all is well`, new Date()),
    );
    if (check.status === "escalating") {
        await notify(await others(who.relationship, who.user.id), {
            type: "message",
            title: "All is well",
            body: `${who.user.name} answered the safety check.`,
        });
    }
}

/** Nobody answered the check in time. */
export async function escalateCheck(who: CircleContext, checkId: unknown) {
    const check = await checkIn(who, checkId);
    if (check.status === "idle") return;
    const name = await receiverName(who);
    const told = await notify(await circleCaregiverIds(who.relationship.id, who.user.id), {
        type: "safety_alert",
        title: `${name} is not answering`,
        body: `Their phone felt a hard jolt and they did not answer "Are you okay?". Call them now.`,
    });
    if (told === 0) throw new Error("Safety alert reached nobody");
    if (check.status === "escalating") return;
    const { error } = await supabase.from("safety_checks").update({ status: "escalating" }).eq("id", check.id);
    if (error) throw error;
    logIfError(
        "safety escalation timeline event",
        await addEvent(who, "safety_check_escalated", "No answer to the safety check", new Date()),
    );
}
