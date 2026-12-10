import { formatDollarsFromCents, formatSignedDollarsFromCents } from "@/lib/format";
import { cn } from "@/lib/utils";

type MoneyProps = {
  cents: number;
  signed?: boolean;
  className?: string;
  tone?: "default" | "space" | "near" | "over" | "muted";
};

const toneClass: Record<NonNullable<MoneyProps["tone"]>, string> = {
  default: "text-foreground",
  space: "text-cap-space",
  near: "text-cap-near",
  over: "text-cap-over",
  muted: "text-muted-foreground",
};

export function Money({
  cents,
  signed = false,
  className,
  tone = "default",
}: MoneyProps) {
  return (
    <span
      data-money
      className={cn("tabular-nums font-medium", toneClass[tone], className)}
    >
      {signed
        ? formatSignedDollarsFromCents(cents)
        : formatDollarsFromCents(cents)}
    </span>
  );
}
