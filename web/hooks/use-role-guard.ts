"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSahay } from "@/lib/sahay-context";

/**
 * Keeps a page to linked caregivers; the web app is only for them.
 * Sends logged-out users to /login, care receivers to /get-app, and
 * caregivers who aren't linked to anyone to /care-code.
 *
 * @returns true once the current user is allowed to see the page.
 */
export function useRoleGuard(): boolean {
  const { user, isLoading } = useSahay();
  const router = useRouter();

  const allowed =
    !isLoading && user?.role === "caregiver" && !!user.care_relationship_id;

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
    } else if (user.role !== "caregiver") {
      router.replace("/get-app");
    } else if (!user.care_relationship_id) {
      router.replace("/care-code");
    }
  }, [isLoading, user, router]);

  return allowed;
}
