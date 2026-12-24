"use client";

/**
 * @file skeletons.tsx
 * @description The Skeletons component library for Sahay+.
 * This file contains the skeleton loading states for the primary dashboards
 * (Caregiver and Care Receiver). Skeletons are used to provide a perceived
 * performance boost by showing a structural blueprint of the content
 * before the actual data is loaded from the backend.
 *
 * All skeletons use the `Skeleton` primitive from the UI library and are
 * wrapped in Framer Motion components for a smooth fade-in effect.
 */

import { motion } from "motion/react";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Default fade-in animation configuration for skeleton screens.
 */
const fadeIn = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    transition: { duration: 0.4 },
};

/** Caregiver home while its data loads: header, medicine list, side column. */
export function CaregiverHomeSkeleton() {
    return (
        <main className="mx-auto max-w-6xl p-4 md:p-8" aria-busy="true" aria-label="Loading">
            <Skeleton className="h-9 w-56" />
            <Skeleton className="mt-2 h-5 w-72 max-w-full" />
            <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <div className="space-y-6 rounded-2xl border border-border bg-card p-6">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="flex items-center gap-4">
                            <Skeleton className="h-9 w-12" />
                            <div className="flex-1 space-y-2">
                                <Skeleton className="h-5 w-36" />
                                <Skeleton className="h-4 w-24" />
                            </div>
                        </div>
                    ))}
                </div>
                <div className="space-y-3">
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                </div>
            </div>
        </main>
    );
}

/**
 * CareReceiverHomeSkeleton component.
 * Renders a structural placeholder for the Care Receiver's home dashboard,
 * optimized for an elderly-friendly interface with larger elements and
 * a centered layout.
 *
 * @returns {JSX.Element} The skeleton loading state for the Care Receiver home.
 */
export function CareReceiverHomeSkeleton() {
    return (
        <motion.main
            className="min-h-screen flex flex-col bg-background"
            {...fadeIn}
        >
            {/* Header */}
            <header className="p-6 pb-4">
                <div className="flex items-center justify-between">
                    <div className="space-y-2">
                        <Skeleton className="h-5 w-28" />
                        <Skeleton className="h-7 w-36" />
                    </div>
                    <Skeleton className="w-12 h-12 rounded-xl" />
                </div>
            </header>

            {/* Main content */}
            <div className="flex-1 flex flex-col items-center justify-center p-6 -mt-10">
                <div className="w-full max-w-md">
                    {/* Daily check-in skeleton */}
                    <div className="w-full p-6 rounded-xl border border-border mb-8">
                        <div className="flex items-center gap-4">
                            <Skeleton className="w-12 h-12 rounded-full" />
                            <div className="space-y-2 flex-1">
                                <Skeleton className="h-6 w-36" />
                                <Skeleton className="h-4 w-48" />
                            </div>
                        </div>
                    </div>

                    {/* Time indicator */}
                    <div className="flex items-center justify-center gap-2 mb-6">
                        <Skeleton className="w-6 h-6 rounded" />
                        <Skeleton className="h-5 w-20" />
                    </div>

                    {/* Medication card skeleton */}
                    <div className="rounded-2xl p-8 border border-border mb-8 text-center bg-card">
                        <Skeleton className="h-8 w-40 mx-auto mb-2" />
                        <Skeleton className="h-6 w-24 mx-auto" />
                    </div>

                    {/* Button row skeleton */}
                    <div className="flex gap-3 mb-8">
                        <Skeleton className="flex-1 h-[72px] rounded-xl" />
                        <Skeleton className="w-20 h-[72px] rounded-xl" />
                    </div>

                    {/* Quick actions skeleton */}
                    <div className="grid grid-cols-3 gap-3">
                        {[1, 2, 3].map((i) => (
                            <div
                                key={i}
                                className="p-4 border border-border rounded-xl flex flex-col items-center gap-2"
                            >
                                <Skeleton className="w-7 h-7 rounded" />
                                <Skeleton className="h-3 w-14" />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </motion.main>
    );
}
