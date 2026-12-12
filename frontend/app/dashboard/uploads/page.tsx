"use client";

import Link from "next/link";
import { ArrowLeft, UploadCloud } from "lucide-react";

export default function UploadsPage() {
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

        <h1 className="mt-3 text-lg font-semibold text-white sm:text-xl">Uploads</h1>
        <p className="mt-1 max-w-lg text-xs leading-relaxed text-slate-400">
          Drone footage and site photographs queued for inspection.
        </p>
      </header>

      <main className="relative z-10 w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-white/15 px-6 py-16 text-center">
            <span className="grid size-14 place-items-center rounded-2xl border border-white/15 bg-white/5 text-cyan-200/80">
              <UploadCloud className="size-6" />
            </span>
            <h2 className="mt-5 text-base font-medium text-white">No uploads in the queue</h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
              Frames you drop into the command center are listed here once the queue is
              wired up. For now, analyze a frame directly from the overview.
            </p>
            <Link
              href="/dashboard"
              className="mt-6 inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-gradient-to-r from-cyan-400 to-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_12px_40px_-14px_rgba(34,211,238,0.9)] transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070c] focus-visible:outline-none"
            >
              Go to overview
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}
