import { getLastSuccessfulSync } from "@/lib/sync/last-synced";

export async function LastSyncedLabel() {
  const info = await getLastSuccessfulSync();
  return (
    <span className="text-muted-foreground hidden text-xs sm:inline">
      {info.relativeLabel}
    </span>
  );
}
