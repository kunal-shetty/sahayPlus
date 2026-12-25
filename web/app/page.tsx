"use client";

/**
 * @file page.tsx
 * @description Entry point for the Sahay+ application.
 * This page handles the initial routing logic, determining whether a user
 * should be directed to onboarding, login, care-code linking, or the
 * dashboard based on their authentication and relationship status.
 */

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSahay } from "@/lib/sahay-context";
import { LoadingScreen } from "@/components/loading-screen";

/** Local storage key used to track if the user has completed the onboarding flow. */
const ONBOARDING_KEY = "sahay_onboarding_complete";

/**
 * Home component.
 * Acts as a router/guard that redirects users to the appropriate page.
 *
 * @returns {JSX.Element} A LoadingScreen while the routing logic is executing.
 */
export default function Home() {
  const { user, isLoading, isDataLoading } = useSahay();
  const router = useRouter();

  useEffect(() => {
    // Wait until auth and initial data are loaded before routing
    if (isLoading || isDataLoading) return;

    // 1. Newcomers see the introduction once, then sign in
    if (!user) {
      const introduced = localStorage.getItem(ONBOARDING_KEY) === "true";
      router.push(introduced ? "/login" : "/onboarding");
      return;
    }

    // 2. The web app is for caregivers; care receivers use the Android app
    if (user.role !== "caregiver") {
      router.push("/get-app");
      return;
    }

    // 3. Link to someone first, then the dashboard
    router.push(user.care_relationship_id ? "/dashboard" : "/care-code");
  }, [user, isLoading, isDataLoading, router]);

  return <LoadingScreen />;
}
