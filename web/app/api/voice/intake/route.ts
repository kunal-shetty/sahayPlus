import { NextResponse } from "next/server";
import { loadHome } from "@/lib/home";
import { enforceRateLimit, errorResponse, HttpError, requireCircle } from "@/lib/server-auth";
import { transcribe } from "@/lib/transcribe";
import type { Medication } from "@/lib/types";
import { matchMedicationFromTranscript } from "@/lib/voice-matcher";

/**
 * POST /api/voice/intake — "I took it", said to the Android app.
 * A form with `file` (the recording), `circle` and `next` (the medicine on
 * screen, which "it" means).  Only says which medicine was meant; the phone
 * records the dose itself, so it can be undone like any other.
 */
export async function POST(req: Request) {
    try {
        const form = await req.formData();
        const circleId = String(form.get("circle") || "");
        const { user } = await requireCircle(req, circleId);
        enforceRateLimit(`transcribe:${user.id}`, 30, 10 * 60_000);

        const text = await transcribe(form);
        const circle: any = (await loadHome(user.id)).circles.find((c) => c.id === circleId);
        if (!circle) throw new HttpError(403, "You don't have access to this person's care.");
        const medicines: Medication[] = circle.medicines.map((m: any) => ({
            id: m.id,
            name: m.name,
            dosage: m.dosage,
            timeOfDay: m.slot,
            time: m.time,
            taken: m.taken,
            lastUpdated: m.added,
        }));
        const next = medicines.find((m) => m.id === form.get("next")) || null;
        const match = matchMedicationFromTranscript(text, medicines, next);
        const found = match.intent === "mark_taken" ? match.matchedMed : null;
        return NextResponse.json({
            text,
            medicine: found ? { id: found.id, name: found.name, taken: found.taken } : null,
        });
    } catch (error) {
        return errorResponse(error, "Couldn't hear that. Try again.");
    }
}
