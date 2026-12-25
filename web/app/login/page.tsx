"use client";

/**
 * @file page.tsx
 * @description Sign in / create account for Sahay+.
 * Sign in: email + password, checked by Supabase Auth.
 * Create account: name, email and password, always as a caregiver.
 */

import { useState } from "react";
import {
  Mail,
  User,
  Loader2,
  Lock,
  Eye,
  EyeOff,
} from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { AuthShell } from "@/components/auth-shell";

const inputClass =
    "h-14 w-full pl-12 pr-4 text-lg bg-card border border-border rounded-xl " +
    "placeholder:text-muted-foreground " +
    "focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

export default function LoginPage() {
    const { signIn, signUp } = useSahay();
    const router = useRouter();
    const [mode, setMode] = useState<"signin" | "signup">("signin");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [name, setName] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");

    const canSignIn = email.trim() && password;
    const canSignUp = email.trim() && password.length >= 8 && name.trim();

    const run = async (action: () => Promise<void>) => {
        setIsLoading(true);
        setError("");
        try {
            await action();
            router.push("/");
        } catch (err: any) {
            setError(err?.message || "Something went wrong. Please try again.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleSubmit = () => {
        if (mode === "signin") {
            if (!canSignIn || isLoading) return;
            run(() => signIn(email, password));
        } else {
            if (!canSignUp || isLoading) return;
            run(() =>
                signUp({ email: email.trim(), password, name: name.trim() }),
            );
        }
    };

    const switchMode = (next: "signin" | "signup") => {
        setMode(next);
        setError("");
    };

    return (
        <AuthShell
            title="Care, even from far away"
            text="See their medicines, hear when a dose is late, and know at once if they need help."
        >
                <img src="/art/logo.svg" alt="" className="mb-3 h-16 w-16" />
                <h1 className="text-3xl font-extrabold">Welcome to Sahay+</h1>
                <p className="mb-8 mt-1 text-lg text-muted-foreground">
                    {mode === "signin" ? "Sign in to continue" : "Create your caregiver account"}
                </p>

                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        handleSubmit();
                    }}
                >
                    {mode === "signup" && (
                        <>
                            <div className="relative">
                                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Your name"
                                    aria-label="Your name"
                                    className={inputClass}
                                    autoComplete="name"
                                    maxLength={100}
                                    autoFocus
                                />
                            </div>

                            <p className="text-base text-muted-foreground">
                                This account is for caregivers. The person taking the medicines
                                signs up in the Sahay+ Android app.
                            </p>
                        </>
                    )}

                    <div className="relative">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Email"
                            aria-label="Email"
                            className={inputClass}
                            autoComplete="email"
                            autoFocus={mode === "signin"}
                        />
                    </div>

                    <div>
                        <div className="relative">
                            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                            <input
                                type={showPassword ? "text" : "password"}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Password"
                                aria-label="Password"
                                aria-describedby={mode === "signup" ? "password-hint" : undefined}
                                className={cn(inputClass, "pr-14")}
                                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                                maxLength={72}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                className="absolute right-1 top-1 flex h-12 w-12 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                aria-label={showPassword ? "Hide password" : "Show password"}
                            >
                                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                            </button>
                        </div>
                        {mode === "signup" && (
                            <p id="password-hint" className="mt-1 text-base text-muted-foreground">
                                At least 8 characters
                            </p>
                        )}
                    </div>

                    <button
                        type="submit"
                        disabled={(mode === "signin" ? !canSignIn : !canSignUp) || isLoading}
                        className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-lg font-semibold text-primary-foreground transition-colors touch-manipulation hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-secondary disabled:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                        {isLoading && <Loader2 className="w-5 h-5 animate-spin" />}
                        {mode === "signin" ? "Sign in" : "Create account"}
                    </button>

                    {error && (
                        <p role="alert" className="text-base font-medium text-destructive">
                            {error}
                        </p>
                    )}

                    <button
                        type="button"
                        onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
                        className="min-h-12 w-full rounded-lg text-lg font-medium text-primary hover:underline outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        {mode === "signin"
                            ? "New to Sahay+? Create an account"
                            : "Already have an account? Sign in"}
                    </button>
                </form>
        </AuthShell>
    );
}
