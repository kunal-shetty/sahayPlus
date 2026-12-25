"use client";

/**
 * @file care-team.tsx
 * @description The care team for the open care receiver: who helps, who is
 * primary, and pending requests.  The primary caregiver can approve or
 * decline requests, remove caregivers and hand over the primary role.
 * Other caregivers can leave.
 */

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, Copy, UserMinus } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { api, type CareTeamMember } from "@/lib/api";
import { cn } from "@/lib/utils";
import { card, copyText, dangerButton, iconButton, quietButton } from "@/components/caregiver/ui";

/** Loads the care team for a circle; re-fetches when `reload` is called. */
export function useCareTeam(relationshipId?: string) {
    const [members, setMembers] = useState<CareTeamMember[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const reload = useCallback(async () => {
        if (!relationshipId) return;
        setLoading(true);
        try {
            const res = await api.careRelationships.members(relationshipId);
            setMembers(res.members);
            setError("");
        } catch (err: any) {
            setError(err.message || "Could not load the care team");
        } finally {
            setLoading(false);
        }
    }, [relationshipId]);

    useEffect(() => {
        reload();
    }, [reload]);

    return { members, loading, error, reload };
}

/** Banner for the primary caregiver when someone is waiting for approval. */
export function PendingRequestsBanner() {
    const { user, canManage } = useSahay();
    const router = useRouter();
    const { members } = useCareTeam(canManage ? user?.care_relationship_id : undefined);
    const pending = members.filter((m) => m.status === "pending");
    if (!canManage || pending.length === 0) return null;

    return (
        <button
            onClick={() => router.push("/caregiver/roles#care-team")}
            className="mb-8 flex w-full items-center justify-between gap-4 rounded-xl border border-warning/30 bg-warning/5 p-4 text-left transition-colors hover:bg-warning/10"
        >
            <span>
                <span className="font-semibold">{pending.map((p) => p.name).join(", ")}</span>{" "}
                {pending.length === 1 ? "wants" : "want"} to join the care team
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold">
                Review
                <ChevronRight className="h-4 w-4" />
            </span>
        </button>
    );
}

/** Who helps, with approvals and changes for the primary caregiver. */
export function CareTeam() {
    const { user, canManage, data, refreshProfile } = useSahay();
    const router = useRouter();
    const relId = user?.care_relationship_id;
    const { members, loading, error, reload } = useCareTeam(relId);
    const [busy, setBusy] = useState<string | null>(null);
    const [actionError, setActionError] = useState("");
    const [copied, setCopied] = useState(false);
    const [pendingConfirm, setPendingConfirm] = useState<{ message: string; run: () => void } | null>(null);

    const receiverName = data.careReceiver?.name || "your care receiver";
    const careCode = data.careReceiver?.careCode;
    const active = members.filter((m) => m.status === "active");
    const pending = members.filter((m) => m.status === "pending");

    const act = async (key: string, action: () => Promise<unknown>, after?: () => Promise<void> | void) => {
        if (!relId) return;
        setBusy(key);
        setActionError("");
        try {
            await action();
            await reload();
            await after?.();
        } catch (err: any) {
            setActionError(err.message || "That did not work. Please try again.");
        } finally {
            setBusy(null);
        }
    };

    /** Asks inline before a change that's hard to undo. */
    const confirmThen = (message: string, fn: () => void) => {
        setPendingConfirm({ message, run: fn });
    };

    const copyCode = async () => {
        if (!careCode || !(await copyText(careCode))) return;
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <section id="care-team" className={cn(card, "p-6")}>
            <h2 className="text-lg font-semibold">Care team</h2>
            <p className="mb-4 text-sm text-muted-foreground">
                {canManage
                    ? "As the primary caregiver you manage medicines and approve new caregivers"
                    : "The primary caregiver manages medicines and approves new caregivers"}
            </p>

            {canManage && careCode && (
                <div className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-secondary p-4">
                    <div>
                        <p className="text-sm text-muted-foreground">
                            To add a caregiver, share {receiverName}&apos;s care code
                        </p>
                        <p className="font-mono text-xl font-semibold tracking-wider">{careCode}</p>
                    </div>
                    <button
                        onClick={copyCode}
                        className={cn(iconButton, "hover:bg-card")}
                        aria-label={copied ? "Care code copied" : "Copy care code"}
                    >
                        {copied ? <Check className="h-5 w-5 text-success" /> : <Copy className="h-5 w-5" />}
                    </button>
                </div>
            )}

            {loading && members.length === 0 && (
                <p className="text-muted-foreground">Loading care team</p>
            )}
            {(error || actionError) && (
                <p role="alert" className="mb-3 font-medium text-destructive">
                    {actionError || error}
                </p>
            )}

            {canManage && pending.length > 0 && (
                <div className="mb-4">
                    <h3 className="mb-2 text-sm font-medium">Waiting for your approval</h3>
                    <ul className="space-y-2">
                        {pending.map((m) => (
                            <li
                                key={m.user_id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning/5 p-4"
                            >
                                <div>
                                    <p className="font-semibold">{m.name}</p>
                                    {m.email && <p className="text-sm text-muted-foreground">{m.email}</p>}
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        disabled={busy !== null}
                                        onClick={() =>
                                            act(`decline:${m.user_id}`, () =>
                                                api.careRelationships.removeMember(relId!, m.user_id),
                                            )
                                        }
                                        className={quietButton}
                                    >
                                        Decline
                                    </button>
                                    <button
                                        disabled={busy !== null}
                                        onClick={() =>
                                            act(`approve:${m.user_id}`, () =>
                                                api.careRelationships.approveMember(relId!, m.user_id),
                                            )
                                        }
                                        className={quietButton}
                                    >
                                        <Check className="h-4 w-4" />
                                        {busy === `approve:${m.user_id}` ? "Approving" : "Approve"}
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <ul className="divide-y divide-border">
                {active.map((m) => {
                    const isMe = m.user_id === user?.id;
                    const isPrimary = m.member_role === "primary";
                    return (
                        <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                            <div>
                                <p className="font-semibold">
                                    {m.name}
                                    {isMe && <span className="font-normal text-muted-foreground"> (you)</span>}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                    {isPrimary ? "Primary caregiver" : "Caregiver"}
                                </p>
                            </div>

                            <div className="flex items-center gap-1">
                                {canManage && !isPrimary && (
                                    <>
                                        <button
                                            disabled={busy !== null}
                                            onClick={() =>
                                                confirmThen(
                                                    `Make ${m.name} the primary caregiver? You will become a regular caregiver.`,
                                                    () =>
                                                        act(
                                                            `primary:${m.user_id}`,
                                                            () => api.careRelationships.makePrimary(relId!, m.user_id),
                                                            refreshProfile,
                                                        ),
                                                )
                                            }
                                            className={quietButton}
                                        >
                                            Make primary
                                        </button>
                                        <button
                                            disabled={busy !== null}
                                            onClick={() =>
                                                confirmThen(`Remove ${m.name} from the care team?`, () =>
                                                    act(`remove:${m.user_id}`, () =>
                                                        api.careRelationships.removeMember(relId!, m.user_id),
                                                    ),
                                                )
                                            }
                                            className={iconButton}
                                            title="Remove"
                                            aria-label={`Remove ${m.name}`}
                                        >
                                            <UserMinus className="h-4 w-4" />
                                        </button>
                                    </>
                                )}
                                {isMe && !isPrimary && (
                                    <button
                                        disabled={busy !== null}
                                        onClick={() =>
                                            confirmThen(
                                                `Leave ${receiverName}'s care team? You will need approval to rejoin.`,
                                                () =>
                                                    act(
                                                        "leave",
                                                        () => api.careRelationships.removeMember(relId!, m.user_id),
                                                        async () => {
                                                            await refreshProfile();
                                                            router.push("/");
                                                        },
                                                    ),
                                            )
                                        }
                                        className={quietButton}
                                    >
                                        Leave
                                    </button>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>

            {pendingConfirm && (
                <div
                    role="alertdialog"
                    aria-label="Confirm"
                    className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4"
                >
                    <p className="mb-3">{pendingConfirm.message}</p>
                    <div className="flex gap-2">
                        <button
                            onClick={() => {
                                const run = pendingConfirm.run;
                                setPendingConfirm(null);
                                run();
                            }}
                            className={dangerButton}
                        >
                            Yes, continue
                        </button>
                        <button onClick={() => setPendingConfirm(null)} className={quietButton}>
                            Cancel
                        </button>
                    </div>
                </div>
            )}
        </section>
    );
}
