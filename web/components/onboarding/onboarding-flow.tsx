"use client";

/**
 * @file onboarding-flow.tsx
 * @description The four-step introduction shown before sign in, with Back,
 * Continue and Skip.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "@/components/ui/button";

/**
 * Props for the OnboardingFlow component.
 * @interface OnboardingFlowProps
 * @property {() => void} onComplete - Callback triggered when the user finishes the entire flow or skips it.
 */
interface OnboardingFlowProps {
    onComplete: () => void;
}

/** Each step is a picture and a few words; the last one says what to do first. */
const STEPS = [
    {
        art: "/art/home.svg",
        title: "Welcome to Sahay+",
        text: "One calm place for a family to look after someone they love, however far away.",
    },
    {
        art: "/art/medicine.svg",
        title: "Never miss a medicine",
        text: "Their phone rings on time, even offline. When a dose is late, you hear about it.",
    },
    {
        art: "/art/help.svg",
        title: "Help is one tap away",
        text: "They press SOS and every caregiver is told at once, with ten seconds to cancel a mistake.",
    },
    {
        art: "/art/medicine.svg",
        artOnDesktopOnly: true,
        title: "Three steps to start",
        list: [
            "Create your account here, and theirs in the Android app",
            "Enter the 6-character care code from their phone",
            "Add their medicines and times",
        ],
    },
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

    const step = STEPS[currentStep];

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
        <div className="fixed inset-0 z-40 flex flex-col corners safe-top safe-bottom">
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
                        <div className="mx-auto flex min-h-full max-w-md flex-col items-center justify-center text-center lg:grid lg:max-w-5xl lg:grid-cols-2 lg:gap-16 lg:text-left">
                            <img
                                src={step.art}
                                alt=""
                                className={`art-float mb-6 h-64 w-64 sm:h-80 sm:w-80 lg:mb-0 lg:ml-auto lg:block lg:h-[26rem] lg:w-[26rem] ${step.artOnDesktopOnly ? "hidden" : ""}`}
                            />
                            <div className="w-full">
                            <h1 className="text-3xl font-extrabold sm:text-4xl lg:text-5xl">{step.title}</h1>
                            {step.text && <p className="mt-3 text-lg text-muted-foreground lg:text-xl">{step.text}</p>}
                            {step.list && (
                                <ol className="mt-8 w-full space-y-3 text-left">
                                    {step.list.map((line, i) => (
                                        <li
                                            key={line}
                                            className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 text-lg font-medium"
                                        >
                                            <span
                                                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-xl font-extrabold ${["bg-mint", "bg-lilac", "bg-sky"][i]}`}
                                            >
                                                {i + 1}
                                            </span>
                                            {line}
                                        </li>
                                    ))}
                                </ol>
                            )}
                            </div>
                        </div>
                    </motion.div>
                </AnimatePresence>
            </div>

            {/* Progress dots and navigation */}
            <div className="mx-auto w-full max-w-md p-6 lg:flex lg:max-w-5xl lg:items-center lg:justify-between lg:pb-12">
                {/* Progress dots */}
                <div
                    role="img"
                    aria-label={`Step ${currentStep + 1} of ${STEPS.length}`}
                    className="mb-6 flex justify-center gap-2 lg:mb-0"
                >
                    {STEPS.map((_, index) => (
                        <div
                            key={index}
                            className={`h-2.5 rounded-full transition-all duration-300 ${
                                index === currentStep ? "w-8 bg-primary" : "w-2.5 bg-primary/25"
                            }`}
                        />
                    ))}
                </div>

                {/* Navigation buttons */}
                <div className="flex gap-3 lg:w-96">
                    {currentStep > 0 && (
                        <Button
                            variant="outline"
                            size="lg"
                            onClick={goPrev}
                            className="h-14 flex-1 rounded-full text-lg"
                        >
                            Back
                        </Button>
                    )}
                    <Button size="lg" onClick={goNext} className="h-14 flex-1 rounded-full text-lg">
                        {currentStep === STEPS.length - 1 ? "Get started" : "Continue"}
                    </Button>
                </div>
            </div>
        </div>
    );
}
