export type OnboardingUser = {
  display_name?: string | null;
  university?: string | null;
} | null | undefined;

export function isOnboardingIncomplete(user: OnboardingUser): boolean {
  if (!user) return false;
  const name = (user.display_name || "").trim();
  const uni = (user.university || "").trim();
  return name.length === 0 || uni.length === 0;
}
