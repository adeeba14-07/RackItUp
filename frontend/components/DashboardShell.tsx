"use client";

import type { ReactNode } from "react";
import { MobileNav, Sidebar } from "@/components/Sidebar";

/** Sidebar, mobile strip and ambient light — the frame every dashboard screen sits in. */
export default function DashboardShell({
  children,
  userName,
  userEmail,
}: {
  children: ReactNode;
  userName: string;
  userEmail: string;
}) {
  return (
    <div data-print="root" className="flex min-h-screen bg-[#05070c] text-slate-100">
      <Sidebar userName={userName} userEmail={userEmail} />

      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Ambient light so the command centre isn't a flat black sheet */}
        <div
          aria-hidden
          data-print="hide"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute -top-40 left-1/4 size-[520px] rounded-full bg-cyan-500/10 blur-[160px]" />
          <div className="absolute -right-32 bottom-0 size-[420px] rounded-full bg-sky-600/10 blur-[150px]" />
        </div>

        <MobileNav userName={userName} userEmail={userEmail} />
        {children}
      </div>
    </div>
  );
}
