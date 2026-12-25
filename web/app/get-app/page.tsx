"use client";

/**
 * @file page.tsx
 * @description Where a care receiver lands on the web: their side of Sahay+ is
 * the Android app, which can ring for a medicine while the phone is locked.
 */

import { useRouter } from "next/navigation";
import { useSahay } from "@/lib/sahay-context";
import { card, quietButton } from "@/components/caregiver/ui";
import { AuthShell } from "@/components/auth-shell";
import { cn } from "@/lib/utils";

export default function GetAppPage() {
  const { user, logout } = useSahay();
  const router = useRouter();

  return (
    <AuthShell
      art="/art/medicine.svg"
      title="It rings when it is time"
      text="Even when the phone is locked or offline."
    >
      <div className="flex flex-col gap-6">
      <img src="/art/medicine.svg" alt="" className="art-float mx-auto h-52 w-52 lg:hidden" />
      <div>
        <h1 className="text-3xl font-extrabold">Open Sahay+ on your phone</h1>
        <p className="mt-2 text-lg text-muted-foreground">
          {user ? `Hello ${user.name}. Your` : "Your"} medicine reminders, messages and SOS are in
          the Sahay+ Android app. This website is for the people who care for you.
        </p>
      </div>

      <p className={cn(card, "p-5 text-lg")}>
        Sign in to the app with the same email and password. Everything you already have is there.
      </p>

      <button
        type="button"
        onClick={() => {
          logout();
          router.push("/login");
        }}
        className={cn(quietButton, "h-12 text-base")}
      >
        Sign out
      </button>
      </div>
    </AuthShell>
  );
}
