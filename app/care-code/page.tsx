"use client";

/**
 * @file page.tsx
 * @description Linking with a care code.
 * - Caregivers enter a care receiver's code.  The first caregiver becomes
 *   primary straight away; later caregivers wait for the primary to approve.
 *   Caregivers who already look after someone come here to add another person.
 * - Care receivers see (and can replace) their own code.
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
    Link2,
    ArrowRight,
    ArrowLeft,
    Loader2,
    Copy,
    Check,
    Clock,
    RefreshCw,
} from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { api } from "@/lib/api";
import { useRouter } from "next/navigation";

export default function CareCodePage() {
    const { user, linkCareCode, logout, circles, pendingCircles, refreshProfile } = useSahay();
    const router = useRouter();
    const [code, setCode] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [copied, setCopied] = useState(false);
    const [regenerating, setRegenerating] = useState(false);

    const isCaregiver = user?.role === "caregiver";
    const careCode = user?.care_code;
    const hasCircles = circles.length > 0;

    // Whether you were already linked when the page opened.  Then you came on
    // purpose (a caregiver adding another person, or a receiver sharing their
    // code with another caregiver) and shouldn't be sent away.
    const linkedOnOpen = useRef<boolean | null>(null);
    if (linkedOnOpen.current === null && user) linkedOnOpen.current = !!user.care_relationship_id;

    // Move on once linked: a caregiver links to this receiver, or a pending
    // request gets approved (the context polls while unlinked).
    useEffect(() => {
        if (!user?.care_relationship_id || linkedOnOpen.current !== false) return;
        router.replace(isCaregiver ? "/dashboard" : "/care-receiver");
    }, [user?.care_relationship_id, isCaregiver, router]);

    const linkedReceiver = !isCaregiver && !!user?.care_relationship_id;

    const handleLink = async () => {
        if (code.length !== 6 || isLoading) return;
        setIsLoading(true);
        setError("");
        setNotice("");

        try {
            const result = await linkCareCode(code);
            setCode("");
            if (result.status === "active") {
                router.push("/dashboard");
            } else {
                setNotice(
                    `Request sent. ${result.receiverName}'s primary caregiver needs to approve you before you can see their care.`,
                );
            }
        } catch (err: any) {
            setError(err.message || "Invalid code. Please try again.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleCopy = async () => {
        if (careCode) {
            await navigator.clipboard.writeText(careCode);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    const handleRegenerate = async () => {
        setRegenerating(true);
        setError("");
        try {
            await api.careCode.regenerate();
            await refreshProfile();
            setNotice("You have a new code. The old one no longer works.");
        } catch (err: any) {
            setError(err.message || "Could not create a new code.");
        } finally {
            setRegenerating(false);
        }
    };

    return (
        <main className="min-h-screen flex flex-col items-center justify-center p-6 bg-background safe-top safe-bottom">
            {((isCaregiver && hasCircles) || linkedReceiver) && (
                <button
                    onClick={() => router.push(isCaregiver ? "/dashboard" : "/care-receiver")}
                    className="absolute top-6 left-6 flex items-center gap-2 text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="w-5 h-5" /> Back
                </button>
            )}

            <motion.div
                className="text-center mb-10"
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
            >
                <motion.div
                    className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-sahay-blue/10 mb-6"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", delay: 0.2 }}
                >
                    <Link2 className="w-10 h-10 text-sahay-blue" strokeWidth={1.5} />
                </motion.div>

                <h1 className="text-3xl font-semibold text-foreground mb-2">
                    {isCaregiver
                        ? hasCircles
                            ? "Care for someone else"
                            : "Link to Care Receiver"
                        : "Your Care Code"}
                </h1>
                <p className="text-lg text-muted-foreground max-w-sm">
                    {isCaregiver
                        ? "Enter the 6-character code shared by the person you care for."
                        : "Share this code with your caregivers so they can connect with you."}
                </p>
            </motion.div>

            <div className="w-full max-w-md">
                {isCaregiver ? (
                    <motion.div
                        className="space-y-4"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                    >
                        <input
                            type="text"
                            value={code}
                            onChange={(e) =>
                                setCode(
                                    e.target.value
                                        .toUpperCase()
                                        .replace(/[^A-Z0-9]/g, "")
                                        .slice(0, 6),
                                )
                            }
                            onKeyDown={(e) => e.key === "Enter" && handleLink()}
                            placeholder="Enter 6-char code"
                            maxLength={6}
                            aria-label="Care code"
                            className="w-full py-5 px-6 text-center text-3xl font-mono font-bold tracking-[0.5em]
                       bg-card border-2 border-border rounded-2xl
                       focus:outline-none focus:border-sahay-blue focus:ring-2 focus:ring-sahay-blue/20
                       transition-all placeholder:text-muted-foreground/40 placeholder:tracking-normal placeholder:text-lg placeholder:font-sans"
                            autoFocus
                        />

                        <motion.button
                            onClick={handleLink}
                            disabled={code.length !== 6 || isLoading}
                            className="w-full py-4 px-6 bg-sahay-blue text-white text-lg font-semibold
                       rounded-2xl flex items-center justify-center gap-2 shadow-lg
                       disabled:opacity-50 disabled:cursor-not-allowed
                       transition-all touch-manipulation"
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                        >
                            {isLoading ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                                <>
                                    Link
                                    <ArrowRight className="w-5 h-5" />
                                </>
                            )}
                        </motion.button>

                        {pendingCircles.length > 0 && (
                            <div className="mt-6 space-y-2">
                                <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                                    Waiting for approval
                                </p>
                                {pendingCircles.map((c) => (
                                    <div
                                        key={c.id}
                                        className="flex items-center gap-3 p-4 rounded-2xl border-2 border-sahay-pending/40 bg-sahay-pending/10"
                                    >
                                        <Clock className="w-5 h-5 text-sahay-pending shrink-0" />
                                        <p className="text-foreground">
                                            <span className="font-semibold">{c.care_receiver.name}</span>
                                            <span className="text-muted-foreground">
                                                {" "}
                                                — the primary caregiver hasn&apos;t approved you yet.
                                            </span>
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </motion.div>
                ) : (
                    <motion.div
                        className="space-y-6"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                    >
                        <div className="bg-card border-2 border-sahay-blue/30 rounded-2xl p-8 text-center">
                            <p className="text-sm text-muted-foreground mb-3 uppercase tracking-widest font-medium">
                                Your Code
                            </p>
                            <p className="text-4xl font-mono font-bold tracking-[0.5em] text-foreground">
                                {careCode || "------"}
                            </p>
                        </div>

                        <motion.button
                            onClick={handleCopy}
                            className="w-full py-4 px-6 bg-card border-2 border-border text-foreground text-lg font-semibold
                       rounded-2xl flex items-center justify-center gap-2
                       hover:border-sahay-blue/50 transition-all touch-manipulation"
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                        >
                            {copied ? (
                                <>
                                    <Check className="w-5 h-5 text-sahay-success" />
                                    Copied!
                                </>
                            ) : (
                                <>
                                    <Copy className="w-5 h-5" />
                                    Copy Code
                                </>
                            )}
                        </motion.button>

                        <button
                            onClick={handleRegenerate}
                            disabled={regenerating}
                            className="w-full flex items-center justify-center gap-2 text-muted-foreground text-base py-2 hover:text-foreground transition-colors disabled:opacity-50"
                        >
                            <RefreshCw className={`w-4 h-4 ${regenerating ? "animate-spin" : ""}`} />
                            Shared it with the wrong person? Get a new code
                        </button>

                        <p className="text-center text-muted-foreground text-base">
                            {linkedReceiver
                                ? "Another family member can enter this code to join your care team. Your main caregiver will approve them."
                                : "Waiting for your caregiver to enter this code..."}
                        </p>
                    </motion.div>
                )}

                {notice && (
                    <motion.p
                        role="status"
                        className="mt-4 text-center text-foreground text-base font-medium"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                    >
                        {notice}
                    </motion.p>
                )}

                {error && (
                    <motion.p
                        role="alert"
                        className="mt-4 text-center text-destructive text-base font-medium"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                    >
                        {error}
                    </motion.p>
                )}

                <button
                    onClick={() => {
                        logout();
                        router.push("/login");
                    }}
                    className="w-full mt-6 text-center text-muted-foreground text-base py-2 hover:text-foreground transition-colors"
                >
                    Sign out
                </button>
            </div>
        </main>
    );
}
