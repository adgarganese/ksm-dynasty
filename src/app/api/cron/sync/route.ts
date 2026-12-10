import { NextResponse } from "next/server";

import { authorizeCronRequest } from "@/lib/sync/auth";
import { runLeagueSync } from "@/lib/sync/run";

/** Allow enough time for multi-leg transaction pulls on Hobby/Pro. */
export const maxDuration = 60;

async function handle(request: Request) {
  if (!authorizeCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await runLeagueSync({
    triggerSource: "cron",
    actorLabel: "cron",
    refreshPlayersIfStale: true,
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
