/**
 * Next August 15 deadline (league timezone calendar date) as an ISO UTC
 * instant approximating local noon, for countdown display.
 */
export function nextExpiringDeadline(args: {
  now?: Date;
  month?: number;
  day?: number;
  timeZone?: string;
}): { deadline: Date; daysRemaining: number; isPastThisYear: boolean } {
  const now = args.now ?? new Date();
  const month = args.month ?? 8;
  const day = args.day ?? 15;
  const timeZone = args.timeZone ?? "America/New_York";

  const yearInTz = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
    }).format(now),
  );

  let year = yearInTz;
  let deadline = deadlineAtLocalNoon(year, month, day, timeZone);
  let isPastThisYear = false;

  if (deadline.getTime() < now.getTime()) {
    isPastThisYear = true;
    year = yearInTz + 1;
    deadline = deadlineAtLocalNoon(year, month, day, timeZone);
  }

  const ms = deadline.getTime() - now.getTime();
  const daysRemaining = Math.max(0, Math.ceil(ms / 86_400_000));

  return { deadline, daysRemaining, isPastThisYear };
}

function deadlineAtLocalNoon(
  year: number,
  month: number,
  day: number,
  timeZone: string,
): Date {
  // Approximate: build a UTC guess and adjust with timezone offset for that day.
  const guess = new Date(Date.UTC(year, month - 1, day, 16, 0, 0));
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(guess);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? "0");
  const localHour = get("hour") === 24 ? 0 : get("hour");
  // We want 12:00 local. Adjust by the difference from guess.
  const deltaHours = 12 - localHour;
  return new Date(guess.getTime() + deltaHours * 3_600_000);
}
