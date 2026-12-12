"use client";

import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export default function ReportsPage() {
  return (
    <>
      <header className="relative z-10 border-b border-white/10 px-4 py-5 sm:px-6 lg:px-8">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition-colors hover:text-cyan-200 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
        >
          <ArrowLeft className="size-3.5" />
          Command Center
        </Link>

        <h1 className="mt-3 text-lg font-semibold text-white sm:text-xl">Reports</h1>
        <p className="mt-1 max-w-lg text-xs leading-relaxed text-slate-400">
          Signed inspection reports generated from completed scans.
        </p>
      </header>

      <main className="relative z-10 w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-white/15 px-6 py-16 text-center">
            <span className="grid size-14 place-items-center rounded-2xl border border-white/15 bg-white/5 text-cyan-200/80">
              <FileText className="size-6" />
            </span>
            <h2 className="mt-5 text-base font-medium text-white">No reports yet</h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
              Once a scan is reviewed, its priority, reasoning and recommended action can be
              exported here as a PDF. Report generation is not wired up yet.
            </p>
            <Link
              href="/dashboard/inspections"
              className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-lg transition hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070c] focus-visible:outline-none"
            >
              Browse inspections
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}
