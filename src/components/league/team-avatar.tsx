import { sleeperAvatarUrl } from "@/lib/league/labels";
import { cn } from "@/lib/utils";

export function TeamAvatar({
  name,
  avatar,
  size = "md",
  className,
}: {
  name: string;
  avatar?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const url = sleeperAvatarUrl(avatar);
  const dim =
    size === "sm" ? "size-7 text-[10px]" : size === "lg" ? "size-12 text-sm" : "size-9 text-xs";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote Sleeper CDN; domains vary
      <img
        src={url}
        alt=""
        className={cn("rounded-full object-cover", dim, className)}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn(
        "bg-primary/15 text-primary inline-flex items-center justify-center rounded-full font-semibold",
        dim,
        className,
      )}
    >
      {initials || "?"}
    </span>
  );
}
