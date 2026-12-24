"use client";

/**
 * @file page.tsx
 * @description Sign in / create account for Sahay+.
 * Sign in: email + password, checked by Supabase Auth.
 * Create account: name, role, email and password.
 */

import { useState } from "react";
import {
  Heart,
  Mail,
  User,
  Users,
  Loader2,
  Lock,
  Eye,
  EyeOff,
} from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

const inputClass =
    "h-14 w-full pl-12 pr-4 text-lg bg-card border border-border rounded-xl " +
    "placeholder:text-muted-foreground " +
    "focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

const roleOptions = [
    { value: "caregiver", title: "Caregiver", description: "I care for someone", icon: Users },
    { value: "care_receiver", title: "Care receiver", description: "I take the medicines", icon: Heart },
] as const;

export default function LoginPage() {
    const { signIn, signUp } = useSahay();
    const router = useRouter();
    const [mode, setMode] = useState<"signin" | "signup">("signin");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [name, setName] = useState("");
    const [role, setRole] = useState<"caregiver" | "care_receiver" | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");

    const canSignIn = email.trim() && password;
    const canSignUp = email.trim() && password.length >= 8 && name.trim() && role;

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
                signUp({ email: email.trim(), password, name: name.trim(), role: role! }),
            );
        }
    };

    const switchMode = (next: "signin" | "signup") => {
        setMode(next);
        setError("");
    };

    return (
        <main className="min-h-dvh bg-background safe-top safe-bottom">
            <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-10">
                <h1 className="text-3xl font-semibold">Welcome to Sahay+</h1>
                <p className="mb-8 mt-1 text-lg text-muted-foreground">
                    {mode === "signin" ? "Sign in to continue" : "Create your account"}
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

                            <div role="group" aria-labelledby="role-label">
                                <p id="role-label" className="mb-2 text-lg font-medium">
                                    How will you use Sahay+?
                                </p>
                                <div className="grid grid-cols-2 gap-3">
                                    {roleOptions.map(({ value, title, description, icon: Icon }) => (
                                        <button
                                            key={value}
                                            type="button"
                                            onClick={() => setRole(value)}
                                            aria-pressed={role === value}
                                            className={cn(
                                                "rounded-xl border bg-card p-4 text-left transition-colors touch-manipulation hover:bg-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                                role === value
                                                    ? "border-primary ring-1 ring-primary"
                                                    : "border-border",
                                            )}
                                        >
                                            <Icon
                                                className={cn(
                                                    "mb-2 h-6 w-6",
                                                    role === value ? "text-primary" : "text-muted-foreground",
                                                )}
                                            />
                                            <span className="block text-lg font-semibold">{title}</span>
                                            <span className="block text-base text-muted-foreground">{description}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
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
                        className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 text-lg font-semibold text-primary-foreground transition-colors touch-manipulation hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-accent disabled:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
            </div>
        </main>
    );
}
