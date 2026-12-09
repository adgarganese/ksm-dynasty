import {
  ArrowLeftRight,
  LayoutDashboard,
  MoreHorizontal,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  description: string;
};

/** Primary destinations shown in the desktop sidebar and mobile tab bar. */
export const primaryNav: NavItem[] = [
  {
    title: "Dashboard",
    href: "/",
    icon: LayoutDashboard,
    description: "League cap table and alerts",
  },
  {
    title: "Teams",
    href: "/teams",
    icon: UsersRound,
    description: "Rosters, contracts, and outlook",
  },
  {
    title: "Players",
    href: "/players",
    icon: Users,
    description: "Search players and free agents",
  },
  {
    title: "Trades",
    href: "/trades",
    icon: ArrowLeftRight,
    description: "Trade planner and saved scenarios",
  },
  {
    title: "More",
    href: "/more",
    icon: MoreHorizontal,
    description: "Rules, settings, and commissioner tools",
  },
];
