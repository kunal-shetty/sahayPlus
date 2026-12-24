/**
 * @file route.ts
 * @description Where the Android app sends everything a person does, oldest
 * first, straight away or once the phone is back online.
 */

import { NextRequest, NextResponse } from "next/server";
import {
    endCheck,
    escalateCheck,
    markRead,
    raiseSos,
    recordDose,
    recordWellness,
    reportMissed,
    resolveSos,
    sendMessage,
    startCheck,
} from "@/lib/record";
import {
    type CircleContext,
    enforceRateLimit,
    errorResponse,
    getCircleAccess,
    HttpError,
    requireUser,
} from "@/lib/server-auth";

export const maxDuration = 60;
const MAX_ITEMS = 40;

const actions: Record<string, (who: CircleContext, op: any) => Promise<unknown>> = {
    dose: (who, op) => recordDose(who, op.medication_id, op.taken === true, { at: op.at, undo: op.undo === true }),
    missed: (who, op) => reportMissed(who, op.medication_id),
    wellness: recordWellness,
    message: sendMessage,
    read: markRead,
    sos: raiseSos,
    safe: resolveSos,
    check: startCheck,
    check_ok: (who, op) => endCheck(who, op.check_id),
    check_alert: (who, op) => escalateCheck(who, op.check_id),
};

/**
 * POST /api/sync — { items: [{ id, kind, circle, at, ... }] }
 * Answers { done, refused }: how many it got through, so the phone can drop
 * those and send the rest again, and which of them can never be saved.
 */
export async function POST(req: NextRequest) {
    try {
        const user = await requireUser(req);
        enforceRateLimit(`sync:${user.id}`, 120, 60_000);
        const { items } = await req.json().catch(() => ({}));
        if (!Array.isArray(items)) throw new HttpError(400, "items is required");

        let done = 0;
        const refused: { id: string; error: string }[] = [];
        const circles = new Map<string, Awaited<ReturnType<typeof getCircleAccess>>>();
        for (const op of items.slice(0, MAX_ITEMS)) {
            try {
                const act = Object.hasOwn(actions, op?.kind) ? actions[op.kind] : null;
                if (!act) throw new HttpError(400, "Unknown kind");
                const id = String(op.circle || "");
                if (!circles.has(id)) circles.set(id, await getCircleAccess(user.id, id));
                const found = circles.get(id);
                if (!found) throw new HttpError(403, "You don't have access to this person's care.");
                await act({ user, ...found }, op);
            } catch (e) {
                // A removed medicine or an old circle can never be saved, so it
                // counts as dealt with. Anything else is worth another try.
                if (!(e instanceof HttpError)) {
                    console.error("[sync]", op?.kind, e);
                    if (done === 0) throw e;
                    break;
                }
                refused.push({ id: String(op?.id || ""), error: e.message });
            }
            done++;
        }
        return NextResponse.json({ done, refused });
    } catch (error) {
        return errorResponse(error, "Could not save that yet");
    }
}
