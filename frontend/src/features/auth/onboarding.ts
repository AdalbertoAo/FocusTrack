export const PENDING_ONBOARDING_KEY = "focustrack.pending-onboarding";

export interface OnboardingPreferences {
  timezone: string;
  focusMinutes: number;
  breakMinutes: number;
}

export function readPendingOnboarding(): OnboardingPreferences | null {
  const rawPreferences = window.localStorage.getItem(PENDING_ONBOARDING_KEY);
  if (!rawPreferences) return null;

  let value: unknown;
  try {
    value = JSON.parse(rawPreferences);
  } catch {
    throw new Error("As preferências guardadas antes do login estão inválidas.");
  }

  if (
    typeof value !== "object" ||
    value === null ||
    !("timezone" in value) ||
    typeof value.timezone !== "string" ||
    !("focusMinutes" in value) ||
    typeof value.focusMinutes !== "number" ||
    !("breakMinutes" in value) ||
    typeof value.breakMinutes !== "number"
  ) {
    throw new Error("As preferências guardadas antes do login estão inválidas.");
  }

  return {
    timezone: value.timezone,
    focusMinutes: value.focusMinutes,
    breakMinutes: value.breakMinutes,
  };
}
