"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ChevronRight, ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useOnboarding, type OnboardingStep } from "@/hooks/useOnboarding";

type OnboardingTourProps = {
    steps: OnboardingStep[];
};

type TooltipPosition = {
    top?: string;
    left?: string;
    right?: string;
    bottom?: string;
    transform?: string;
};

export function OnboardingTour({ steps }: OnboardingTourProps) {
    const { isActive, currentStep, step, totalSteps, next, prev, skip } =
        useOnboarding(steps);
    const targetRef = useRef<HTMLElement | null>(null);
    const [tooltipPosition, setTooltipPosition] = useState<TooltipPosition>({
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
    });

    useEffect(() => {
        // Capture the target element once here so both setup and cleanup
        // always reference the same DOM node, even if targetRef.current
        // changes before the cleanup runs.
        const el = (isActive && step)
            ? document.querySelector(step.target) as HTMLElement | null
            : null;

        targetRef.current = el;

        if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });

                // Capture original styles
                const originalPosition = el.style.position || "";
                const originalZIndex = el.style.zIndex || "";

                // Store originals in dataset
                el.dataset.originalPosition = originalPosition;
                el.dataset.originalZIndex = originalZIndex;

                // Apply tour styles
                el.style.position = "relative";
                el.style.zIndex = "9999";

                // Calculate tooltip position
                calculateTooltipPosition(el);
        }

        return () => {
            // Use the closure-captured el, not targetRef.current
            if (el) {
                // Restore original styles
                const originalPosition = el.dataset.originalPosition || "";
                const originalZIndex = el.dataset.originalZIndex || "";

                el.style.position = originalPosition;
                el.style.zIndex = originalZIndex;

                // Clean up dataset
                delete el.dataset.originalPosition;
                delete el.dataset.originalZIndex;
            }
        };
    }, [isActive, step]);

    function calculateTooltipPosition(element: HTMLElement) {
        const rect = element.getBoundingClientRect();
        const tooltipWidth = 384; // max-w-sm = 384px
        const tooltipHeight = 200; // approximate height
        const gap = 20; // gap between element and tooltip

        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;

        // Try positioning to the right first
        if (rect.right + gap + tooltipWidth < viewportWidth) {
            setTooltipPosition({
                top: `${rect.top + rect.height / 2}px`,
                left: `${rect.right + gap}px`,
                transform: "translateY(-50%)",
            });
            return;
        }

        // Try positioning to the left
        if (rect.left - gap - tooltipWidth > 0) {
            setTooltipPosition({
                top: `${rect.top + rect.height / 2}px`,
                right: `${viewportWidth - rect.left + gap}px`,
                transform: "translateY(-50%)",
            });
            return;
        }

        // Try positioning below
        if (rect.bottom + gap + tooltipHeight < viewportHeight) {
            setTooltipPosition({
                top: `${rect.bottom + gap}px`,
                left: `${rect.left + rect.width / 2}px`,
                transform: "translateX(-50%)",
            });
            return;
        }

        // Try positioning above
        if (rect.top - gap - tooltipHeight > 0) {
            setTooltipPosition({
                bottom: `${viewportHeight - rect.top + gap}px`,
                left: `${rect.left + rect.width / 2}px`,
                transform: "translateX(-50%)",
            });
            return;
        }

        // Fallback: position at top of viewport
        setTooltipPosition({
            top: "20px",
            left: "50%",
            transform: "translateX(-50%)",
        });
    }

    if (!isActive || !step) return null;

    return (
        <AnimatePresence>
            {isActive && step && (
                <>
                    {/* Overlay */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9998]"
                        onClick={skip}
                    />

                    {/* Tooltip */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className="fixed z-[10000] max-w-sm"
                        style={tooltipPosition}
                    >
                        <Card>
                            <CardContent className="pt-6 space-y-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex-1">
                                        <h3 className="text-sm font-semibold mb-1">{step.title}</h3>
                                        <p className="text-xs text-[--color-muted-foreground]">
                                            {step.description}
                                        </p>
                                    </div>
                                    <button
                                        onClick={skip}
                                        className="text-[--color-muted-foreground] hover:text-[--color-foreground] transition-colors"
                                        aria-label="Skip tour"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>

                                <div className="flex items-center justify-between pt-2">
                                    <span className="text-xs text-[--color-muted-foreground]">
                                        {currentStep + 1} of {totalSteps}
                                    </span>
                                    <div className="flex gap-2">
                                        {currentStep > 0 && (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={prev}
                                                className="gap-1"
                                            >
                                                <ChevronLeft size={12} />
                                                Back
                                            </Button>
                                        )}
                                        <Button size="sm" onClick={next} className="gap-1">
                                            {currentStep === totalSteps - 1 ? "Finish" : "Next"}
                                            {currentStep < totalSteps - 1 && <ChevronRight size={12} />}
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}
