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
import { Crown, UserCheck, UserMinus, Users, Clock, Loader2, Copy, Check } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { api, type CareTeamMember } from "@/lib/api";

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
            className="w-full mb-6 p-4 rounded-2xl border-2 border-sahay-pending/40 bg-sahay-pending/10
                 flex items-center gap-3 text-left hover:border-sahay-pending transition-colors"
        >
            <Clock className="w-5 h-5 text-sahay-pending shrink-0" />
            <span className="text-foreground">
                <strong>{pending.map((p) => p.name).join(", ")}</strong>{" "}
                {pending.length === 1 ? "wants" : "want"} to join the care team. Tap to review.
            </span>
        </button>
    );
}

export function CareTeam() {
    const { user, canManage, data, refreshProfile } = useSahay();
    const router = useRouter();
    const relId = user?.care_relationship_id;
    const { members, loading, error, reload } = useCareTeam(relId);
    const [busy, setBusy] = useState<string | null>(null);
    const [actionError, setActionError] = useState("");
    const [copied, setCopied] = useState(false);
    const [pendingConfirm, setPendingConfirm] = useState<{ message: string; run: () => void } | null>(null);

    const receiverName = data.careReceiver?.name || "them";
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
            setActionError(err.message || "That didn't work. Please try again.");
        } finally {
            setBusy(null);
        }
    };

    /** Asks inline before a change that's hard to undo. */
    const confirmThen = (message: string, fn: () => void) => {
        setPendingConfirm({ message, run: fn });
    };

    const copyCode = async () => {
        if (!careCode) return;
        await navigator.clipboard.writeText(careCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <section id="care-team" className="mb-8">
            <div className="flex items-center gap-2 mb-1">
                <Users className="w-5 h-5 text-muted-foreground" />
                <h2 className="text-lg font-medium text-foreground">Care team</h2>
            </div>
            <p className="text-muted-foreground mb-4">
                Everyone who helps care for {receiverName}.
                {canManage
                    ? " As the primary caregiver you approve new caregivers and manage medicines."
                    : " The primary caregiver manages medicines and approves new caregivers."}
            </p>

            {canManage && careCode && (
                <div className="mb-4 p-4 rounded-xl border-2 border-border bg-card flex items-center justify-between gap-3">
                    <div>
                        <p className="text-sm text-muted-foreground">
                            To add a caregiver, share {receiverName}&apos;s care code
                        </p>
                        <p className="text-2xl font-mono font-bold tracking-[0.3em] text-foreground">{careCode}</p>
                    </div>
                    <button
                        onClick={copyCode}
                        className="p-3 rounded-xl bg-secondary hover:bg-secondary/80"
                        aria-label="Copy care code"
                    >
                        {copied ? <Check className="w-5 h-5 text-sahay-success" /> : <Copy className="w-5 h-5" />}
                    </button>
                </div>
            )}

            {loading && members.length === 0 && (
                <div className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading care team…
                </div>
            )}
            {(error || actionError) && (
                <p role="alert" className="mb-3 text-destructive font-medium">
                    {actionError || error}
                </p>
            )}

            {canManage && pending.length > 0 && (
                <div className="mb-4 space-y-3">
                    <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                        Waiting for your approval
                    </p>
                    {pending.map((m) => (
                        <div
                            key={m.user_id}
                            className="p-4 rounded-xl border-2 border-sahay-pending/40 bg-sahay-pending/10"
                        >
                            <p className="text-lg font-medium text-foreground">{m.name}</p>
                            {m.email && <p className="text-muted-foreground text-sm mb-3">{m.email}</p>}
                            <div className="flex gap-2">
                                <button
                                    disabled={busy !== null}
                                    onClick={() =>
                                        act(`approve:${m.user_id}`, () =>
                                            api.careRelationships.approveMember(relId!, m.user_id),
                                        )
                                    }
                                    className="flex-1 py-2.5 rounded-xl bg-sahay-sage text-white font-medium flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    {busy === `approve:${m.user_id}` ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <UserCheck className="w-4 h-4" />
                                    )}
                                    Approve
                                </button>
                                <button
                                    disabled={busy !== null}
                                    onClick={() =>
                                        act(`decline:${m.user_id}`, () =>
                                            api.careRelationships.removeMember(relId!, m.user_id),
                                        )
                                    }
                                    className="flex-1 py-2.5 rounded-xl bg-secondary text-foreground font-medium disabled:opacity-50"
                                >
                                    Decline
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <div className="space-y-3">
                {active.map((m) => {
                    const isMe = m.user_id === user?.id;
                    const isPrimary = m.member_role === "primary";
                    return (
                        <div
                            key={m.user_id}
                            className="p-4 rounded-xl border-2 border-border bg-card flex items-center justify-between gap-3"
                        >
                            <div>
                                <p className="text-lg font-medium text-foreground flex items-center gap-2">
                                    {m.name}
                                    {isMe && <span className="text-sm text-muted-foreground">(you)</span>}
                                </p>
                                <p className="text-sm text-muted-foreground flex items-center gap-1">
                                    {isPrimary ? (
                                        <>
                                            <Crown className="w-3.5 h-3.5 text-sahay-pending" /> Primary caregiver
                                        </>
                                    ) : (
                                        "Caregiver"
                                    )}
                                </p>
                            </div>

                            <div className="flex gap-2">
                                {canManage && !isPrimary && (
                                    <>
                                        <button
                                            disabled={busy !== null}
                                            onClick={() =>
                                                confirmThen(
                                                    `Make ${m.name} the primary caregiver? You'll become a regular caregiver.`,
                                                    () =>
                                                        act(
                                                            `primary:${m.user_id}`,
                                                            () => api.careRelationships.makePrimary(relId!, m.user_id),
                                                            refreshProfile,
                                                        ),
                                                )
                                            }
                                            className="px-3 py-2 rounded-lg bg-secondary text-sm font-medium disabled:opacity-50"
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
                                            className="p-2 rounded-lg bg-secondary text-destructive disabled:opacity-50"
                                            aria-label={`Remove ${m.name}`}
                                        >
                                            <UserMinus className="w-4 h-4" />
                                        </button>
                                    </>
                                )}
                                {isMe && !isPrimary && (
                                    <button
                                        disabled={busy !== null}
                                        onClick={() =>
                                            confirmThen(
                                                `Leave ${receiverName}'s care team? You'll need approval to rejoin.`,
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
                                        className="px-3 py-2 rounded-lg bg-secondary text-sm font-medium text-destructive disabled:opacity-50"
                                    >
                                        Leave
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {pendingConfirm && (
                <div
                    role="alertdialog"
                    aria-label="Confirm"
                    className="mt-4 p-4 rounded-xl border-2 border-destructive/40 bg-destructive/5"
                >
                    <p className="text-foreground mb-3">{pendingConfirm.message}</p>
                    <div className="flex gap-2">
                        <button
                            onClick={() => {
                                const run = pendingConfirm.run;
                                setPendingConfirm(null);
                                run();
                            }}
                            className="flex-1 py-2.5 rounded-xl bg-destructive text-white font-medium"
                        >
                            Yes, continue
                        </button>
                        <button
                            onClick={() => setPendingConfirm(null)}
                            className="flex-1 py-2.5 rounded-xl bg-secondary text-foreground font-medium"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}
        </section>
    );
}
