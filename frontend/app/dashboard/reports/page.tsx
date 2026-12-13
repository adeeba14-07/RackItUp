"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  AlertTriangle,
  ArrowLeft,
  FileText,
  Loader2,
  MapPin,
  Printer,
  RefreshCw,
  ShieldAlert,
  Wrench,
  X,
} from "lucide-react";

import RiskGauge, { RISK_STYLES, type Priority } from "@/components/RiskGauge";
import { annotatedDataUrl, assetUrl } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";

/**
 * Turn a stored scan's image reference into a `src` an `<Image>` can load.
 *
 * New rows hold the annotated frame as a `data:` URL: the backend no longer
 * writes to `/static`, because Render's filesystem is ephemeral and those paths
 * 404'd as soon as the instance recycled. A row written before that change holds
 * a root-relative `/static/...` path instead, which still needs the API host in
 * front of it, and one written in between may hold bare base64 with no prefix.
 */
function reportImageSrc(stored: string): string {
  if (/^(https?:\/\/|data:|blob:)/i.test(stored)) return stored;
  if (stored.startsWith("/")) return assetUrl(stored);
  return annotatedDataUrl(stored);
}

/** One row of `public.scans`, plus every column a printed report needs. */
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
  action: string | null;
  weather_description: string | null;
  annotated_image_url: string | null;
};

/** Loading, failure and the loaded history are mutually exclusive. */
type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; scans: ScanRecord[] };

const PRIORITY_LEVELS: Priority[] = ["Low", "Medium", "High", "Urgent"];

/** An unparsable level lands in the middle rather than breaking the dial. */
function toPriority(value: string | null): Priority {
  const normalised = (value ?? "").trim().toLowerCase();
  return PRIORITY_LEVELS.find((level) => level.toLowerCase() === normalised) ?? "Medium";
}

/** Badge colours for a known level; anything else falls back to neutral. */
function badgeFor(priority: string | null) {
  const level = PRIORITY_LEVELS.find(
    (value) => value.toLowerCase() === (priority ?? "").trim().toLowerCase(),
  );
  return level ? RISK_STYLES[level].badge : "border-white/20 bg-white/5 text-slate-300";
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
 * The report itself, shown over the list rather than on its own route.
 *
 * Escape closes it and the page behind stops scrolling, so it behaves like a
 * modal should. Clicking the backdrop closes it too; clicks inside the panel are
 * stopped so they do not bubble out to that handler.
 */
function ReportDialog({ scan, onClose }: { scan: ScanRecord; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const priority = toPriority(scan.priority);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-title"
      onClick={onClose}
      data-print="sheet"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#05070c]/80 p-4 backdrop-blur-sm sm:p-8"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="my-auto w-full max-w-4xl rounded-2xl border border-white/15 bg-[#0b1220] shadow-[0_30px_90px_-20px_rgba(0,0,0,0.9)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[10px] font-medium tracking-[0.18em] text-slate-500 uppercase">
              Inspection report
            </p>
            <h2 id="report-title" className="mt-1 truncate text-base font-semibold text-white">
              {scan.structure_name || "Unnamed structure"}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
              <span className="font-mono tracking-tight text-cyan-200">{scan.id}</span>
              <span className="text-slate-600">·</span>
              <span>{formatCaptured(scan.created_at)}</span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/40 bg-cyan-400/10 px-3.5 py-1.5 text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
            >
              <Printer aria-hidden className="size-3.5" />
              Download PDF
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close report"
              className="rounded-full border border-white/15 bg-white/5 p-2 text-slate-400 transition hover:border-white/30 hover:text-white focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
        </div>

        <div className="grid gap-5 px-5 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="min-w-0">
            {scan.annotated_image_url ? (
              <Image
                src={reportImageSrc(scan.annotated_image_url)}
                alt={`Annotated inspection frame for ${scan.structure_name || "this scan"}`}
                width={1200}
                height={800}
                unoptimized
                className="h-auto w-full rounded-xl border border-white/10 bg-black/40 object-contain"
              />
            ) : (
              <div className="grid aspect-[4/3] w-full place-items-center rounded-xl border-2 border-dashed border-white/15 bg-white/[0.02] px-6 text-center">
                <div>
                  <FileText aria-hidden className="mx-auto size-6 text-slate-500" />
                  <p className="mt-3 text-xs text-slate-400">
                    No annotated frame was stored with this scan.
                  </p>
                </div>
              </div>
            )}

            <div className="mt-5">
              <h3 className="flex items-center gap-2 text-[10px] font-medium tracking-[0.18em] text-slate-500 uppercase">
                <AlertTriangle aria-hidden className="size-3.5 text-red-300" />
                Reason
              </h3>
              <p className="mt-2 border-l-2 border-red-400/60 pl-3 text-sm leading-relaxed text-slate-200">
                {scan.reason || "The engine returned no reason for this verdict."}
              </p>
            </div>

            <div className="mt-5">
              <h3 className="flex items-center gap-2 text-[10px] font-medium tracking-[0.18em] text-slate-500 uppercase">
                <Wrench aria-hidden className="size-3.5 text-cyan-300" />
                Recommended action
              </h3>
              <p className="mt-2 border-l-2 border-cyan-300/60 pl-3 text-sm leading-relaxed text-slate-200">
                {scan.action || "The engine returned no action for this verdict."}
              </p>
            </div>
          </div>

          <aside className="space-y-4">
            <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-5">
              <RiskGauge
                priority={priority}
                score={scan.risk_score ?? undefined}
                size={168}
                thickness={14}
              />
              <span
                className={`mt-3 inline-block rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] uppercase ${badgeFor(scan.priority)}`}
              >
                {scan.priority || "Unknown"}
              </span>
            </div>

            <dl className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4 text-xs">
              <div>
                <dt className="text-slate-500">Structure</dt>
                <dd className="mt-0.5 text-sm font-medium text-white">
                  {scan.structure_name || "Unnamed structure"}
                </dd>
                <dd className="mt-0.5 text-[11px] text-slate-400">
                  {scan.structure_type || "—"}
                </dd>
              </div>

              {scan.location ? (
                <div>
                  <dt className="text-slate-500">Site</dt>
                  <dd className="mt-0.5 flex items-start gap-1.5 text-sm font-medium text-white">
                    <MapPin aria-hidden className="mt-0.5 size-3.5 shrink-0 text-slate-500" />
                    <span>{scan.location}</span>
                  </dd>
                </div>
              ) : null}

              <div>
                <dt className="text-slate-500">Cracks detected</dt>
                <dd className="mt-0.5 text-sm font-medium text-white">{scan.crack_count ?? 0}</dd>
              </div>

              <div>
                <dt className="text-slate-500">Risk score</dt>
                <dd className="mt-0.5 text-sm font-medium text-white">
                  {scan.risk_score !== null ? `${scan.risk_score}/100` : "—"}
                </dd>
              </div>

              {scan.weather_description ? (
                <div>
                  <dt className="text-slate-500">Site conditions</dt>
                  <dd className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                    {scan.weather_description}
                  </dd>
                </div>
              ) : null}

              <div>
                <dt className="text-slate-500">Engine</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-300">
                  <ShieldAlert aria-hidden className="size-3.5 text-cyan-300" />
                  {scan.engine || "—"}
                </dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const [state, setState] = useState<State>({ status: "loading" });
  // Bumping this re-runs the effect — that is what the retry and refresh buttons do.
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<ScanRecord | null>(null);

  const closeReport = useCallback(() => setSelected(null), []);

  const load = useCallback(async () => {
    const supabase = createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw new Error(authError.message);
    if (!user) throw new Error("You are signed out. Sign in again to see your reports.");

    // The select runs as `authenticated` only when the request carries the
    // user's access token; without one the SDK sends the anon key and PostgREST
    // answers 42501, because `anon` holds no privilege on public.scans.
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) throw new Error("Your session has expired. Sign in again to see your reports.");

    const authed = createClient(session.access_token);
    const { data, error } = await authed
      .from("scans")
      .select(
        "id, created_at, structure_name, structure_type, location, priority, risk_score, crack_count, engine, reason, action, weather_description, annotated_image_url",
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

  return (
    <>
      <header
        data-print="hide"
        className="relative z-10 border-b border-white/10 px-4 py-5 sm:px-6 lg:px-8"
      >
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition-colors hover:text-cyan-200 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
        >
          <ArrowLeft className="size-3.5" />
          Command Center
        </Link>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-white sm:text-xl">Reports</h1>
            <p className="mt-1 max-w-lg text-xs leading-relaxed text-slate-400">
              Signed inspection reports built from your completed scans — the annotated frame,
              risk verdict, reasoning and recommended action.
            </p>
          </div>

          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-slate-300">
            <FileText className="size-3.5 text-cyan-300" />
            {state.status === "loading" ? "Loading…" : `${scans.length} reports`}
          </span>
        </div>
      </header>

      <main
        data-print="hide"
        className="relative z-10 w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
      >
        {state.status === "loading" ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-20 text-center">
            <span role="status" className="inline-flex items-center gap-2 text-sm text-slate-400">
              <Loader2 aria-hidden className="size-4 animate-spin" />
              Loading your reports…
            </span>
          </div>
        ) : state.status === "error" ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-16 text-center">
            <p className="inline-flex items-center gap-2 text-sm font-medium text-red-300">
              <AlertTriangle aria-hidden className="size-4" />
              Could not load your reports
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
          </div>
        ) : scans.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-white/15 px-6 py-16 text-center">
              <span className="grid size-14 place-items-center rounded-2xl border border-white/15 bg-white/5 text-cyan-200/80">
                <FileText className="size-6" />
              </span>
              <h2 className="mt-5 text-base font-medium text-white">No reports yet</h2>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
                Every completed scan becomes a report. Run an analysis from the command center
                and it will appear here.
              </p>
              <Link
                href="/dashboard"
                className="mt-6 inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-gradient-to-r from-cyan-400 to-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_12px_40px_-14px_rgba(34,211,238,0.9)] transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070c] focus-visible:outline-none"
              >
                Go to overview
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Table scans · Supabase · your account only
              </p>

              <button
                type="button"
                onClick={refresh}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] tracking-[0.12em] text-slate-400 uppercase transition-colors hover:border-cyan-300/30 hover:text-cyan-100 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
              >
                <RefreshCw className="size-3" />
                Refresh
              </button>
            </div>

            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {scans.map((scan) => (
                <li
                  key={scan.id}
                  className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition-colors hover:border-white/20 hover:bg-white/[0.05]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-semibold text-white">
                        {scan.structure_name || "Unnamed structure"}
                      </h2>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {scan.structure_type || "—"}
                        {scan.location ? ` · ${scan.location}` : ""}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] uppercase ${badgeFor(scan.priority)}`}
                    >
                      {scan.priority || "Unknown"}
                    </span>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="text-slate-500">Cracks</dt>
                      <dd className="mt-0.5 font-medium text-white">{scan.crack_count ?? 0}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Risk</dt>
                      <dd className="mt-0.5 font-medium text-white">
                        {scan.risk_score !== null ? `${scan.risk_score}/100` : "—"}
                      </dd>
                    </div>
                  </dl>

                  <p className="mt-4 line-clamp-2 text-xs leading-relaxed text-slate-400">
                    {scan.reason || "No reason was recorded for this verdict."}
                  </p>

                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                    <span className="text-[11px] text-slate-500">
                      {formatCaptured(scan.created_at)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelected(scan)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/40 bg-cyan-400/10 px-3.5 py-1.5 text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
                    >
                      <FileText aria-hidden className="size-3.5" />
                      View Report
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>

      {selected ? <ReportDialog scan={selected} onClose={closeReport} /> : null}
    </>
  );
}
