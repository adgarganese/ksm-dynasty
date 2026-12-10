"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ShieldCheck } from "lucide-react";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { primaryNav } from "@/lib/nav";
import type { UserRole } from "@/lib/supabase/types";

type AppSidebarProps = {
  userLabel?: string | null;
  role?: UserRole | null;
  isApproved?: boolean;
};

export function AppSidebar({
  userLabel = null,
  role = null,
  isApproved = false,
}: AppSidebarProps) {
  const pathname = usePathname();
  const navItems = isApproved ? primaryNav : [];

  return (
    <aside className="border-sidebar-border bg-sidebar text-sidebar-foreground hidden w-60 shrink-0 flex-col border-r md:flex">
      <div className="border-sidebar-border flex h-14 items-center gap-2 border-b px-4">
        <div className="bg-primary size-2.5 rounded-sm" aria-hidden="true" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight">
            Kon Su Ming
          </p>
          <p className="text-muted-foreground truncate text-xs">Dynasty Cap</p>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1 p-3" aria-label="Main">
        {navItems.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
              )}
              aria-current={active ? "page" : undefined}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{item.title}</span>
            </Link>
          );
        })}

        {isApproved ? (
          <Link
            href="/rules"
            className={cn(
              "mt-2 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
              pathname.startsWith("/rules")
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
            )}
            aria-current={pathname.startsWith("/rules") ? "page" : undefined}
          >
            <BookOpen className="size-4 shrink-0" aria-hidden="true" />
            <span>League rules</span>
          </Link>
        ) : null}

        {role === "commissioner" ? (
          <Link
            href="/commissioner/claims"
            className={cn(
              "mt-1 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
              pathname.startsWith("/commissioner/claims")
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
            )}
            aria-current={
              pathname.startsWith("/commissioner/claims") ? "page" : undefined
            }
          >
            <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
            <span>Team claims</span>
          </Link>
        ) : null}
      </nav>

      <div className="border-sidebar-border space-y-3 border-t px-3 py-3">
        {userLabel ? (
          <div className="space-y-1 px-1">
            <p className="truncate text-xs font-medium">{userLabel}</p>
            {role ? (
              <Badge variant="secondary" className="capitalize">
                {role}
              </Badge>
            ) : null}
          </div>
        ) : null}
        <div className="flex items-center justify-between">
          <ThemeToggle />
          <SignOutButton />
        </div>
      </div>
    </aside>
  );
}
