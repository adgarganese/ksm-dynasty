"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { writeAuditLog } from "@/lib/audit/write";
import { requireCommissioner } from "@/lib/auth/require-commissioner";
import type { Json } from "@/lib/supabase/types";

export type RookieScaleActionState = {
  error?: string;
  success?: string;
};

const rowSchema = z.object({
  id: z.string().uuid(),
  salary_dollars: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v == null || (Number.isFinite(v) && v >= 0), {
      message: "Salaries must be blank or a non-negative number.",
    }),
});

export async function updateRookieScaleAction(
  _prev: RookieScaleActionState,
  formData: FormData,
): Promise<RookieScaleActionState> {
  const auth = await requireCommissioner();
  if ("error" in auth) return { error: auth.error };

  const reason = z
    .string()
    .trim()
    .min(1, "Add a short note for the audit log.")
    .max(500)
    .safeParse(formData.get("reason"));
  if (!reason.success) {
    return { error: reason.error.issues[0]?.message ?? "Note required." };
  }

  const ids = formData.getAll("id").map(String);
  const salaries = formData.getAll("salary_dollars").map(String);
  if (ids.length === 0 || ids.length !== salaries.length) {
    return { error: "Rookie scale form was incomplete." };
  }

  const { data: beforeRows, error: readError } = await auth.supabase
    .from("rookie_scale")
    .select("*")
    .order("round", { ascending: true })
    .order("pick_in_round", { ascending: true, nullsFirst: false });

  if (readError) return { error: readError.message };

  const updates: Array<{ id: string; salary_cents: number | null }> = [];
  for (let i = 0; i < ids.length; i += 1) {
    const parsed = rowSchema.safeParse({
      id: ids[i],
      salary_dollars: salaries[i],
    });
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message ?? "Invalid rookie scale row.",
      };
    }
    updates.push({
      id: parsed.data.id,
      salary_cents:
        parsed.data.salary_dollars == null
          ? null
          : Math.round(parsed.data.salary_dollars * 100),
    });
  }

  for (const update of updates) {
    const { error } = await auth.supabase
      .from("rookie_scale")
      .update({ salary_cents: update.salary_cents })
      .eq("id", update.id);
    if (error) return { error: error.message };
  }

  const { data: afterRows } = await auth.supabase
    .from("rookie_scale")
    .select("*")
    .order("round", { ascending: true })
    .order("pick_in_round", { ascending: true, nullsFirst: false });

  await writeAuditLog({
    actor: auth.profile,
    action: "update_rookie_scale",
    entityType: "rookie_scale",
    entityId: null,
    beforeValue: (beforeRows ?? null) as unknown as Json,
    afterValue: (afterRows ?? null) as unknown as Json,
    reason: reason.data,
  });

  revalidatePath("/commissioner/rookie-scale");
  revalidatePath("/more");

  const unset = (afterRows ?? []).filter((r) => r.salary_cents == null).length;
  return {
    success:
      unset > 0
        ? `Rookie scale saved. ${unset} slot(s) still unset.`
        : "Rookie scale saved. All slots have salaries.",
  };
}
