import type { ReactNode } from "react";
import DashboardShell from "@/components/DashboardShell";

/**
 * The frame every `/dashboard/*` screen renders inside.
 *
 * The sidebar, the mobile nav strip and the ambient light are defined once here
 * instead of once per page, so a route added to `components/Sidebar.tsx` shows
 * up on every screen in this section.
 */
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
