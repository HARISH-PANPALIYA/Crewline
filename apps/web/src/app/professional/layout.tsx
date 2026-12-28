"use client";

import {
  Bell,
  Briefcase,
  MapPin,
  MessageSquareText,
  Settings,
  ShieldCheck,
  User,
  Wallet,
} from "lucide-react";
import { RoleShell } from "@/components/AppShell";

const navItems = [
  { href: "/professional", label: "Jobs & Requests", icon: <Briefcase className="h-4 w-4" /> },
  { href: "/professional/profile", label: "Profile & Services", icon: <User className="h-4 w-4" /> },
  { href: "/professional/coverage", label: "Areas & Schedule", icon: <MapPin className="h-4 w-4" /> },
  { href: "/professional/verification", label: "Verification", icon: <ShieldCheck className="h-4 w-4" /> },
  { href: "/professional/reviews", label: "Reviews", icon: <MessageSquareText className="h-4 w-4" /> },
  { href: "/professional/earnings", label: "Earnings & Billing", icon: <Wallet className="h-4 w-4" /> },
  { href: "/professional/notifications", label: "Notifications", icon: <Bell className="h-4 w-4" /> },
  { href: "/professional/settings", label: "Account & Sessions", icon: <Settings className="h-4 w-4" /> },
];

export default function ProfessionalLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell
      roleRequired="professional"
      workspaceLabel="Professional Console"
      navItems={navItems}
    >
      {children}
    </RoleShell>
  );
}
