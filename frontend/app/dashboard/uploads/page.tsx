"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ScanLine,
  UploadCloud,
} from "lucide-react";

import { RISK_STYLES, type Priority } from "@/components/RiskGauge";
import { API_BASE, annotatedDataUrl, assetUrl, type AnalysisResult } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";

/**
 * How long to wait for /analyze.
 *
 * Matches the overview page: a cold Render instance can spend the better part of
 * a minute booting and loading the weights, and the tiled YOLO pass is slow on
 * top of that, so the browser's own patience is shorter than the work.
 */
const ANALYZE_TIMEOUT_MS = 60_000;

type Phase = "idle" | "analyzing" | "saving" | "done";

/** One row of `public.scans`, as written after an analysis. */
type UploadRecord = {
  id: string;
  created_at: string;
  structure_name: string | null;
  structure_type: string | null;
  location: string | null;
  priority: string | null;
  risk_score: number | null;
  crack_count: number | null;
  annotated_image_url: string | null;
};

/** Loading, failure and the loaded gallery are mutually exclusive. */
type GalleryState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; scans: UploadRecord[] };

const PRIORITY_LEVELS: Priority[] = ["Low", "Medium", "High", "Urgent"];

/** Badge colours for a known level; anything else falls back to neutral. */
function badgeFor(priority: string | null) {
  const level = PRIORITY_LEVELS.find(
    (value) => value.toLowerCase() === (priority ?? "").trim().toLowerCase(),
  );
  return level ? RISK_STYLES[level].badge : "border-white/20 bg-white/5 text-slate-300";
}

/**
 * Turn a stored scan's image reference into a `src` an `<Image>` can load.
 *
 * New rows hold the annotated frame as a `data:` URL: the backend no longer
 * writes to `/static`, because Render's filesystem is ephemeral and those paths
 * 404'd as soon as the instance recycled. A row written before that change holds
 * a root-relative `/static/...` path instead, which still needs the API host in
 * front of it, and one written in between may hold bare base64 with no prefix.
 */
function galleryImageSrc(stored: string): string {
  if (/^(https?:\/\/|data:|blob:)/i.test(stored)) return stored;
  if (stored.startsWith("/")) return assetUrl(stored);
  return annotatedDataUrl(stored);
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

export default function UploadsPage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [gallery, setGallery] = useState<GalleryState>({ status: "loading" });
  // Bumping this re-runs the query — that is what the retry and refresh buttons do.
  const [attempt, setAttempt] = useState(0);

  const busy = phase === "analyzing" || phase === "saving";

  /**
   * Write the verdict to the signed-in user's scan history.
   *
   * Throws rather than swallowing: the upload page has nowhere useful to show a
   * partially successful run, so the caller turns a failure into a message.
   */
  async function saveScan(data: AnalysisResult) {
    const supabase = createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw new Error(authError.message);
    if (!user) throw new Error("You are signed out. Sign in again to record this scan.");

    // The insert only runs as `authenticated` when the request carries the
    // user's access token; with none the SDK sends the anon key and PostgREST
    // answers 42501, because `anon` holds no privilege on public.scans.
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      throw new Error("Your session has expired. Sign in again to record this scan.");
    }

    const authed = createClient(session.access_token);
    const { error: insertError } = await authed.from("scans").insert({
      id: data.scan_id,
      user_id: user.id,
      created_at: data.timestamp,
      structure_name: data.structure.name,
      structure_type: data.structure.type,
      location: data.structure.location,
      priority: data.priority,
      risk_score: data.risk_score,
      crack_count: data.crack_count,
      engine: data.engine,
      reason: data.reason,
      action: data.action,
      weather_description: data.weather.description,
      annotated_image_url: annotatedDataUrl(data.annotated_image_base64),
    });

    if (insertError) throw new Error(insertError.message);
  }

  /** Analyze the dropped frame, record it, then hand the user to the report list. */
  async function handleFile(file: File) {
    if (busy) return;

    setError(null);
    setFileName(file.name);
    setPhase("analyzing");

    const body = new FormData();
    body.append("file", file, file.name);

    const controller = new AbortController();
    const deadline = window.setTimeout(() => controller.abort(), ANALYZE_TIMEOUT_MS);

    let data: AnalysisResult;
    try {
      const response = await fetch(`${API_BASE}/analyze`, {
        method: "POST",
        body,
        signal: controller.signal,
      });

      if (!response.ok) {
        // FastAPI reports failures as {"detail": "..."}.
        const failure = (await response.json().catch(() => null)) as { detail?: string } | null;
        throw new Error(failure?.detail ?? `Analysis failed with HTTP ${response.status}.`);
      }

      data = (await response.json()) as AnalysisResult;
    } catch (cause) {
      setPhase("idle");
      setError(
        (cause as Error)?.name === "AbortError"
          ? `The analysis was still running after ${ANALYZE_TIMEOUT_MS / 1000} seconds, so the request was cancelled. The API may be warming up — try again.`
          : cause instanceof TypeError
            ? `Could not reach the analysis API at ${API_BASE}. Start it with "uvicorn backend.main:app --port 8000".`
            : (cause as Error).message,
      );
      return;
    } finally {
      window.clearTimeout(deadline);
    }

    setPhase("saving");
    try {
      await saveScan(data);
    } catch (cause) {
      setPhase("idle");
      setError(
        `The frame was analyzed but not saved to your history: ${(cause as Error).message}`,
      );
      return;
    }

    setPhase("done");
    // The saved scan lives in Supabase, not in this page's state, so the list that
    // actually reads it back is the honest place to land: the overview would show
    // an empty form and the user would reasonably think nothing was recorded.
    router.push("/dashboard/reports");
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) void handleFile(dropped);
  }

  /**
   * Read the signed-in user's scans.
   *
   * Same shape as the Inspections page, except the request carries the user's
   * access token: without it the SDK falls back to the anon key and PostgREST
   * answers 42501, because `anon` holds no privilege on public.scans.
   */
  const load = useCallback(async () => {
    const supabase = createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw new Error(authError.message);
    if (!user) throw new Error("You are signed out. Sign in again to see your uploads.");

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) throw new Error("Your session has expired. Sign in again to see your uploads.");

    const authed = createClient(session.access_token);
    const { data, error: queryError } = await authed
      .from("scans")
      .select(
        "id, created_at, structure_name, structure_type, location, priority, risk_score, crack_count, annotated_image_url",
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (queryError) {
      // PostgREST says PGRST205 when the table is not in the schema cache.
      if (queryError.code === "PGRST205") {
        throw new Error(
          "The 'scans' table does not exist in your Supabase project yet. Run supabase/migrations/0001_scans.sql in the SQL editor, then refresh.",
        );
      }
      throw new Error(queryError.message);
    }

    return (data ?? []) as UploadRecord[];
  }, []);

  useEffect(() => {
    let alive = true;

    load()
      .then((scans) => {
        if (alive) setGallery({ status: "ready", scans });
      })
      .catch((cause: unknown) => {
        if (alive) setGallery({ status: "error", message: (cause as Error).message });
      });

    return () => {
      alive = false;
    };
  }, [attempt, load]);

  /** Show the spinner immediately, then re-run the query. */
  function refresh() {
    setGallery({ status: "loading" });
    setAttempt((value) => value + 1);
  }

  const scans = gallery.status === "ready" ? gallery.scans : [];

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
            <h1 className="text-lg font-semibold text-white sm:text-xl">Recent Uploads</h1>
            <p className="mt-1 max-w-lg text-xs leading-relaxed text-slate-400">
              Every frame you have uploaded and scored, newest first — the annotated image with
              its risk priority, straight from the scans table in your Supabase account.
            </p>
          </div>

          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-slate-300">
            <ScanLine className="size-3.5 text-cyan-300" />
            {gallery.status === "loading" ? "Loading…" : `${scans.length} uploads`}
          </span>
        </div>
      </header>

      <main className="relative z-10 w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {/* Kept compact: the gallery is the page, this is just the way to add to it. */}
        <label
          htmlFor="upload-file"
          onDragOver={(event) => {
            event.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          aria-disabled={busy}
          className={`flex cursor-pointer flex-wrap items-center gap-4 rounded-2xl border-2 border-dashed px-4 py-3.5 transition-colors ${
            busy
              ? "cursor-not-allowed border-white/10 bg-white/[0.02] opacity-70"
              : dragging
                ? "border-cyan-300/70 bg-cyan-400/10"
                : "border-white/20 bg-white/[0.03] hover:border-cyan-300/40 hover:bg-white/[0.05]"
          }`}
        >
          <input
            ref={inputRef}
            id="upload-file"
            type="file"
            accept="image/*"
            disabled={busy}
            className="sr-only"
            onChange={(event) => {
              const picked = event.target.files?.[0];
              // Reset so picking the same file again still fires onChange.
              event.target.value = "";
              if (picked) void handleFile(picked);
            }}
          />

          <span
            aria-hidden
            className={`grid size-10 shrink-0 place-items-center rounded-xl border ${
              dragging
                ? "border-cyan-300/50 bg-cyan-400/15 text-cyan-200"
                : "border-white/15 bg-white/5 text-cyan-200/80"
            }`}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : phase === "done" ? (
              <CheckCircle2 className="size-4 text-emerald-300" />
            ) : (
              <UploadCloud className="size-4" />
            )}
          </span>

          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-white">
              {phase === "analyzing"
                ? "Running the analysis…"
                : phase === "saving"
                  ? "Saving to your history…"
                  : phase === "done"
                    ? "Saved — taking you to the reports"
                    : dragging
                      ? "Drop the frame to analyze it"
                      : "Drop a frame here, or browse"}
            </span>
            <span className="mt-0.5 block truncate text-[11px] text-slate-400">
              {fileName ?? "JPG, PNG, WEBP, BMP or TIFF — the analysis starts as soon as it lands."}
            </span>
          </span>
        </label>

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-400/30 bg-red-500/10 px-5 py-4"
          >
            <p className="flex items-start gap-2 text-sm font-medium text-red-200">
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
              >
                <UploadCloud aria-hidden className="size-3.5" />
                Try another frame
              </button>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-[11px] font-medium text-slate-300 transition hover:text-white focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
              >
                Go to overview
              </Link>
            </div>
          </div>
        ) : null}

        <section className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Recent uploads</h2>
              <p className="mt-1 text-xs text-slate-500">
                Table scans · Supabase · your account only
              </p>
            </div>

            <button
              type="button"
              onClick={refresh}
              disabled={gallery.status === "loading"}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] tracking-[0.12em] text-slate-400 uppercase transition-colors hover:border-cyan-300/30 hover:text-cyan-100 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`size-3 ${gallery.status === "loading" ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>

          {gallery.status === "loading" ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-20 text-center">
              <span role="status" className="inline-flex items-center gap-2 text-sm text-slate-400">
                <Loader2 aria-hidden className="size-4 animate-spin" />
                Loading your uploads…
              </span>
            </div>
          ) : gallery.status === "error" ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-16 text-center">
              <p className="inline-flex items-center gap-2 text-sm font-medium text-red-300">
                <AlertTriangle aria-hidden className="size-4" />
                Could not load your uploads
              </p>
              <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-400">
                {gallery.message}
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
                  <ScanLine className="size-6" />
                </span>
                <h3 className="mt-5 text-base font-medium text-white">No uploads yet</h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
                  Drop a frame above, or run an analysis from the command center, and the
                  annotated image will appear here.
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
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {scans.map((scan) => (
                <li
                  key={scan.id}
                  className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition-colors hover:border-white/25"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-black/40">
                    {scan.annotated_image_url ? (
                      <Image
                        src={galleryImageSrc(scan.annotated_image_url)}
                        alt={`Annotated frame for ${scan.structure_name || "this scan"}`}
                        width={1200}
                        height={900}
                        unoptimized
                        className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="grid size-full place-items-center px-3 text-center">
                        <span className="text-[11px] leading-relaxed text-slate-500">
                          No annotated frame was stored with this scan.
                        </span>
                      </div>
                    )}

                    {/* The badge sits on a solid chip so a tint over a bright frame stays legible. */}
                    <span className="absolute top-2 right-2 rounded-full bg-[#05070c]/85 p-px backdrop-blur-sm">
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-[9px] font-semibold tracking-[0.12em] uppercase ${badgeFor(scan.priority)}`}
                      >
                        {scan.priority || "Unknown"}
                      </span>
                    </span>
                  </div>

                  <div className="px-3 py-2.5">
                    <p className="truncate text-[11px] font-medium text-white">
                      {scan.structure_name || "Unnamed structure"}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-slate-500">
                      {formatCaptured(scan.created_at)}
                      {scan.crack_count !== null ? ` · ${scan.crack_count} cracks` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
