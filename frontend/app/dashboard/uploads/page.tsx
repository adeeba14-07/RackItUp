"use client";

import { useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  ScanLine,
  UploadCloud,
} from "lucide-react";

import { API_BASE, annotatedDataUrl, type AnalysisResult } from "@/lib/api";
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

export default function UploadsPage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
            <h1 className="text-lg font-semibold text-white sm:text-xl">Uploads</h1>
            <p className="mt-1 max-w-lg text-xs leading-relaxed text-slate-400">
              Drop a frame and it is analyzed straight away. The verdict is saved to your scan
              history, then you are taken back to the overview.
            </p>
          </div>

          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-slate-300">
            <ScanLine className="size-3.5 text-cyan-300" />
            {phase === "analyzing"
              ? "Analyzing…"
              : phase === "saving"
                ? "Saving…"
                : phase === "done"
                  ? "Saved"
                  : "Ready"}
          </span>
        </div>
      </header>

      <main className="relative z-10 w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <label
          htmlFor="upload-file"
          onDragOver={(event) => {
            event.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          aria-disabled={busy}
          className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-16 text-center transition-colors ${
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
            className={`grid size-14 place-items-center rounded-2xl border transition-transform ${
              dragging
                ? "-translate-y-1.5 scale-105 border-cyan-300/50 bg-cyan-400/15 text-cyan-200"
                : "border-white/15 bg-white/5 text-cyan-200/80"
            }`}
          >
            {busy ? (
              <Loader2 className="size-6 animate-spin" />
            ) : phase === "done" ? (
              <CheckCircle2 className="size-6 text-emerald-300" />
            ) : (
              <UploadCloud className="size-6" />
            )}
          </span>

          <p className="mt-5 text-base font-medium text-white">
            {phase === "analyzing"
              ? "Running the analysis…"
              : phase === "saving"
                ? "Saving to your history…"
                : phase === "done"
                  ? "Saved — taking you to the overview"
                  : dragging
                    ? "Drop the frame to analyze it"
                    : "Drop a frame here to inspect it"}
          </p>

          <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
            Bridge frames or close-up crack shots. JPG, PNG, WEBP, BMP or TIFF. The analysis
            starts as soon as the file lands.
          </p>

          {fileName ? (
            <span className="mt-4 inline-flex max-w-full items-center gap-2 rounded-full border border-cyan-300/25 bg-cyan-400/10 px-3.5 py-1.5 text-xs text-cyan-100">
              <ScanLine className="size-3.5 shrink-0" />
              <span className="truncate">{fileName}</span>
            </span>
          ) : (
            <span className="mt-4 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-medium text-slate-300 transition-colors group-hover:border-cyan-300/30 group-hover:text-cyan-100">
              or browse files
            </span>
          )}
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

        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          Site details are not collected here, so the structure is named after the file and the
          weather falls back to the API&apos;s default location. For a named structure, run the
          analysis from the{" "}
          <Link
            href="/dashboard"
            className="text-cyan-200 underline-offset-2 transition hover:underline"
          >
            command center
          </Link>{" "}
          instead.
        </p>
      </main>
    </>
  );
}
