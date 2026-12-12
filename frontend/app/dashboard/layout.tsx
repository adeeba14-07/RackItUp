import { redirect } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Every dashboard screen renders per request: the sidebar shows the signed-in
 * user and the proxy gates the route, so there is no static shell to prerender.
 */
export const instant = false;

import DashboardShell from "@/components/DashboardShell";
import { createClient } from "@/lib/supabase/server";

/**
 * The frame every `/dashboard/*` screen renders inside.
 *
 * The sidebar, the mobile nav strip and the ambient light are defined once here
 * instead of once per page, so a route added to `components/Sidebar.tsx` shows
 * up on every screen in this section. The signed-in user is read on the server,
 * so the sidebar shows the real account rather than a placeholder.
 */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The proxy already blocks this route; this is the belt to that braces.
  if (!user) redirect("/login");

  const metadata = user.user_metadata ?? {};
  const fullName =
    (typeof metadata.full_name === "string" && metadata.full_name.trim()) ||
    (typeof metadata.name === "string" && metadata.name.trim()) ||
    "";

  return (
    <DashboardShell userName={fullName || user.email || "Signed in"} userEmail={user.email ?? ""}>
      {children}
    </DashboardShell>
  );
}
