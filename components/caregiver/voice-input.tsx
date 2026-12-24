"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Mic, Square } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { cn } from "@/lib/utils";
import { matchMedicationFromTranscript } from "@/lib/voice-matcher";
import { playSuccessChime, unlockAudioContext } from "@/lib/audio-chime";
import { authFetch } from "@/lib/auth-fetch";

interface VoiceInputProps {
  className?: string;
}

/**
 * MediaRecorder container/codec preferences, in order of preference.
 * Whisper infers the audio format from the container header, so the recorded
 * blob must keep the codec the browser actually produced (webm/ogg/mp4) —
 * relabelling it as `audio/wav` makes the upload unreadable.
 */
const PREFERRED_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
];

/**
 * Picks the best supported recording codec for the current browser.
 * @returns {string | undefined} A supported MIME type, or undefined to let the browser decide.
 */
function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  if (typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  return PREFERRED_MIME_TYPES.find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
}

/**
 * Maps a recording MIME type to a file extension Whisper accepts.
 * @param {string} mimeType - The MIME type of the recorded blob.
 * @returns {string} The matching file extension (without the dot).
 */
function extensionForMimeType(mimeType: string): string {
  const mime = mimeType.toLowerCase();
  if (mime.includes("webm")) return "webm";
  if (mime.includes("ogg") || mime.includes("oga")) return "ogg";
  if (mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac"))
    return "m4a";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  if (mime.includes("wav") || mime.includes("wave")) return "wav";
  return "webm";
}

export function VoiceInput({ className }: VoiceInputProps) {
  const { user, data, markMedicationTaken } = useSahay();
  const [isRecording, setIsRecording] = useState(false);
  const [status, setStatus] = useState<
    "idle" | "recording" | "processing" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState("");
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const mediaStream = useRef<MediaStream | null>(null);
  const audioChunks = useRef<Blob[]>([]);

  /**
   * Releases the microphone. Without this the browser keeps the recording
   * indicator lit (and the mic hot) long after the user pressed stop.
   */
  const stopStream = useCallback(() => {
    mediaStream.current?.getTracks().forEach((track) => track.stop());
    mediaStream.current = null;
  }, []);

  /** Releases the microphone if the component unmounts mid-recording. */
  useEffect(() => {
    return () => {
      if (mediaRecorder.current && mediaRecorder.current.state !== "inactive") {
        mediaRecorder.current.stop();
      }
      stopStream();
    };
  }, [stopStream]);

  const startRecording = async () => {
    unlockAudioContext();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStream.current = stream;

      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );
      mediaRecorder.current = recorder;
      audioChunks.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunks.current.push(e.data);
      };

      recorder.onstop = async () => {
        stopStream();

        const type = recorder.mimeType || mimeType || "audio/webm";
        const audioBlob = new Blob(audioChunks.current, { type });
        audioChunks.current = [];
        await processVoice(audioBlob, extensionForMimeType(type));
      };

      recorder.start();
      setIsRecording(true);
      setStatus("recording");
      setMessage("Listening");
    } catch (err) {
      console.error("Error accessing microphone:", err);
      stopStream();
      setStatus("error");
      setMessage("Could not use the microphone. Check the browser permission.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorder.current && mediaRecorder.current.state !== "inactive") {
      mediaRecorder.current.stop();
    }
    stopStream();
    setIsRecording(false);
  };

  const processVoice = async (blob: Blob, extension: string) => {
    setStatus("processing");
    setMessage("Working out what you said");

    try {
      // 1. Transcribe using Groq Whisper, keeping the real container/extension.
      const formData = new FormData();
      formData.append("file", blob, `recording.${extension}`);

      const transRes = await authFetch("/api/voice/transcribe", {
        method: "POST",
        body: formData,
      });
      const transData = await transRes.json();

      if (!transRes.ok)
        throw new Error(transData.error || "Transcription failed");

      const text: string = transData.text || "";
      if (!text.trim()) {
        setStatus("error");
        setMessage("Nothing was heard. Please try again.");
        return;
      }

      setMessage(`"${text}"`);

      // 2. Fast Path: Local intelligent matching
      const localMatch = matchMedicationFromTranscript(text, data.medications);
      if (localMatch.matchedMed && localMatch.confidence === "high") {
        playSuccessChime();
        markMedicationTaken(localMatch.matchedMed.id, true);
        setStatus("success");
        setMessage(localMatch.feedbackMessage);
        return;
      }

      // 3. Fallback: LLM processing via /api/voice/process
      setStatus("processing");
      setMessage("Updating the record");
      const procRes = await authFetch("/api/voice/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          careRelationshipId: user?.care_relationship_id,
        }),
      });
      const procData = await procRes.json();

      if (procRes.ok && procData.success) {
        if (procData.medicationId) {
          playSuccessChime();
          markMedicationTaken(String(procData.medicationId), true);
        }
        setStatus("success");
        setMessage(procData.message);
      } else {
        setStatus("error");
        setMessage(
          procData.error || procData.message || "Something went wrong",
        );
      }
    } catch (err: any) {
      setStatus("error");
      setMessage(err.message || "Voice processing failed");
    } finally {
      // Reset to idle after a few seconds
      setTimeout(() => {
        setStatus("idle");
        setMessage("");
      }, 5000);
    }
  };

  return (
    <div className={cn("flex flex-col items-end gap-2", className)}>
      <button
        onClick={isRecording ? stopRecording : startRecording}
        disabled={status === "processing"}
        aria-label={isRecording ? "Stop recording" : "Record a voice command"}
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors",
          isRecording
            ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
            : "border border-border bg-card hover:bg-secondary disabled:text-muted-foreground",
        )}
      >
        {isRecording ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
      </button>
      <p
        role="status"
        className={cn(
          "max-w-44 text-right text-sm font-medium empty:hidden",
          status === "success"
            ? "text-success"
            : status === "error"
              ? "text-destructive"
              : "text-muted-foreground",
        )}
      >
        {message}
      </p>
    </div>
  );
}
