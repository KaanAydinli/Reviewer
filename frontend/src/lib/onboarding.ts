export type OnboardingUser = {
  display_name?: string | null;
  university?: string | null;
  is_debug?: boolean | null;
  is_admin?: boolean | null;
} | null | undefined;

export function isOnboardingIncomplete(user: OnboardingUser): boolean {
  if (!user) return false;
  // Skip onboarding for the DEBUG dev-bypass user and for admins —
  // neither represents a real signed-in end user that needs a profile.
  if (user.is_debug || user.is_admin) return false;
  const name = (user.display_name || "").trim();
  const uni = (user.university || "").trim();
  return name.length === 0 || uni.length === 0;
}
