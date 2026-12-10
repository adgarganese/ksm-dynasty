import { cn } from "@/lib/utils";

type StickyTableProps = {
  children: React.ReactNode;
  className?: string;
  /** Accessible name for the scroll region */
  label: string;
};

/**
 * Horizontal-scroll table with sticky first column (preferred over card walls).
 */
export function StickyTable({ children, className, label }: StickyTableProps) {
  return (
    <div
      className={cn(
        "border-border relative w-full overflow-x-auto rounded-xl border",
        className,
      )}
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  );
}

export function StickyTh({
  children,
  className,
  sticky = false,
}: {
  children: React.ReactNode;
  className?: string;
  sticky?: boolean;
}) {
  return (
    <th
      scope="col"
      className={cn(
        "bg-muted/80 text-muted-foreground border-border border-b px-3 py-2.5 text-xs font-semibold tracking-wide uppercase",
        sticky &&
          "bg-muted sticky left-0 z-10 border-r shadow-[2px_0_0_0_var(--border)]",
        className,
      )}
    >
      {children}
    </th>
  );
}

export function StickyTd({
  children,
  className,
  sticky = false,
}: {
  children: React.ReactNode;
  className?: string;
  sticky?: boolean;
}) {
  return (
    <td
      className={cn(
        "border-border border-b px-3 py-2.5 align-middle",
        sticky &&
          "bg-card sticky left-0 z-[1] border-r shadow-[2px_0_0_0_var(--border)]",
        className,
      )}
    >
      {children}
    </td>
  );
}
