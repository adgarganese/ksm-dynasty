import type { AcquisitionType, ContractStatus } from "@/lib/supabase/types";

export function acquisitionLabel(type: AcquisitionType): string {
  switch (type) {
    case "rookie_draft":
      return "Rookie draft";
    case "free_agent":
      return "Free agent";
    case "aav_resign":
      return "AAV re-sign";
    case "initial_import":
      return "Initial import";
    case "commissioner_adjustment":
      return "Commissioner";
    default:
      return type;
  }
}

export function contractStatusLabel(status: ContractStatus): string {
  switch (status) {
    case "active":
      return "Active";
    case "pending_expiring":
      return "Expiring";
    case "released":
      return "Released";
    case "expired":
      return "Expired";
    default:
      return status;
  }
}

export function transactionTypeLabel(type: string | null): string {
  switch (type) {
    case "free_agent":
      return "Free agent";
    case "waiver":
      return "Waiver";
    case "trade":
      return "Trade";
    case "commissioner":
      return "Commissioner";
    default:
      return type ?? "Unknown";
  }
}

export function sleeperAvatarUrl(
  avatar: string | null | undefined,
  size: "thumb" | "full" = "thumb",
): string | null {
  if (!avatar) return null;
  if (avatar.startsWith("http")) return avatar;
  const folder = size === "thumb" ? "avatars/thumbs" : "avatars";
  return `https://sleepercdn.com/${folder}/${avatar}`;
}
