"use client";

import { Bell, Calendar, Compass, Scale, Settings } from "lucide-react";
import { RoleShell } from "@/components/AppShell";

const navItems = [
  { href: "/customer", label: "Overview", icon: <Compass className="h-4 w-4" /> },
  { href: "/customer/bookings", label: "My Bookings", icon: <Calendar className="h-4 w-4" /> },
  { href: "/customer/disputes", label: "Disputes", icon: <Scale className="h-4 w-4" /> },
  { href: "/customer/notifications", label: "Notifications", icon: <Bell className="h-4 w-4" /> },
  { href: "/customer/settings", label: "Account & Sessions", icon: <Settings className="h-4 w-4" /> },
];

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell roleRequired="customer" workspaceLabel="Customer Workspace" navItems={navItems}>
      {children}
    </RoleShell>
  );
}
