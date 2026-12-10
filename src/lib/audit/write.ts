import type { Json, Profile } from "@/lib/supabase/types";
import { createClient } from "@/lib/supabase/server";

export type AuditWriteInput = {
  actor: Pick<Profile, "id" | "email" | "display_name"> | null;
  actorLabel?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  beforeValue?: Json | null;
  afterValue?: Json | null;
  reason?: string | null;
};

/** Insert one audit_log row (commissioner RLS insert). */
export async function writeAuditLog(input: AuditWriteInput) {
  const supabase = await createClient();
  const { error } = await supabase.from("audit_log").insert({
    actor_id: input.actor?.id ?? null,
    actor_label:
      input.actorLabel ??
      input.actor?.display_name ??
      input.actor?.email ??
      null,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId ?? null,
    before_value: input.beforeValue ?? null,
    after_value: input.afterValue ?? null,
    reason: input.reason ?? null,
  });
  if (error) {
    throw new Error(`Audit log failed: ${error.message}`);
  }
}
