"use client";

/**
 * @file page.tsx
 * @description Linking with a care code.
 * Caregivers enter a care receiver's code.  The first caregiver becomes
 * primary straight away; later caregivers wait for the primary to approve.
 * Caregivers who already look after someone come here to add another person.
 * Care receivers see their code in the Android app.
 */

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Loader2,
  Clock,
} from "lucide-react";
import { AuthShell } from "@/components/auth-shell";
import { useSahay } from "@/lib/sahay-context";
import { useRouter } from "next/navigation";

export default function CareCodePage() {
    const { user, linkCareCode, logout, circles, pendingCircles } = useSahay();
    const router = useRouter();
    const [code, setCode] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const isCaregiver = user?.role === "caregiver";
    const hasCircles = circles.length > 0;

    // Whether you were already linked when the page opened.  Then you came on
    // purpose, to add another person, and shouldn't be sent away.
    const linkedOnOpen = useRef<boolean | null>(null);
    if (linkedOnOpen.current === null && user) linkedOnOpen.current = !!user.care_relationship_id;

    // Move on once a pending request is approved (the context polls while unlinked).
    useEffect(() => {
        if (user && !isCaregiver) router.replace("/get-app");
        else if (user?.care_relationship_id && linkedOnOpen.current === false) router.replace("/dashboard");
    }, [user, isCaregiver, router]);

    const handleLink = async () => {
        if (code.length !== 6 || isLoading) return;
        setIsLoading(true);
        setError("");
        setNotice("");

        try {
            const result = await linkCareCode(code);
            setCode("");
            if (result.status === "active") {
                // A first link is followed by the effect above. Going there twice can cancel both.
                if (linkedOnOpen.current) router.push("/dashboard");
            } else {
                setNotice(
                    `Request sent. ${result.receiverName}'s primary caregiver needs to approve you before you can see their care.`,
                );
            }
        } catch (err: any) {
            setError(err.message || "That code did not work. Check it and try again.");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthShell
            art="/art/medicine.svg"
            title="The code is on their phone"
            text="It has 6 characters and shows in the Sahay+ app after they sign in."
        >
                {hasCircles && (
                    <button
                        type="button"
                        onClick={() => router.push("/dashboard")}
                        className="-ml-3 flex h-12 items-center gap-2 self-start rounded-lg px-3 text-lg text-muted-foreground transition-colors hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <ArrowLeft className="w-5 h-5" /> Back
                    </button>
                )}

                <div className="flex flex-1 flex-col justify-center py-6">
                    <h1 className="text-3xl font-extrabold">
                        {hasCircles ? "Care for someone else" : "Link to care receiver"}
                    </h1>
                    <p className="mb-8 mt-1 text-lg text-muted-foreground">
                        Ask the person you care for to read out the code in their Sahay+ app.
                    </p>

                        <div className="space-y-4">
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
                                placeholder="6-character code"
                                maxLength={6}
                                aria-label="Care code"
                                autoComplete="off"
                                autoCapitalize="characters"
                                className="h-18 w-full rounded-xl border border-border bg-card px-4 text-center font-mono text-3xl font-semibold tracking-[0.3em]
                                    placeholder:font-sans placeholder:text-lg placeholder:font-normal placeholder:tracking-normal placeholder:text-muted-foreground
                                    focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                autoFocus
                            />

                            <button
                                type="button"
                                onClick={handleLink}
                                disabled={code.length !== 6 || isLoading}
                                className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-lg font-semibold text-primary-foreground transition-colors touch-manipulation hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-accent disabled:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                            >
                                {isLoading && <Loader2 className="w-5 h-5 animate-spin" />}
                                Link
                            </button>

                            {pendingCircles.length > 0 && (
                                <section className="pt-4">
                                    <h2 className="mb-2 text-lg font-semibold">Waiting for approval</h2>
                                    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                                        {pendingCircles.map((c) => (
                                            <li key={c.id} className="flex items-start gap-3 p-4">
                                                <Clock className="mt-1 w-5 h-5 text-warning shrink-0" />
                                                <div>
                                                    <p className="text-lg font-semibold">{c.care_receiver.name}</p>
                                                    <p className="text-base text-muted-foreground">
                                                        The primary caregiver hasn&apos;t approved you yet
                                                    </p>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            )}
                        </div>

                    {notice && (
                        <p role="status" className="mt-4 text-lg font-medium">
                            {notice}
                        </p>
                    )}

                    {error && (
                        <p role="alert" className="mt-4 text-lg font-medium text-destructive">
                            {error}
                        </p>
                    )}
                </div>

                <button
                    type="button"
                    onClick={() => {
                        logout();
                        router.push("/login");
                    }}
                    className="h-12 w-full rounded-lg text-lg text-muted-foreground transition-colors hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    Sign out
                </button>
        </AuthShell>
    );
}
