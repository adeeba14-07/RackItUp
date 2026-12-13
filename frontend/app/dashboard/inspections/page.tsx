"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Loader2, RefreshCw, ScanLine } from "lucide-react";
import { RISK_STYLES, type Priority } from "@/components/RiskGauge";
import { createClient } from "@/lib/supabase/client";

/** One row of `public.scans`, as written by the command center after an analysis. */
type ScanRecord = {
  id: string;
  created_at: string;
  structure_name: string | null;
  structure_type: string | null;
  location: string | null;
  priority: string | null;
  risk_score: number | null;
  crack_count: number | null;
  engine: string | null;
  reason: string | null;
};

/** Loading, failure and the loaded history are mutually exclusive. */
type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; scans: ScanRecord[] };

const PRIORITY_LEVELS: Priority[] = ["Low", "Medium", "High", "Urgent"];

/** Badge colours for a known level; anything else falls back to neutral. */
function badgeFor(priority: string | null) {
  const level = PRIORITY_LEVELS.find(
    (value) => value.toLowerCase() === (priority ?? "").trim().toLowerCase(),
  );
  return level ? RISK_STYLES[level].badge : "border-white/20 bg-white/5 text-slate-300";
}

function isPriority(priority: string | null, level: Priority) {
  return (priority ?? "").trim().toLowerCase() === level.toLowerCase();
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

/**
 * How long ago the scan ran, for the second line of the Captured cell.
 *
 * `now` is passed in rather than read here. Calling `Date.now()` inside a
 * component's render is an unstable value — Next refuses to prerender it — so
 * the caller supplies the clock once the page is running in the browser. Until
 * then `now` is null and the age line is simply omitted.
 */
function ageOf(timestamp: string, now: number | null) {
  if (now === null) return null;

  const then = new Date(timestamp).getTime();
  if (Number.isNaN(then)) return null;

  const minutes = Math.floor((now - then) / 60_000);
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

  /**
   * The clock, read after mount instead of during render.
   *
   * `Date.now()` is an unstable value: Next cannot prerender a component that
   * depends on it, and says so with "encountered the unstable value Date.now()
   * while prerendering". Holding it in state keeps the first render
   * deterministic, and the interval keeps "just now" honest while the page is
   * left open.
   */
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const load = useCallback(async () => {
    const supabase = createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw new Error(authError.message);
    if (!user) throw new Error("You are signed out. Sign in again to see your scans.");

    const { data, error } = await supabase
      .from("scans")
      .select(
        "id, created_at, structure_name, structure_type, location, priority, risk_score, crack_count, engine, reason",
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      // PostgREST says PGRST205 when the table is not in the schema cache.
      if (error.code === "PGRST205") {
        throw new Error(
          "The 'scans' table does not exist in your Supabase project yet. Run supabase/migrations/0001_scans.sql in the SQL editor, then refresh.",
        );
      }
      throw new Error(error.message);
    }

    return (data ?? []) as ScanRecord[];
  }, []);

  useEffect(() => {
    let alive = true;

    load()
      .then((scans) => {
        if (alive) setState({ status: "ready", scans });
      })
      .catch((cause: unknown) => {
        if (alive) setState({ status: "error", message: (cause as Error).message });
      });

    return () => {
      alive = false;
    };
  }, [attempt, load]);

  /** Show the spinner immediately, then re-run the query. */
  function refresh() {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  }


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
              Every frame you have scored, newest first, straight from the scans table in
              your Supabase account.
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
                Table scans · Supabase · your account only
              </p>
            </div>

            <button
              type="button"
              onClick={refresh}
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
            <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
              <caption className="sr-only">
                Your past CrackSight scans with the structure, priority, crack count and
                capture time
              </caption>

              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02] text-[10px] tracking-[0.16em] text-slate-500 uppercase">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Scan
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Structure
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Cracks
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Priority
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    Captured
                  </th>
                </tr>
              </thead>

              <tbody>
                {state.status === "loading" ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-14 text-center">
                      <span
                        role="status"
                        className="inline-flex items-center gap-2 text-sm text-slate-400"
                      >
                        <Loader2 aria-hidden className="size-4 animate-spin" />
                        Loading your scans…
                      </span>
                    </td>
                  </tr>
                ) : state.status === "error" ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center">
                      <p className="inline-flex items-center gap-2 text-sm font-medium text-red-300">
                        <AlertTriangle aria-hidden className="size-4" />
                        Could not load your scan history
                      </p>
                      <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-400">
                        {state.message}
                      </p>
                      <button
                        type="button"
                        onClick={refresh}
                        className="mt-5 inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-gradient-to-r from-cyan-400 to-sky-500 px-5 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070c] focus-visible:outline-none"
                      >
                        <RefreshCw aria-hidden className="size-3.5" />
                        Try again
                      </button>
                    </td>
                  </tr>
                ) : scans.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-16 text-center">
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
                    const age = ageOf(scan.created_at, now);
                    return (
                      <tr
                        key={scan.id}
                        className="border-b border-white/5 transition-colors last:border-0 hover:bg-white/[0.04]"
                      >
                        <td className="px-5 py-3.5 align-top">
                          <span className="font-mono text-xs tracking-tight text-cyan-200">
                            {scan.id}
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {scan.engine ?? "—"}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <p className="max-w-xs truncate text-xs font-medium text-white">
                            {scan.structure_name || "Unnamed structure"}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-slate-500">
                            {scan.structure_type || "—"}
                            {scan.location ? ` · ${scan.location}` : ""}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <span className="text-xs text-slate-300">
                            {scan.crack_count ?? 0}
                          </span>
                          {scan.risk_score !== null ? (
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              risk {scan.risk_score}/100
                            </p>
                          ) : null}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] uppercase ${badgeFor(scan.priority)}`}
                          >
                            {scan.priority || "Unknown"}
                          </span>
                        </td>

                        <td className="px-5 py-3.5 align-top text-right whitespace-nowrap">
                          <p className="text-xs text-slate-300">
                            {formatCaptured(scan.created_at)}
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
