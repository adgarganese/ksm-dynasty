"use client";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { ThemeToggle } from "@/components/theme-toggle";

type AppHeaderProps = {
  title: string;
  description?: string;
  showSignOut?: boolean;
  showNotifications?: boolean;
  /** e.g. "Synced 12 minutes ago" from LastSyncedLabel */
  trailing?: React.ReactNode;
};

export function AppHeader({
  title,
  description,
  showSignOut = true,
  showNotifications = true,
  trailing,
}: AppHeaderProps) {
  return (
    <header className="border-border bg-background/95 supports-backdrop-filter:bg-background/80 sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b px-4 backdrop-blur md:px-6">
      <div className="min-w-0">
        <h1 className="truncate text-base font-semibold tracking-tight md:text-lg">
          {title}
        </h1>
        {description ? (
          <p className="text-muted-foreground truncate text-xs md:text-sm">
            {description}
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        {trailing}
        {showNotifications ? <NotificationBell /> : null}
        <div className="flex items-center gap-1 md:hidden">
          <ThemeToggle />
          {showSignOut ? <SignOutButton /> : null}
        </div>
      </div>
    </header>
  );
}
