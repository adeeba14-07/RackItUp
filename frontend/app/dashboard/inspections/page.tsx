"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Loader2, RefreshCw, ScanLine } from "lucide-react";
import { RISK_STYLES, type Priority } from "@/components/RiskGauge";

/**
 * Where the scan ledger lives.
 *
 * `NEXT_PUBLIC_API_URL` is set in `frontend/.env.local`; `http://localhost:8000`
 * is the FastAPI service in `backend/main.py`. Next inlines the value at build
 * time, so changing it needs a dev-server restart or a rebuild.
 */
const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(
  /\/+$/,
  "",
);

/** One row of `GET /scans`, as recorded by the `/analyze` endpoint. */
type ScanRecord = {
  id: string;
  timestamp: string;
  priority: string;
  reason: string;
};

/** Loading, failure and the loaded ledger are mutually exclusive. */
type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; scans: ScanRecord[] };

const PRIORITY_LEVELS: Priority[] = ["Low", "Medium", "High", "Urgent"];

/** Badge colours for a known level; anything the API invents falls back to neutral. */
function badgeFor(priority: string) {
  const level = PRIORITY_LEVELS.find(
    (value) => value.toLowerCase() === priority.trim().toLowerCase(),
  );
  return level ? RISK_STYLES[level].badge : "border-white/20 bg-white/5 text-slate-300";
}

function isPriority(priority: string, level: Priority) {
  return priority.trim().toLowerCase() === level.toLowerCase();
}

/** `2026-03-12T09:41:07+00:00` → `12 Mar 2026, 09:41`; unparsable values pass through. */
function formatCaptured(timestamp: string) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp || "—";

  return date.toLocaleString([], {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** How long ago the scan ran, for the second line of the Captured cell. */
function ageOf(timestamp: string) {
  const then = new Date(timestamp).getTime();
  if (Number.isNaN(then)) return null;

  const minutes = Math.floor((Date.now() - then) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;

  return `${Math.floor(hours / 24)} d ago`;
}

export default function InspectionsPage() {
  const [state, setState] = useState<State>({ status: "loading" });
  // Bumping this re-runs the effect — that is what the retry and refresh buttons do.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadScans() {
      setState({ status: "loading" });

      try {
        const response = await fetch(`${API_BASE}/scans`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) {
          throw new Error(`The scans endpoint answered HTTP ${response.status}.`);
        }

        const payload: unknown = await response.json();
        if (!Array.isArray(payload)) {
          throw new Error("The scans endpoint did not return a list of scans.");
        }

        // The API appends oldest first; the table reads newest first.
        setState({ status: "ready", scans: (payload as ScanRecord[]).slice().reverse() });
      } catch (cause) {
        // An abort is this effect cleaning up, not a failure worth reporting.
        if (controller.signal.aborted) return;

        setState({
          status: "error",
          message:
            cause instanceof TypeError
              ? `Could not reach the scans API at ${API_BASE}. Start it with "uvicorn backend.main:app --port 8000".`
              : (cause as Error).message,
        });
      }
    }

    void loadScans();
    return () => controller.abort();
  }, [attempt]);

  const scans = state.status === "ready" ? state.scans : [];

  const summary = [
    { label: "Scans on record", value: scans.length, tone: "text-white" },
    {
      label: "Urgent",
      value: scans.filter((scan) => isPriority(scan.priority, "Urgent")).length,
      tone: "text-red-300",
    },
    {
      label: "High",
      value: scans.filter((scan) => isPriority(scan.priority, "High")).length,
      tone: "text-orange-300",
    },
    {
      label: "Medium / Low",
      value: scans.filter(
        (scan) => isPriority(scan.priority, "Medium") || isPriority(scan.priority, "Low"),
      ).length,
      tone: "text-emerald-300",
    },
  ];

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

        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-white sm:text-xl">Inspections</h1>
            <p className="mt-1 max-w-lg text-xs leading-relaxed text-slate-400">
              Every frame the model has scored, newest first, straight from the analysis
              API&apos;s scan ledger.
            </p>
          </div>

          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-slate-300">
            <ScanLine className="size-3.5 text-cyan-300" />
            {state.status === "loading" ? "Loading…" : `${scans.length} records`}
          </span>
        </div>
      </header>

      <main className="relative z-10 w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {state.status === "ready" && scans.length > 0 ? (
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {summary.map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
              >
                <dt className="text-[10px] font-medium tracking-[0.16em] text-slate-500 uppercase">
                  {stat.label}
                </dt>
                <dd className={`mt-1 text-2xl leading-none font-semibold ${stat.tone}`}>
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}

        <section className="mt-5 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-white">Scan history</h2>
              <p className="mt-1 text-xs text-slate-500">
                Table scan_history · in-memory, cleared when the API restarts
              </p>
            </div>

            <button
              type="button"
              onClick={() => setAttempt((value) => value + 1)}
              disabled={state.status === "loading"}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] tracking-[0.12em] text-slate-400 uppercase transition-colors hover:border-cyan-300/30 hover:text-cyan-100 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`size-3 ${state.status === "loading" ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
              <caption className="sr-only">
                Past CrackSight scans with their priority, reasoning and capture time
              </caption>

              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02] text-[10px] tracking-[0.16em] text-slate-500 uppercase">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Scan
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Priority
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Reason
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    Captured
                  </th>
                </tr>
              </thead>

              <tbody>
                {state.status === "loading" ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-14 text-center">
                      <span
                        role="status"
                        className="inline-flex items-center gap-2 text-sm text-slate-400"
                      >
                        <Loader2 aria-hidden className="size-4 animate-spin" />
                        Loading scans…
                      </span>
                    </td>
                  </tr>
                ) : state.status === "error" ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-12 text-center">
                      <p className="inline-flex items-center gap-2 text-sm font-medium text-red-300">
                        <AlertTriangle aria-hidden className="size-4" />
                        Could not load the scan ledger
                      </p>
                      <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-400">
                        {state.message}
                      </p>
                      <button
                        type="button"
                        onClick={() => setAttempt((value) => value + 1)}
                        className="mt-5 inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-gradient-to-r from-cyan-400 to-sky-500 px-5 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070c] focus-visible:outline-none"
                      >
                        <RefreshCw aria-hidden className="size-3.5" />
                        Try again
                      </button>
                    </td>
                  </tr>
                ) : scans.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-16 text-center">
                      <span className="mx-auto grid size-12 place-items-center rounded-2xl border border-white/10 bg-white/5 text-cyan-200/80">
                        <ScanLine aria-hidden className="size-5" />
                      </span>
                      <p className="mt-4 text-sm font-medium text-white">
                        No inspections found
                      </p>
                      <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-slate-400">
                        Analyze a frame from the command center and its verdict will be
                        recorded here.
                      </p>
                      <Link
                        href="/dashboard"
                        className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-2 text-xs font-semibold text-white backdrop-blur-lg transition hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
                      >
                        Go to overview
                      </Link>
                    </td>
                  </tr>
                ) : (
                  scans.map((scan) => {
                    const age = ageOf(scan.timestamp);
                    return (
                      <tr
                        key={scan.id}
                        className="border-b border-white/5 transition-colors last:border-0 hover:bg-white/[0.04]"
                      >
                        <td className="px-5 py-3.5 align-top">
                          <span className="font-mono text-xs tracking-tight text-cyan-200">
                            {scan.id}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] uppercase ${badgeFor(scan.priority)}`}
                          >
                            {scan.priority || "Unknown"}
                          </span>
                        </td>

                        <td className="max-w-xl px-4 py-3.5 align-top text-xs leading-relaxed text-slate-300">
                          {scan.reason || "No reason was recorded for this scan."}
                        </td>

                        <td className="px-5 py-3.5 align-top text-right whitespace-nowrap">
                          <p className="text-xs text-slate-300">
                            {formatCaptured(scan.timestamp)}
                          </p>
                          {age ? (
                            <p className="mt-0.5 text-[11px] text-slate-500">{age}</p>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {state.status === "ready" && scans.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-5 py-3 text-[11px] text-slate-500">
              <span>
                Showing 1–{scans.length} of {scans.length} records
              </span>
              <span className="font-mono tracking-tight">newest first</span>
            </div>
          ) : null}
        </section>
      </main>
    </>
  );
}
