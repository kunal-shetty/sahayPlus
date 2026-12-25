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
        <div className="mx-auto w-full max-w-6xl p-4 md:p-8 2xl:max-w-7xl" aria-busy="true" aria-label="Loading">
            <Skeleton className="h-9 w-56" />
            <Skeleton className="mt-2 h-5 w-72 max-w-full" />
            <div className="mt-10 grid gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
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
        </div>
    );
}

