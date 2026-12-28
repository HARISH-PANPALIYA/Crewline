"use client";

import {
  Activity,
  Calendar,
  FolderTree,
  Scale,
  ShieldCheck,
  Sliders,
  Users,
} from "lucide-react";
import { RoleShell } from "@/components/AppShell";

const navItems = [
  { href: "/admin", label: "Operations", icon: <Activity className="h-4 w-4" /> },
  { href: "/admin/verifications", label: "Verifications", icon: <ShieldCheck className="h-4 w-4" /> },
  { href: "/admin/bookings", label: "Bookings", icon: <Calendar className="h-4 w-4" /> },
  { href: "/admin/users", label: "Users", icon: <Users className="h-4 w-4" /> },
  { href: "/admin/catalog", label: "Service Catalog", icon: <FolderTree className="h-4 w-4" /> },
  { href: "/admin/disputes", label: "Disputes & Reviews", icon: <Scale className="h-4 w-4" /> },
  { href: "/admin/audit", label: "Audit & Settings", icon: <Sliders className="h-4 w-4" /> },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell roleRequired="admin" workspaceLabel="Admin Console" navItems={navItems}>
      {children}
    </RoleShell>
  );
}
