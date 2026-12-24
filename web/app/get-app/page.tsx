"use client";

/**
 * @file page.tsx
 * @description Where a care receiver lands on the web: their side of Sahay+ is
 * the Android app, which can ring for a medicine while the phone is locked.
 */

import { useRouter } from "next/navigation";
import { useSahay } from "@/lib/sahay-context";
import { card, quietButton } from "@/components/caregiver/ui";
import { cn } from "@/lib/utils";

export default function GetAppPage() {
  const { user, logout } = useSahay();
  const router = useRouter();

  return (
    <main className="corners min-h-dvh">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <img src="/art/medicine.svg" alt="" className="art-float mx-auto h-52 w-52" />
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
    </main>
  );
}
