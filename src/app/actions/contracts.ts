"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { writeAuditLog } from "@/lib/audit/write";
import { requireCommissioner } from "@/lib/auth/require-commissioner";
import type { AcquisitionType, ContractStatus, Json } from "@/lib/supabase/types";
import { recomputeViolationsForCurrentSeason } from "@/lib/sync/violations";

export type ContractActionState = {
  error?: string;
  success?: string;
};

const acquisitionSchema = z.enum([
  "rookie_draft",
  "free_agent",
  "aav_resign",
  "initial_import",
  "commissioner_adjustment",
]);

const statusSchema = z.enum([
  "active",
  "released",
  "expired",
  "pending_expiring",
]);

const upsertSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  player_id: z.string().trim().min(1),
  team_id: z.string().uuid(),
  salary_dollars: z.coerce.number().min(0).max(10_000),
  first_season: z.coerce.number().int().min(2000).max(2100),
  last_season: z.coerce.number().int().min(2000).max(2100),
  acquisition_type: acquisitionSchema,
  status: statusSchema,
  on_ir: z.enum(["on", "off"]).optional(),
  notes: z.string().trim().max(1000).optional(),
  reason: z.string().trim().min(1).max(500),
});

function revalidateContractPaths() {
  revalidatePath("/commissioner/contracts");
  revalidatePath("/commissioner/violations");
  revalidatePath("/more");
  revalidatePath("/teams");
  revalidatePath("/");
}

async function afterCapChangingWrite() {
  try {
    await recomputeViolationsForCurrentSeason();
  } catch (err) {
    console.error(
      "[violations] recompute after commissioner edit failed",
      err instanceof Error ? err.message : err,
    );
  }
  revalidateContractPaths();
}

export async function upsertContractAction(
  _prev: ContractActionState,
  formData: FormData,
): Promise<ContractActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };

  const parsed = upsertSchema.safeParse({
    id: formData.get("id") || undefined,
    player_id: formData.get("player_id"),
    team_id: formData.get("team_id"),
    salary_dollars: formData.get("salary_dollars"),
    first_season: formData.get("first_season"),
    last_season: formData.get("last_season"),
    acquisition_type: formData.get("acquisition_type"),
    status: formData.get("status"),
    on_ir: formData.get("on_ir") ? "on" : "off",
    notes: formData.get("notes") || undefined,
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid contract." };
  }

  const data = parsed.data;
  if (data.last_season < data.first_season) {
    return { error: "Last season must be on or after first season." };
  }

  const payload = {
    player_id: data.player_id,
    team_id: data.team_id,
    salary_cents: Math.round(data.salary_dollars * 100),
    first_season: data.first_season,
    last_season: data.last_season,
    acquisition_type: data.acquisition_type as AcquisitionType,
    status: data.status as ContractStatus,
    on_ir: data.on_ir === "on",
    notes: data.notes || null,
    ended_at:
      data.status === "active" || data.status === "pending_expiring"
        ? null
        : new Date().toISOString(),
  };

  if (data.id) {
    const { data: before, error: readError } = await auth.supabase
      .from("contracts")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (readError) return { error: readError.message };
    if (!before) return { error: "Contract not found." };

    const { data: after, error } = await auth.supabase
      .from("contracts")
      .update(payload)
      .eq("id", data.id)
      .select("*")
      .single();
    if (error || !after) {
      return { error: error?.message ?? "Failed to update contract." };
    }

    await writeAuditLog({
      actor: auth.profile,
      action: "update_contract",
      entityType: "contract",
      entityId: after.id,
      beforeValue: before as unknown as Json,
      afterValue: after as unknown as Json,
      reason: data.reason,
    });

    await afterCapChangingWrite();
    return { success: "Contract updated." };
  }

  const { data: created, error } = await auth.supabase
    .from("contracts")
    .insert({
      ...payload,
      acquisition_type: payload.acquisition_type,
    })
    .select("*")
    .single();

  if (error || !created) {
    return { error: error?.message ?? "Failed to create contract." };
  }

  await writeAuditLog({
    actor: auth.profile,
    action: "create_contract",
    entityType: "contract",
    entityId: created.id,
    beforeValue: null,
    afterValue: created as unknown as Json,
    reason: data.reason,
  });

  await afterCapChangingWrite();
  return { success: "Contract created." };
}

export async function endContractAction(
  _prev: ContractActionState,
  formData: FormData,
): Promise<ContractActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };

  const id = z.string().uuid().safeParse(formData.get("id"));
  const reason = z.string().trim().min(1).max(500).safeParse(formData.get("reason"));
  if (!id.success) return { error: "Missing contract id." };
  if (!reason.success) return { error: "Add a note for the audit log." };

  const { data: before, error: readError } = await auth.supabase
    .from("contracts")
    .select("*")
    .eq("id", id.data)
    .maybeSingle();
  if (readError) return { error: readError.message };
  if (!before) return { error: "Contract not found." };

  const { data: after, error } = await auth.supabase
    .from("contracts")
    .update({
      status: "released",
      ended_at: new Date().toISOString(),
    })
    .eq("id", id.data)
    .select("*")
    .single();
  if (error || !after) {
    return { error: error?.message ?? "Failed to end contract." };
  }

  await writeAuditLog({
    actor: auth.profile,
    action: "end_contract",
    entityType: "contract",
    entityId: after.id,
    beforeValue: before as unknown as Json,
    afterValue: after as unknown as Json,
    reason: reason.data,
  });

  await afterCapChangingWrite();
  return { success: "Contract ended (released)." };
}

const deadCapSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  team_id: z.string().uuid(),
  season: z.coerce.number().int().min(2000).max(2100),
  amount_dollars: z.coerce.number().min(0).max(10_000),
  player_id: z.string().trim().optional(),
  reason: z.string().trim().min(1).max(500),
  note: z.string().trim().max(500).optional(),
});

export async function upsertDeadCapAction(
  _prev: ContractActionState,
  formData: FormData,
): Promise<ContractActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };

  const parsed = deadCapSchema.safeParse({
    id: formData.get("id") || undefined,
    team_id: formData.get("team_id"),
    season: formData.get("season"),
    amount_dollars: formData.get("amount_dollars"),
    player_id: formData.get("player_id") || undefined,
    reason: formData.get("reason"),
    note: formData.get("note") || undefined,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid dead cap." };
  }

  const data = parsed.data;
  const payload = {
    team_id: data.team_id,
    season: data.season,
    amount_cents: Math.round(data.amount_dollars * 100),
    player_id: data.player_id || null,
    reason: data.note || data.reason,
    created_by: auth.profile.id,
  };

  if (data.id) {
    const { data: before } = await auth.supabase
      .from("dead_cap")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    const { data: after, error } = await auth.supabase
      .from("dead_cap")
      .update(payload)
      .eq("id", data.id)
      .select("*")
      .single();
    if (error || !after) {
      return { error: error?.message ?? "Failed to update dead cap." };
    }
    await writeAuditLog({
      actor: auth.profile,
      action: "update_dead_cap",
      entityType: "dead_cap",
      entityId: after.id,
      beforeValue: (before ?? null) as unknown as Json,
      afterValue: after as unknown as Json,
      reason: data.reason,
    });
    await afterCapChangingWrite();
    return { success: "Dead cap updated." };
  }

  const { data: created, error } = await auth.supabase
    .from("dead_cap")
    .insert(payload)
    .select("*")
    .single();
  if (error || !created) {
    return { error: error?.message ?? "Failed to add dead cap." };
  }
  await writeAuditLog({
    actor: auth.profile,
    action: "create_dead_cap",
    entityType: "dead_cap",
    entityId: created.id,
    beforeValue: null,
    afterValue: created as unknown as Json,
    reason: data.reason,
  });
  await afterCapChangingWrite();
  return { success: "Dead cap added." };
}

export async function deleteDeadCapAction(
  _prev: ContractActionState,
  formData: FormData,
): Promise<ContractActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };

  const id = z.string().uuid().safeParse(formData.get("id"));
  const reason = z.string().trim().min(1).max(500).safeParse(formData.get("reason"));
  if (!id.success) return { error: "Missing dead cap id." };
  if (!reason.success) return { error: "Add a note for the audit log." };

  const { data: before } = await auth.supabase
    .from("dead_cap")
    .select("*")
    .eq("id", id.data)
    .maybeSingle();

  const { error } = await auth.supabase
    .from("dead_cap")
    .delete()
    .eq("id", id.data);
  if (error) return { error: error.message };

  await writeAuditLog({
    actor: auth.profile,
    action: "delete_dead_cap",
    entityType: "dead_cap",
    entityId: id.data,
    beforeValue: (before ?? null) as unknown as Json,
    afterValue: null,
    reason: reason.data,
  });

  await afterCapChangingWrite();
  return { success: "Dead cap removed." };
}

export async function searchPlayersAction(query: string) {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error, players: [] };

  const q = query.trim().replace(/[%_,]/g, "");
  if (q.length < 2) return { players: [] };
  const compact = q.replace(/\s+/g, "");

  const { data, error } = await auth.supabase
    .from("players")
    .select("id, full_name, position, nfl_team")
    .or(`full_name.ilike.%${q}%,search_name.ilike.%${compact}%`)
    .order("full_name")
    .limit(20);

  if (error) return { error: error.message, players: [] };
  return { players: data ?? [] };
}
