import { NextResponse } from "next/server";

import { authorizeCronRequest } from "@/lib/sync/auth";
import { runPlayerDatabaseSync } from "@/lib/sync/run";

export const maxDuration = 60;

async function handle(request: Request) {
  if (!authorizeCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Vercel Hobby cron hits this once per day for the large player DB.
  const result = await runPlayerDatabaseSync({
    triggerSource: "vercel_cron",
    actorLabel: "vercel_cron",
  });

  const status = result.status === "failed" ? 500 : 200;
  return NextResponse.json(result, { status });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
