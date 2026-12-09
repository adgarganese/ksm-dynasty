import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";
import type { UserRole } from "@/lib/supabase/types";

type AppShellProps = {
  children: React.ReactNode;
  userLabel?: string | null;
  role?: UserRole | null;
  isApproved?: boolean;
};

export function AppShell({
  children,
  userLabel = null,
  role = null,
  isApproved = false,
}: AppShellProps) {
  return (
    <div className="bg-background flex min-h-full flex-1">
      <AppSidebar userLabel={userLabel} role={role} isApproved={isApproved} />
      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
        {children}
      </div>
      {isApproved ? <MobileTabBar /> : null}
    </div>
  );
}
