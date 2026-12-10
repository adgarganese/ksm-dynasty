import { AlertTriangle, CheckCircle2, CircleAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  capStatusKind,
  capStatusLabel,
  type CapStatusKind,
} from "@/lib/league/cap-status";
import { cn } from "@/lib/utils";

const styles: Record<CapStatusKind, string> = {
  compliant:
    "border-transparent bg-cap-space/15 text-cap-space [a]:hover:bg-cap-space/20",
  near: "border-transparent bg-cap-near/15 text-cap-near [a]:hover:bg-cap-near/20",
  over: "border-transparent bg-cap-over/15 text-cap-over [a]:hover:bg-cap-over/20",
};

const icons: Record<CapStatusKind, typeof CheckCircle2> = {
  compliant: CheckCircle2,
  near: AlertTriangle,
  over: CircleAlert,
};

export function CapStatusBadge({
  overCap,
  capSpaceCents,
  className,
}: {
  overCap: boolean;
  capSpaceCents: number;
  className?: string;
}) {
  const kind = capStatusKind({ overCap, capSpaceCents });
  const Icon = icons[kind];
  const label = capStatusLabel(kind);
  return (
    <Badge
      className={cn(styles[kind], className)}
      variant="outline"
      aria-label={`Cap status: ${label}`}
    >
      <Icon aria-hidden data-icon="inline-start" />
      {label}
    </Badge>
  );
}
