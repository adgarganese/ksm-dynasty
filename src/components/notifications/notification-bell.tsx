"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Bell } from "lucide-react";

import {
  listMyNotifications,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/notifications";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { Notification } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

function relativeTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function refresh() {
    startTransition(async () => {
      const result = await listMyNotifications(40);
      if (result.error) {
        setError(result.error);
        return;
      }
      setError(null);
      setItems(result.notifications);
      setUnreadCount(result.unreadCount);
    });
  }

  useEffect(() => {
    refresh();
    const id = window.setInterval(refresh, 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (open) refresh();
  }, [open]);

  function onOpenChange(next: boolean) {
    setOpen(next);
  }

  function markOne(id: string) {
    startTransition(async () => {
      await markNotificationReadAction(id);
      setItems((prev) =>
        prev.map((n) =>
          n.id === id ? { ...n, read_at: n.read_at ?? new Date().toISOString() } : n,
        ),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    });
  }

  function markAll() {
    startTransition(async () => {
      await markAllNotificationsReadAction();
      const now = new Date().toISOString();
      setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? now })));
      setUnreadCount(0);
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={
            unreadCount > 0
              ? `Notifications, ${unreadCount} unread`
              : "Notifications"
          }
        >
          <Bell className="size-4" aria-hidden="true" />
          {unreadCount > 0 ? (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 h-5 min-w-5 justify-center px-1 text-[10px] tabular-nums"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </Badge>
          ) : null}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Notifications</SheetTitle>
          <SheetDescription>
            Cap alerts, trade reviews, and expiring-contract updates.
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4 flex items-center justify-between gap-2 px-1">
          <p className="text-muted-foreground text-xs tabular-nums">
            {unreadCount} unread
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pending || unreadCount === 0}
            onClick={markAll}
          >
            Mark all read
          </Button>
        </div>
        <div className="mt-3 flex max-h-[calc(100vh-10rem)] flex-col gap-2 overflow-y-auto pr-1">
          {error ? (
            <p className="text-destructive text-sm">{error}</p>
          ) : null}
          {!error && items.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No notifications yet.
            </p>
          ) : null}
          {items.map((item) => {
            const unread = !item.read_at;
            const content = (
              <div
                className={cn(
                  "border-border rounded-lg border p-3 transition-colors",
                  unread ? "bg-primary/5 border-primary/30" : "bg-card",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium leading-snug">
                    {item.title}
                  </p>
                  <span className="text-muted-foreground shrink-0 text-[11px] tabular-nums">
                    {relativeTime(item.created_at)}
                  </span>
                </div>
                {item.body ? (
                  <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                    {item.body}
                  </p>
                ) : null}
              </div>
            );

            if (item.href) {
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => {
                    if (unread) markOne(item.id);
                    setOpen(false);
                  }}
                  className="block rounded-lg focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none"
                >
                  {content}
                </Link>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                className="block w-full rounded-lg text-left focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none"
                onClick={() => {
                  if (unread) markOne(item.id);
                }}
              >
                {content}
              </button>
            );
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
}
