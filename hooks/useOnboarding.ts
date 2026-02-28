import { useEffect, useState } from "react";

export type OnboardingStep = {
  id: string;
  title: string;
  description: string;
  target: string; // CSS selector
  placement?: "top" | "bottom" | "left" | "right";
};

const STUDENT_ONBOARDING_KEY = "student-onboarding-completed";

export function useOnboarding(steps: OnboardingStep[]) {
  const [isActive, setIsActive] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [hasCompleted, setHasCompleted] = useState(false);

  useEffect(() => {
    // Guard for SSR and restricted browser environments
    if (typeof window === "undefined") return;
    try {
      const completed = localStorage.getItem(STUDENT_ONBOARDING_KEY);
      if (completed === "true") {
        setHasCompleted(true);
      } else {
        const timer = setTimeout(() => {
          setIsActive(true);
        }, 1000);
        return () => clearTimeout(timer);
      }
    } catch {
      // localStorage may be unavailable in restricted environments; skip onboarding
    }
  }, []);

  const next = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      complete();
    }
  };

  const prev = () => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const skip = () => {
    complete();
  };

  const complete = () => {
    setIsActive(false);
    setHasCompleted(true);
    localStorage.setItem(STUDENT_ONBOARDING_KEY, "true");
  };

  const restart = () => {
    setCurrentStep(0);
    setIsActive(true);
    setHasCompleted(false);
    localStorage.removeItem(STUDENT_ONBOARDING_KEY);
  };

  return {
    isActive: isActive && steps.length > 0,
    currentStep,
    hasCompleted,
    // Clamp index so step is never undefined even when steps array changes
    step: steps.length > 0 ? steps[Math.min(currentStep, steps.length - 1)] : undefined,
    totalSteps: steps.length,
    next,
    prev,
    skip,
    restart,
  };
}
