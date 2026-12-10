"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { writeAuditLog } from "@/lib/audit/write";
import {
  canEditExpiringDecisions,
  isCommissionerRole,
} from "@/lib/auth/permissions";
import { requireApprovedMember } from "@/lib/auth/require-member";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ExpiringChoice } from "@/lib/supabase/types";

export type ExpiringActionState = {
  error?: string;
  success?: string;
};

const choiceSchema = z.object({
  contractId: z.string().uuid(),
  choice: z.enum(["resign", "release", "pending"]),
  season: z.coerce.number().int().min(2000).max(2100),
});

const prioritiesSchema = z.object({
  season: z.coerce.number().int().min(2000).max(2100),
  teamId: z.string().uuid(),
  orderedContractIds: z.array(z.string().uuid()).min(1).max(40),
});

function revalidateExpiringPaths() {
  revalidatePath("/expiring");
  revalidatePath("/");
  revalidatePath("/more");
  revalidatePath("/commissioner/august-15");
  revalidatePath("/commissioner/league-year");
}

async function loadContractTeam(contractId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("contracts")
    .select("id, team_id, status, player_id")
    .eq("id", contractId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateExpiringChoiceAction(
  _prev: ExpiringActionState,
  formData: FormData,
): Promise<ExpiringActionState> {
  const auth = await requireApprovedMember();
  if ("error" in auth) return { error: auth.error };

  const parsed = choiceSchema.safeParse({
    contractId: formData.get("contract_id"),
    choice: formData.get("choice"),
    season: formData.get("season"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid choice." };
  }

  let contract;
  try {
    contract = await loadContractTeam(parsed.data.contractId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Lookup failed." };
  }
  if (!contract) return { error: "Contract not found." };
  if (contract.status !== "pending_expiring") {
    return { error: "That contract is not pending an expiring decision." };
  }
  if (!canEditExpiringDecisions(auth.profile, contract.team_id)) {
    return { error: "You can only edit your own team's expiring contracts." };
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const choice = parsed.data.choice as ExpiringChoice;

  const { data: existing } = await admin
    .from("expiring_decisions")
    .select("*")
    .eq("contract_id", parsed.data.contractId)
    .eq("season", parsed.data.season)
    .maybeSingle();

  const payload = {
    contract_id: parsed.data.contractId,
    season: parsed.data.season,
    choice,
    decided_by: auth.profile.id,
    decided_at: nowIso,
    priority: existing?.priority ?? null,
  };

  const { data: updated, error } = await admin
    .from("expiring_decisions")
    .upsert(payload, { onConflict: "contract_id,season" })
    .select("*")
    .single();
  if (error || !updated) {
    return { error: error?.message ?? "Failed to save choice." };
  }

  if (isCommissionerRole(auth.profile.role)) {
    await writeAuditLog({
      actor: auth.profile,
      action: "expiring_choice_updated",
      entityType: "expiring_decision",
      entityId: updated.id,
      beforeValue: existing,
      afterValue: updated,
      reason: `Set choice to ${choice}`,
    });
  }

  revalidateExpiringPaths();
  return {
    success:
      choice === "release"
        ? "Marked release. Remember to drop the player in Sleeper."
        : choice === "resign"
          ? "Marked re-sign at AAV."
          : "Choice cleared to pending.",
  };
}

export async function updateExpiringPrioritiesAction(
  _prev: ExpiringActionState,
  formData: FormData,
): Promise<ExpiringActionState> {
  const auth = await requireApprovedMember();
  if ("error" in auth) return { error: auth.error };

  let ordered: unknown;
  try {
    ordered = JSON.parse(String(formData.get("ordered_contract_ids") ?? "[]"));
  } catch {
    return { error: "Invalid priority payload." };
  }

  const parsed = prioritiesSchema.safeParse({
    season: formData.get("season"),
    teamId: formData.get("team_id"),
    orderedContractIds: ordered,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid priorities." };
  }

  if (!canEditExpiringDecisions(auth.profile, parsed.data.teamId)) {
    return { error: "You can only reorder your own team's expiring contracts." };
  }

  const admin = createAdminClient();
  const { data: contracts } = await admin
    .from("contracts")
    .select("id, team_id, status")
    .in("id", parsed.data.orderedContractIds);

  const rows = contracts ?? [];
  if (rows.length !== parsed.data.orderedContractIds.length) {
    return { error: "One or more contracts were not found." };
  }
  for (const row of rows) {
    if (row.team_id !== parsed.data.teamId) {
      return { error: "All contracts must belong to the same team." };
    }
    if (row.status !== "pending_expiring") {
      return { error: "Only pending expiring contracts can be prioritized." };
    }
  }

  const nowIso = new Date().toISOString();
  for (let i = 0; i < parsed.data.orderedContractIds.length; i += 1) {
    const contractId = parsed.data.orderedContractIds[i]!;
    const { data: existing } = await admin
      .from("expiring_decisions")
      .select("*")
      .eq("contract_id", contractId)
      .eq("season", parsed.data.season)
      .maybeSingle();

    const { error } = await admin.from("expiring_decisions").upsert(
      {
        contract_id: contractId,
        season: parsed.data.season,
        choice: existing?.choice ?? "resign",
        priority: i + 1,
        decided_by: existing?.decided_by ?? auth.profile.id,
        decided_at: existing?.decided_at ?? nowIso,
      },
      { onConflict: "contract_id,season" },
    );
    if (error) return { error: error.message };
  }

  if (isCommissionerRole(auth.profile.role)) {
    await writeAuditLog({
      actor: auth.profile,
      action: "expiring_priorities_updated",
      entityType: "team",
      entityId: parsed.data.teamId,
      afterValue: { ordered: parsed.data.orderedContractIds },
      reason: "Updated expiring priority order",
    });
  }

  revalidateExpiringPaths();
  return { success: "Priority order saved." };
}
