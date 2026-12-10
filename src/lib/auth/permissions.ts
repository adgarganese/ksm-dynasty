import type { Profile, UserRole } from "@/lib/supabase/types";

export function isCommissionerRole(role: UserRole | null | undefined) {
  return role === "commissioner";
}

export function isApprovedMember(
  profile: Pick<Profile, "role" | "team_id"> | null,
) {
  if (!profile) return false;
  return Boolean(profile.team_id) || isCommissionerRole(profile.role);
}

export function canManageClaims(profile: Pick<Profile, "role"> | null) {
  return isCommissionerRole(profile?.role);
}

export function canEditOwnTeamOnly(profile: Pick<Profile, "role"> | null) {
  return profile?.role === "owner";
}

/** Server-side permission map from the build brief. */
export const phase2Permissions = {
  viewLeague: (profile: Pick<Profile, "role" | "team_id"> | null) =>
    isApprovedMember(profile),
  submitTeamClaim: (profile: Pick<Profile, "role" | "team_id"> | null) =>
    Boolean(profile) && !profile?.team_id,
  approveTeamClaim: (profile: Pick<Profile, "role"> | null) =>
    canManageClaims(profile),
  unlinkTeam: (profile: Pick<Profile, "role"> | null) =>
    canManageClaims(profile),
} as const;

export function canRunManualSync(profile: Pick<Profile, "role"> | null) {
  return isCommissionerRole(profile?.role);
}

export function canEditLeagueSettings(profile: Pick<Profile, "role"> | null) {
  return isCommissionerRole(profile?.role);
}

export function canEditContracts(profile: Pick<Profile, "role"> | null) {
  return isCommissionerRole(profile?.role);
}

export function canEditRookieScale(profile: Pick<Profile, "role"> | null) {
  return isCommissionerRole(profile?.role);
}

export function canImportContracts(profile: Pick<Profile, "role"> | null) {
  return isCommissionerRole(profile?.role);
}

export function canUploadAav(profile: Pick<Profile, "role"> | null) {
  return isCommissionerRole(profile?.role);
}

export function canViewAuditLog(
  profile: Pick<Profile, "role" | "team_id"> | null,
) {
  return isApprovedMember(profile);
}

export function canUseTradeTool(
  profile: Pick<Profile, "role" | "team_id"> | null,
) {
  return isApprovedMember(profile);
}

/** Owners may submit only when their team is in the scenario; commissioner always. */
export function canSubmitTradeForReview(
  profile: Pick<Profile, "role" | "team_id"> | null,
  teamIds: readonly string[],
) {
  if (!profile || !isApprovedMember(profile)) return false;
  if (isCommissionerRole(profile.role)) return true;
  return Boolean(profile.team_id && teamIds.includes(profile.team_id));
}

export function canReviewTrades(profile: Pick<Profile, "role"> | null) {
  return isCommissionerRole(profile?.role);
}

/** Owners edit own team only; commissioner any team. */
export function canEditExpiringDecisions(
  profile: Pick<Profile, "role" | "team_id"> | null,
  teamId: string,
) {
  if (!profile || !isApprovedMember(profile)) return false;
  if (isCommissionerRole(profile.role)) return true;
  return profile.team_id === teamId;
}

export function canStartNewLeagueYear(profile: Pick<Profile, "role"> | null) {
  return isCommissionerRole(profile?.role);
}

export function canRunAugust15Processing(profile: Pick<Profile, "role"> | null) {
  return isCommissionerRole(profile?.role);
}
