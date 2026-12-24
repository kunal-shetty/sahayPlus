"use client";

/**
 * @file onboarding-flow.tsx
 * @description The four-step introduction shown before sign in, with Back,
 * Continue and Skip.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "@/components/ui/button";
import { OnboardingWelcome } from "./onboarding-welcome";
import { OnboardingFeatures } from "./onboarding-features";
import { OnboardingGoals } from "./onboarding-goals";
import { OnboardingReady } from "./onboarding-ready";

/**
 * Props for the OnboardingFlow component.
 * @interface OnboardingFlowProps
 * @property {() => void} onComplete - Callback triggered when the user finishes the entire flow or skips it.
 */
interface OnboardingFlowProps {
    onComplete: () => void;
}

/**
 * Configuration for the onboarding steps.
 * Each step defines a unique ID and the React component to render.
 */
const STEPS = [
    { id: "welcome", component: OnboardingWelcome },
    { id: "features", component: OnboardingFeatures },
    { id: "goals", component: OnboardingGoals },
    { id: "ready", component: OnboardingReady },
];

/**
 * OnboardingFlow component.
 * Manages the state, navigation, and animations for the onboarding sequence.
 *
 * @param {OnboardingFlowProps} props - Component props.
 * @returns {JSX.Element} The full-screen onboarding experience.
 */
export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
    const [currentStep, setCurrentStep] = useState(0);
    const [direction, setDirection] = useState(0);

    /**
     * Advances the user to the next step in the sequence.
     * If the user is on the final step, it triggers the onComplete callback.
     */
    const goNext = () => {
        if (currentStep < STEPS.length - 1) {
            setDirection(1);
            setCurrentStep((prev) => prev + 1);
        } else {
            onComplete();
        }
    };

    /**
     * Navigates the user back to the previous step in the sequence.
     */
    const goPrev = () => {
        if (currentStep > 0) {
            setDirection(-1);
            setCurrentStep((prev) => prev - 1);
        }
    };

    const CurrentStepComponent = STEPS[currentStep].component;

    /**
     * Animation variants for the step transitions.
     * Coordinates the slide-in and slide-out effects based on the navigation direction.
     */
    const variants = {
        enter: (direction: number) => ({
            x: direction > 0 ? 24 : -24,
            opacity: 0,
        }),
        center: {
            x: 0,
            opacity: 1,
        },
        exit: (direction: number) => ({
            x: direction < 0 ? 24 : -24,
            opacity: 0,
        }),
    };

    return (
        <div className="fixed inset-0 z-40 flex flex-col bg-background safe-top safe-bottom">
            {/* Skip button */}
            <div className="flex justify-end p-4">
                <Button
                    variant="ghost"
                    onClick={onComplete}
                    className="h-12 px-4 text-base text-muted-foreground"
                >
                    Skip
                </Button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto px-6">
                <AnimatePresence mode="wait" custom={direction}>
                    <motion.div
                        key={currentStep}
                        custom={direction}
                        variants={variants}
                        initial="enter"
                        animate="center"
                        exit="exit"
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full"
                    >
                        <CurrentStepComponent />
                    </motion.div>
                </AnimatePresence>
            </div>

            {/* Progress dots and navigation */}
            <div className="mx-auto w-full max-w-md p-6">
                {/* Progress dots */}
                <div
                    role="img"
                    aria-label={`Step ${currentStep + 1} of ${STEPS.length}`}
                    className="mb-6 flex justify-center gap-2"
                >
                    {STEPS.map((_, index) => (
                        <div
                            key={index}
                            className={`h-2 w-2 rounded-full ${
                                index === currentStep ? "bg-primary" : "bg-muted-foreground/40"
                            }`}
                        />
                    ))}
                </div>

                {/* Navigation buttons */}
                <div className="flex gap-3">
                    {currentStep > 0 && (
                        <Button
                            variant="outline"
                            size="lg"
                            onClick={goPrev}
                            className="h-14 flex-1 rounded-xl text-lg"
                        >
                            Back
                        </Button>
                    )}
                    <Button size="lg" onClick={goNext} className="h-14 flex-1 rounded-xl text-lg">
                        {currentStep === STEPS.length - 1 ? "Get started" : "Continue"}
                    </Button>
                </div>
            </div>
        </div>
    );
}
