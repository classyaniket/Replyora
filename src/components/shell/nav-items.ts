import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Zap,
  GitBranch,
  Inbox,
  Users,
  BarChart3,
  Sparkles,
  Link2,
  FileText,
  MessageSquareText,
  Settings,
  ShieldCheck,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  match?: "exact" | "prefix";
  mobile?: boolean;
};

export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, match: "exact", mobile: true },
  { href: "/automations", label: "Automations", icon: Zap, match: "prefix", mobile: true },
  { href: "/flows", label: "Flow Builder", icon: GitBranch, match: "prefix", mobile: false },
  { href: "/inbox", label: "Inbox", icon: Inbox, match: "prefix", mobile: true },
  { href: "/audience", label: "Audience", icon: Users, match: "prefix", mobile: false },
  { href: "/analytics", label: "Analytics", icon: BarChart3, match: "prefix", mobile: true },
  { href: "/assistant", label: "AI Assistant", icon: Sparkles, match: "prefix" },
  { href: "/resources", label: "Resources", icon: Link2, match: "prefix", mobile: false },
  { href: "/forms", label: "Forms", icon: FileText, match: "prefix", mobile: false },
  { href: "/faq", label: "FAQ", icon: MessageSquareText, match: "prefix", mobile: false },
  { href: "/settings", label: "Settings", icon: Settings, match: "prefix", mobile: true },
];

export const secondaryNavItems: NavItem[] = [
  { href: "/settings/health", label: "System health", icon: ShieldCheck, match: "prefix" },
];
