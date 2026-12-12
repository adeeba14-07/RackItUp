"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  CloudRain,
  Droplets,
  Loader2,
  ScanLine,
  Thermometer,
  UploadCloud,
  Wind,
  Wrench,
} from "lucide-react";
import RiskGauge, { RISK_STYLES, type Priority } from "@/components/RiskGauge";

/** Cubic-bezier "expo out" — matches the landing and login pages. */
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/**
 * Where the FastAPI analysis service listens.
 *
 * Read from `NEXT_PUBLIC_API_URL` (set in `frontend/.env.local`) so the dashboard
 * can be pointed at a deployed API without touching this file. Next inlines the
 * value at build time, so a rebuild is needed after changing it. The trailing
 * slash is trimmed because every call site appends its own leading slash.
 */
const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "");

/** The five fields `POST /analyze` answers with. */
type AnalysisResult = {
  annotated_image_url: string;
  priority: string;
  reason: string;
  action: string;
  weather: string;
};

const PRIORITY_LEVELS: Priority[] = ["Low", "Medium", "High", "Urgent"];

/** The API answers with one of the four levels; an unparsable reply lands in the middle. */
function toPriority(value: string): Priority {
  const normalised = value.trim().toLowerCase();
  return PRIORITY_LEVELS.find((level) => level.toLowerCase() === normalised) ?? "Medium";
}

/** `/analyze` returns root-relative static paths, so they are resolved against the API host. */
function assetUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
}

/** Shown until the first real analysis lands, so the command centre never reads as empty. */
const SAMPLE = {
  priority: "Urgent" as Priority,
  asset: "Forth Bridge — North Girder, Span 7",
  reason:
    "Hairline shear fracture found along the north girder weld seam. 12.4 cm long, 6 mm wider than the previous scan, and reported by three overlapping quadrants.",
  action:
    "Restrict heavy vehicle access to Span 7 and dispatch a welding crew within 24 hours. Re-scan the seam after repair and again after the next rainfall.",
};

const WEATHER = {
  condition: "Light rain",
  temperature: 18,
  humidity: 82,
  wind: 24,
  note: "Moisture ingress accelerates crack growth — schedule repair before the next storm.",
};

const panel = {
  hidden: { opacity: 0, y: 26 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, ease: EASE, delayChildren: 0.1, staggerChildren: 0.08 },
  },
};

const item = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } },
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function UploadZone({
  file,
  onFile,
}: {
  file: File | null;
  onFile: (file: File | null) => void;
}) {
  const [dragging, setDragging] = useState(false);

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) onFile(dropped);
  }

  return (
    <label
      htmlFor="scan-file"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
        dragging
          ? "border-cyan-300/70 bg-cyan-400/10"
          : "border-white/20 bg-white/[0.03] hover:border-cyan-300/40 hover:bg-white/[0.05]"
      }`}
    >
      <input
        id="scan-file"
        type="file"
        accept="image/*,video/*"
        className="sr-only"
        onChange={(event) => onFile(event.target.files?.[0] ?? null)}
      />

      <motion.span
        aria-hidden
        animate={dragging ? { y: -6, scale: 1.06 } : { y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: EASE }}
        className={`grid size-14 place-items-center rounded-2xl border ${
          dragging
            ? "border-cyan-300/50 bg-cyan-400/15 text-cyan-200"
            : "border-white/15 bg-white/5 text-cyan-200/80"
        }`}
      >
        <UploadCloud className="size-6" />
      </motion.span>

      <p className="mt-5 text-base font-medium text-white">
        {file ? "Drop another file to replace" : "Drop an image or video to inspect"}
      </p>
      <p className="mt-2 max-w-sm text-sm text-slate-400">
        Bridge frames, drone footage or close-up crack shots. JPG, PNG, WEBP, MP4 and MOV
        up to 200 MB.
      </p>

      {file ? (
        <span className="mt-4 inline-flex max-w-full items-center gap-2 rounded-full border border-cyan-300/25 bg-cyan-400/10 px-3.5 py-1.5 text-xs text-cyan-100">
          <ScanLine className="size-3.5 shrink-0" />
          <span className="truncate">{file.name}</span>
          <span className="shrink-0 text-cyan-200/60">{formatBytes(file.size)}</span>
        </span>
      ) : (
        <span className="mt-4 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-medium text-slate-300 transition-colors group-hover:border-cyan-300/30 group-hover:text-cyan-100">
          or browse files
        </span>
      )}
    </label>
  );
}

/** The laser sweep shown over the frame while the API is working. */
function ScanOverlay() {
  const reduceMotion = useReducedMotion();

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div aria-hidden className="absolute inset-0 bg-[#05070c]/35" />

      {/* A lit edge with a fading trail, dragged down the frame and back up. */}
      <motion.div
        aria-hidden
        className="absolute inset-x-0"
        initial={{ top: "0%" }}
        animate={reduceMotion ? { top: "50%" } : { top: ["0%", "100%", "0%"] }}
        transition={{ duration: 3, ease: "easeInOut", repeat: Infinity }}
      >
        <div className="h-28 -translate-y-full bg-gradient-to-t from-cyan-300/30 to-transparent" />
        <div className="h-px bg-cyan-200 shadow-[0_0_16px_4px_rgba(34,211,238,0.7)]" />
      </motion.div>

      <p
        role="status"
        className="absolute top-4 left-4 inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-400/15 px-3 py-1.5 text-[11px] font-medium text-cyan-100 backdrop-blur-sm"
      >
        <Loader2 aria-hidden className="size-3.5 animate-spin" />
        Scanning frame…
      </p>
    </div>
  );
}

function PreviewPanel({
  file,
  previewUrl,
  annotatedUrl,
  analyzing,
}: {
  file: File | null;
  previewUrl: string | null;
  annotatedUrl: string | null;
  analyzing: boolean;
}) {
  const isVideo = file?.type.startsWith("video/") ?? false;

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-black/50 lg:aspect-auto lg:h-full lg:min-h-[440px]">
      {annotatedUrl ? (
        <Image
          src={annotatedUrl}
          alt={`Cracks detected in ${file?.name ?? "the inspected frame"}, boxed by the model`}
          fill
          unoptimized
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-contain"
        />
      ) : previewUrl ? (
        isVideo ? (
          <video
            src={previewUrl}
            controls
            loop
            muted
            playsInline
            className="size-full object-contain"
          />
        ) : (
          <Image
            src={previewUrl}
            alt={`Uploaded inspection frame: ${file?.name ?? "scan"}`}
            fill
            unoptimized
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-contain"
          />
        )
      ) : (
        <>
          <Image
            src="/bridge-bg.webp"
            alt="Reference frame of the bridge under inspection"
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover object-center"
          />
          <div aria-hidden className="absolute inset-0 bg-[#05070c]/45" />

          {/* Placeholder detection so the split view reads correctly before an upload */}
          <div
            aria-hidden
            className="absolute top-[34%] left-[44%] h-[26%] w-[24%] rounded-md border-2 border-red-400/80 shadow-[0_0_26px_rgba(248,113,113,0.5)]"
          >
            <span className="absolute -top-6 left-0 rounded bg-red-500/90 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
              crack · 94%
            </span>
          </div>

          <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#05070c] to-transparent px-5 pt-10 pb-4 text-xs text-slate-400">
            No frame loaded — drop an image or video above to inspect it here.
          </p>
        </>
      )}

      {analyzing ? <ScanOverlay /> : null}
    </div>
  );
}

function WeatherPanel({ weather }: { weather: string | null }) {
  return (
    <motion.div
      variants={item}
      className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-lg"
    >
      <h3 className="text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
        Site conditions
      </h3>

      {weather ? (
        <div className="mt-4 flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-sky-300/25 bg-sky-400/10 text-sky-200">
            <CloudRain className="size-5" />
          </span>
          <p className="text-sm leading-relaxed text-slate-200">{weather}</p>
        </div>
      ) : (
        <>
          <div className="mt-4 flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-sky-300/25 bg-sky-400/10 text-sky-200">
              <CloudRain className="size-5" />
            </span>
            <div>
              <p className="text-2xl leading-none font-semibold text-white">
                {WEATHER.temperature}°C
              </p>
              <p className="mt-1 text-xs text-slate-400">{WEATHER.condition}</p>
            </div>
          </div>

          <dl className="mt-5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-2 text-slate-400">
                <Droplets className="size-3.5 text-sky-300" />
                Humidity
              </dt>
              <dd className="font-medium text-white">{WEATHER.humidity}%</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-2 text-slate-400">
                <Wind className="size-3.5 text-sky-300" />
                Wind
              </dt>
              <dd className="font-medium text-white">{WEATHER.wind} km/h</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-2 text-slate-400">
                <Thermometer className="size-3.5 text-sky-300" />
                Deck temp.
              </dt>
              <dd className="font-medium text-white">{WEATHER.temperature + 4}°C</dd>
            </div>
          </dl>

          <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-relaxed text-slate-400">
            {WEATHER.note}
          </p>
        </>
      )}
    </motion.div>
  );
}

function FindingsPanel({ reason, action }: { reason: string; action: string }) {
  return (
    <motion.div
      variants={item}
      className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-lg"
    >
      <div className="space-y-5">
        <div>
          <h3 className="flex items-center gap-2 text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
            <AlertTriangle className="size-3.5 text-red-300" />
            Reason
          </h3>
          <p className="mt-2 border-l-2 border-red-400/60 pl-3 text-sm leading-relaxed text-slate-200">
            {reason}
          </p>
        </div>

        <div>
          <h3 className="flex items-center gap-2 text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
            <Wrench className="size-3.5 text-cyan-300" />
            Action
          </h3>
          <p className="mt-2 border-l-2 border-cyan-300/60 pl-3 text-sm leading-relaxed text-slate-200">
            {action}
          </p>
        </div>
      </div>
    </motion.div>
  );
}

export default function DashboardPage() {
  const [scan, setScan] = useState<{ file: File; url: string } | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [analyzedAt, setAnalyzedAt] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const objectUrl = useRef<string | null>(null);

  // Object URLs must be revoked or the dropped file is held in memory forever.
  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  function handleFile(next: File | null) {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    // A new frame invalidates the verdict that belonged to the previous one.
    setResult(null);
    setAnalyzedAt(null);
    setError(null);
    if (!next) {
      setScan(null);
      return;
    }
    const url = URL.createObjectURL(next);
    objectUrl.current = url;
    setScan({ file: next, url });
  }

  async function handleAnalyze() {
    if (!scan || analyzing) return;

    setAnalyzing(true);
    setError(null);

    const body = new FormData();
    body.append("file", scan.file, scan.file.name);

    try {
      const response = await fetch(`${API_BASE}/analyze`, { method: "POST", body });
      if (!response.ok) {
        // FastAPI reports failures as {"detail": "..."}.
        const failure = (await response.json().catch(() => null)) as { detail?: string } | null;
        throw new Error(failure?.detail ?? `Analysis failed with HTTP ${response.status}.`);
      }

      const data = (await response.json()) as AnalysisResult;
      setResult(data);
      setAnalyzedAt(
        `Today, ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
      );
    } catch (cause) {
      setResult(null);
      setError(
        cause instanceof TypeError
          ? `Could not reach the analysis API at ${API_BASE}. Start it with "uvicorn backend.main:app --port 8000".`
          : (cause as Error).message,
      );
    } finally {
      setAnalyzing(false);
    }
  }

  // Real verdict once an analysis lands, the sample verdict before that.
  const priority = result ? toPriority(result.priority) : SAMPLE.priority;
  const reason = result
    ? result.reason || "The model returned no reason for this verdict."
    : SAMPLE.reason;
  const action = result
    ? result.action || "The model returned no action for this verdict."
    : SAMPLE.action;
  const annotatedUrl = result ? assetUrl(result.annotated_image_url) : null;
  const risk = RISK_STYLES[priority];

  return (
    <>
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-4 py-5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="grid size-9 place-items-center rounded-xl border border-white/20 bg-white/10 text-xs font-bold text-cyan-200 lg:hidden"
          >
            CS
          </Link>
          <div>
            <h1 className="text-lg font-semibold text-white sm:text-xl">Command Center</h1>
            <p className="max-w-xs truncate text-xs text-slate-400">
              {scan?.file.name ?? SAMPLE.asset}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-slate-300">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/80" />
              <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
            </span>
            Live inspection
          </span>
          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-slate-400">
            {analyzedAt ?? "No scan yet"}
          </span>
        </div>
      </header>

      <main className="relative z-10 w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <UploadZone file={scan?.file ?? null} onFile={handleFile} />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {scan ? (
              <>
                Ready to inspect <span className="text-slate-300">{scan.file.name}</span>.
              </>
            ) : (
              "Drop a frame above to enable analysis."
            )}
          </p>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!scan || analyzing}
            className="inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-gradient-to-r from-cyan-400 to-sky-500 px-6 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_12px_40px_-14px_rgba(34,211,238,0.9)] transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070c] focus-visible:outline-none disabled:cursor-not-allowed disabled:border-white/15 disabled:bg-white/5 disabled:bg-none disabled:text-slate-500 disabled:shadow-none"
          >
            {analyzing ? (
              <Loader2 aria-hidden className="size-4 animate-spin" />
            ) : (
              <ScanLine aria-hidden className="size-4" />
            )}
            {analyzing ? "Analyzing…" : "Analyze"}
          </button>
        </div>

        {error ? (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-200"
          >
            {error}
          </p>
        ) : null}

        <motion.section
          variants={panel}
          initial="hidden"
          animate="show"
          className="mt-6 grid gap-5 lg:grid-cols-2"
        >
          {/* Left: the frame that was inspected, annotated once the API answers */}
          <motion.div variants={item} className="min-w-0">
            <PreviewPanel
              file={scan?.file ?? null}
              previewUrl={scan?.url ?? null}
              annotatedUrl={annotatedUrl}
              analyzing={analyzing}
            />
          </motion.div>

          {/* Right: gauge, weather and the written verdict */}
          <div className="grid min-w-0 content-start gap-5">
            <motion.div
              variants={item}
              className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-lg"
            >
              <h2 className="text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
                Risk assessment
              </h2>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
                <RiskGauge priority={priority} size={190} />

                <dl className="min-w-36 flex-1 space-y-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Priority</dt>
                    <dd className="mt-1">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] uppercase ${risk.badge}`}
                      >
                        {priority}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Frame</dt>
                    <dd className="mt-0.5 truncate text-sm font-medium text-white">
                      {scan?.file.name ?? "Reference frame"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Analyzed</dt>
                    <dd className="mt-0.5 text-sm font-medium text-white">
                      {analyzedAt ?? "—"}
                    </dd>
                  </div>
                </dl>
              </div>
            </motion.div>

            <WeatherPanel weather={result?.weather ?? null} />
            <FindingsPanel reason={reason} action={action} />
          </div>
        </motion.section>
      </main>
    </>
  );

}
