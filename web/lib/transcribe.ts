/**
 * @file transcribe.ts
 * @description Speech to text with Groq Whisper.  Server-only.
 */

import { HttpError } from "./server-auth";

/** Groq's limit is 25 MB; a spoken command is far smaller. */
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

/** Turns the "file" of a form into text. */
export async function transcribe(formData: FormData): Promise<string> {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
        throw new HttpError(503, "Voice input is not configured: set GROQ_API_KEY in your environment.");
    }

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
        throw new HttpError(400, "No audio file provided");
    }
    if (file.size > MAX_AUDIO_BYTES) {
        throw new HttpError(413, "That recording is too long. Please keep it under a minute.");
    }
    if (file.type && !file.type.startsWith("audio/") && !file.type.startsWith("video/webm")) {
        throw new HttpError(400, "Please send an audio recording.");
    }

    const groqFormData = new FormData();
    groqFormData.append("file", file);
    groqFormData.append("model", "whisper-large-v3");

    const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: groqFormData,
    });
    if (!response.ok) {
        console.error("[transcribe] Groq returned", response.status, await response.text());
        throw new HttpError(502, "Couldn't transcribe that. Please try again.");
    }
    return (await response.json()).text || "";
}
