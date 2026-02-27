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
    // Check if user has completed onboarding
    const completed = localStorage.getItem(STUDENT_ONBOARDING_KEY);
    if (completed === "true") {
      setHasCompleted(true);
    } else {
      // Auto-start onboarding after a short delay
      const timer = setTimeout(() => {
        setIsActive(true);
      }, 1000);
      return () => clearTimeout(timer);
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
    step: steps[currentStep],
    totalSteps: steps.length,
    next,
    prev,
    skip,
    restart,
  };
}
