"use client";

/**
 * @file page.tsx
 * @description Sign in / create account for Sahay+.
 * Sign in: email + password, checked by Supabase Auth.
 * Create account: name, role, email and password.
 */

import { useState } from "react";
import { motion } from "motion/react";
import {
    Heart,
    Mail,
    User,
    ArrowRight,
    Users,
    Loader2,
    Lock,
    Eye,
    EyeOff,
} from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { useRouter } from "next/navigation";

const inputClass =
    "w-full pl-12 pr-4 py-4 text-lg bg-card border-2 border-border rounded-2xl " +
    "focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 " +
    "transition-all placeholder:text-muted-foreground/60";

const primaryButtonClass =
    "w-full py-4 px-6 bg-primary text-primary-foreground text-lg font-semibold " +
    "rounded-2xl flex items-center justify-center gap-2 shadow-lg " +
    "disabled:opacity-50 disabled:cursor-not-allowed transition-all touch-manipulation " +
    "focus:outline-none focus:ring-2 focus:ring-primary/50";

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
        <main className="min-h-screen flex flex-col items-center justify-center p-6 bg-background safe-top safe-bottom">
            {/* Logo and Welcome Header */}
            <motion.div
                className="text-center mb-10"
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
            >
                <motion.div
                    className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-primary/10 mb-6"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", delay: 0.2 }}
                >
                    <Heart className="w-10 h-10 text-primary" strokeWidth={1.5} />
                </motion.div>

                <h1 className="text-3xl font-semibold text-foreground mb-2">
                    Welcome to Sahay+
                </h1>
                <p className="text-lg text-muted-foreground">
                    {mode === "signin" ? "Sign in to continue" : "Create your account"}
                </p>
            </motion.div>

            <form
                className="w-full max-w-md space-y-4"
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
                                className={inputClass}
                                autoComplete="name"
                                maxLength={100}
                                autoFocus
                            />
                        </div>

                        <p className="text-center text-muted-foreground text-base pt-2">
                            How will you use Sahay+?
                        </p>
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => setRole("caregiver")}
                                aria-pressed={role === "caregiver"}
                                className={`p-5 rounded-2xl border-2 text-left transition-all touch-manipulation ${
                                    role === "caregiver"
                                        ? "border-primary bg-primary/5"
                                        : "border-border bg-card hover:border-primary/50"
                                }`}
                            >
                                <Users
                                    className={`w-7 h-7 mb-2 ${role === "caregiver" ? "text-primary" : "text-muted-foreground"}`}
                                />
                                <p className="text-base font-semibold text-foreground">Caregiver</p>
                                <p className="text-sm text-muted-foreground mt-1">I care for someone</p>
                            </button>

                            <button
                                type="button"
                                onClick={() => setRole("care_receiver")}
                                aria-pressed={role === "care_receiver"}
                                className={`p-5 rounded-2xl border-2 text-left transition-all touch-manipulation ${
                                    role === "care_receiver"
                                        ? "border-sahay-blue bg-sahay-blue/5"
                                        : "border-border bg-card hover:border-sahay-blue/50"
                                }`}
                            >
                                <Heart
                                    className={`w-7 h-7 mb-2 ${role === "care_receiver" ? "text-sahay-blue" : "text-muted-foreground"}`}
                                />
                                <p className="text-base font-semibold text-foreground">Care Receiver</p>
                                <p className="text-sm text-muted-foreground mt-1">I manage my care</p>
                            </button>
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
                        className={inputClass}
                        autoComplete="email"
                        autoFocus={mode === "signin"}
                    />
                </div>

                <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === "signup" ? "Password (at least 8 characters)" : "Password"}
                        className={`${inputClass} pr-14`}
                        autoComplete={mode === "signup" ? "new-password" : "current-password"}
                        maxLength={72}
                    />
                    <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-muted-foreground hover:text-foreground"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                </div>

                <motion.button
                    type="submit"
                    disabled={(mode === "signin" ? !canSignIn : !canSignUp) || isLoading}
                    className={primaryButtonClass}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                >
                    {isLoading ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                        <>
                            {mode === "signin" ? "Sign in" : "Create account"}
                            <ArrowRight className="w-5 h-5" />
                        </>
                    )}
                </motion.button>

                {error && (
                    <motion.p
                        role="alert"
                        className="text-center text-destructive text-base font-medium"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                    >
                        {error}
                    </motion.p>
                )}

                <button
                    type="button"
                    onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
                    className="w-full text-center text-muted-foreground text-base py-2 hover:text-foreground transition-colors"
                >
                    {mode === "signin"
                        ? "New to Sahay+? Create an account"
                        : "Already have an account? Sign in"}
                </button>
            </form>

            <p className="mt-12 text-sm text-muted-foreground text-center">
                Everyday care, made a little easier.
            </p>
        </main>
    );
}
