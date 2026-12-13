"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  Aperture,
  Camera,
  CheckCircle2,
  CloudRain,
  Droplets,
  Loader2,
  MapPin,
  ScanLine,
  ShieldAlert,
  Sparkles,
  Thermometer,
  UploadCloud,
  VideoOff,
  Wind,
  Wrench,
  X,
} from "lucide-react";

import RiskGauge, { RISK_STYLES, type Priority } from "@/components/RiskGauge";
import { API_BASE, annotatedDataUrl, type AnalysisResult, type Detection, type Structure, type Weather } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";

/** Cubic-bezier "expo out" — matches the landing and login pages. */
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** The four levels the rules engine answers with. */
const PRIORITY_LEVELS: Priority[] = ["Low", "Medium", "High", "Urgent"];

/**
 * How long the dashboard waits for /analyze before giving up.
 *
 * A cold Render instance can spend the better part of a minute booting and
 * loading the YOLO weights, and the nine-tile pass is slow on top of that.
 * The browser's own patience is shorter than that, so the request carries an
 * explicit deadline instead of failing while the backend is still working.
 */
const ANALYZE_TIMEOUT_MS = 60_000;

/** Offered in the structure form. The backend stores whatever it is sent. */
const STRUCTURE_TYPES = [
  "Road Bridge",
  "Rail Bridge",
  "Flyover",
  "Building",
  "Dam",
  "Tower",
  "Other",
];

/**
 * The API answers with one of the four levels; an unparsable reply lands in the
 * middle rather than crashing the dial.
 */
function toPriority(value: string): Priority {
  const normalised = value.trim().toLowerCase();
  return PRIORITY_LEVELS.find((level) => level.toLowerCase() === normalised) ?? "Medium";
}

/** What the user types before an analysis exists. */
type StructureForm = {
  name: string;
  type: string;
  location: string;
};

const EMPTY_FORM: StructureForm = {
  name: "",
  type: STRUCTURE_TYPES[0],
  location: "",
};

/** A dropped file plus the pixel size the browser reported for it. */
type Scan = { file: File; url: string; width: number; height: number };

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

/** A dropped file is a video when the browser says so, or when its name does. */
function isVideoFile(file: File) {
  return (
    file.type.startsWith("video/") || /\.(mp4|mov|m4v|avi|webm|mkv)$/i.test(file.name)
  );
}

/** `2026-03-12T09:41:07+00:00` → `12 Mar 2026, 09:41`; unparsable values pass through. */
function formatStamp(timestamp: string) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;

  return date.toLocaleString([], {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Where the "Run Advanced AI Analysis" button sends the browser. */
const ADAPTION_APP_URL = "https://cracksight.adaptionlabs.app/";

/**
 * The Adaption form asks for the structure's age and has no field for it on our
 * side, so every handoff carries this fixed value.
 */
const ADAPTION_STRUCTURE_AGE = 47;

/**
 * The paragraph the Adaption form is meant to receive, matching its fields:
 * "Structure Identity: North girder, span 7. Structure Type: Road Bridge.
 *  Age: 47. Crack Severity: 5 Severe cracks. Environmental Conditions: light rain."
 *
 * `dominant` is the bucket holding the most cracks and names the severity; the
 * count is the total across all three buckets.
 */
function scanSummary(result: AnalysisResult, dominant: keyof AnalysisResult["severity"] | null) {
  const severity =
    result.crack_count === 0 || !dominant
      ? "no cracks detected"
      : `${result.crack_count} ${dominant[0].toUpperCase()}${dominant.slice(1)} crack${
          result.crack_count === 1 ? "" : "s"
        }`;

  return (
    `Structure Identity: ${result.structure.name}. ` +
    `Structure Type: ${result.structure.type}. ` +
    `Age: ${ADAPTION_STRUCTURE_AGE}. ` +
    `Crack Severity: ${severity}. ` +
    `Environmental Conditions: ${result.weather.description}.`
  );
}

const INPUT_CLASS =
  "w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-300/25 focus:outline-none disabled:opacity-60";

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-[10px] font-medium tracking-[0.16em] text-slate-400 uppercase"
      >
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{hint}</p> : null}
    </div>
  );
}

/** The site details the analysis is run against. */
function StructureFormFields({
  value,
  onChange,
  disabled,
}: {
  value: StructureForm;
  onChange: (next: StructureForm) => void;
  disabled: boolean;
}) {
  const set = (patch: Partial<StructureForm>) => onChange({ ...value, ...patch });

  return (
    <div className="rounded-2xl border border-white/15 bg-white/[0.04] p-5 backdrop-blur-lg">
      <h2 className="text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
        Structure under inspection
      </h2>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field id="structure-name" label="Structure name">
          <input
            id="structure-name"
            name="structure-name"
            type="text"
            required
            value={value.name}
            onChange={(event) => set({ name: event.target.value })}
            disabled={disabled}
            placeholder="North girder, span 7"
            className={INPUT_CLASS}
          />
        </Field>

        <Field id="structure-type" label="Structure type">
          <select
            id="structure-type"
            name="structure-type"
            value={value.type}
            onChange={(event) => set({ type: event.target.value })}
            disabled={disabled}
            className={INPUT_CLASS}
          >
            {STRUCTURE_TYPES.map((type) => (
              <option key={type} value={type} className="bg-[#0b1220]">
                {type}
              </option>
            ))}
          </select>
        </Field>

        <div className="sm:col-span-2">
          <Field
            id="structure-location"
            label="Location"
            hint="City or site name — CrackSight looks up the weather here."
          >
            <input
              id="structure-location"
              name="structure-location"
              type="text"
              value={value.location}
              onChange={(event) => set({ location: event.target.value })}
              disabled={disabled}
              placeholder="South Queensferry, Scotland"
              className={INPUT_CLASS}
            />
          </Field>
        </div>
      </div>
    </div>
  );
}

function UploadZone({
  file,
  onFile,
  disabled,
}: {
  file: File | null;
  onFile: (file: File | null) => void;
  disabled: boolean;
}) {
  const [dragging, setDragging] = useState(false);

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) onFile(dropped);
  }

  return (
    <label
      htmlFor="scan-file"
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      aria-disabled={disabled}
      className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
        disabled
          ? "cursor-not-allowed border-white/10 bg-white/[0.02] opacity-60"
          : dragging
            ? "border-cyan-300/70 bg-cyan-400/10"
            : "border-white/20 bg-white/[0.03] hover:border-cyan-300/40 hover:bg-white/[0.05]"
      }`}
    >
      <input
        id="scan-file"
        type="file"
        accept="image/*,video/*"
        disabled={disabled}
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
        {file ? "Drop another frame to replace" : "Drop a frame to inspect"}
      </p>
      <p className="mt-2 max-w-sm text-sm text-slate-400">
        Bridge frames or close-up crack shots. JPG, PNG, WEBP, BMP or TIFF — or an
        MP4/MOV video, inspected from its first frame.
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

/**
 * Live camera capture.
 *
 * Opens the webcam, shows the feed, and turns the current frame into a `File` so
 * it travels the same path as an uploaded image — `onCapture` is the page's
 * `handleFile`, so the preview, the dimensions probe and the analysis are shared.
 */
function CameraCapture({
  onCapture,
  disabled,
}: {
  onCapture: (file: File) => void;
  disabled: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [live, setLive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setLive(false);
  }

  // A stream left running keeps the camera light on after the page is gone.
  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    },
    [],
  );

  async function startCamera() {
    if (starting || live) return;
    setCameraError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "This browser exposes no camera on this page. The camera needs HTTPS or localhost — a plain http:// address blocks it.",
      );
      return;
    }

    setStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setLive(true);
      await videoRef.current?.play().catch(() => {});
    } catch (cause) {
      const name = (cause as Error)?.name ?? "";
      setCameraError(
        name === "NotAllowedError"
          ? "Camera permission was refused. Allow it in this site's browser settings, then try again."
          : name === "NotFoundError"
            ? "No camera was found on this device."
            : `Could not start the camera: ${(cause as Error)?.message || name}`,
      );
    } finally {
      setStarting(false);
    }
  }

  async function captureFrame() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError("The camera has not produced a frame yet. Give it a moment, then capture.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      setCameraError("This browser could not draw the frame to a canvas.");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92),
    );
    if (!blob) {
      setCameraError("The captured frame could not be encoded as a JPEG.");
      return;
    }

    setCameraError(null);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    onCapture(new File([blob], `camera-${stamp}.jpg`, { type: "image/jpeg" }));
  }

  return (
    <div className="rounded-2xl border border-white/15 bg-white/[0.04] p-5 backdrop-blur-lg">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
            Live camera
          </h2>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            No photo to hand? Point a webcam at the structure and capture the frame
            instead of uploading one.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={startCamera}
            disabled={disabled || starting || live}
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-cyan-300/40 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070c] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {starting ? (
              <Loader2 aria-hidden className="size-4 animate-spin text-cyan-300" />
            ) : (
              <Camera aria-hidden className="size-4 text-cyan-300" />
            )}
            {starting ? "Starting…" : live ? "Camera on" : "Use Live Camera"}
          </button>

          {live ? (
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:border-red-400/40 hover:text-white focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
            >
              <VideoOff aria-hidden className="size-4" />
              Stop camera
            </button>
          ) : null}
        </div>
      </div>

      {cameraError ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-200"
        >
          {cameraError}
        </p>
      ) : null}

      {/* Kept mounted while hidden so the stream always has an element to attach to. */}
      <div className={live ? "mt-4" : "hidden"}>
        <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="block h-auto w-full"
          />
        </div>

        <button
          type="button"
          onClick={captureFrame}
          disabled={disabled}
          className="mt-3 inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-gradient-to-r from-cyan-400 to-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_12px_40px_-14px_rgba(34,211,238,0.9)] transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:border-white/15 disabled:bg-white/5 disabled:bg-none disabled:text-slate-500 disabled:shadow-none"
        >
          <Aperture aria-hidden className="size-4" />
          Capture Frame
        </button>
      </div>
    </div>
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

/** Empty panel used before the API has answered anything. */
function EmptyCard({
  title,
  text,
  icon,
}: {
  title: string;
  text: string;
  icon?: ReactNode;
}) {
  return (
    <motion.div
      variants={item}
      className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-lg"
    >
      <h3 className="text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
        {title}
      </h3>
      <div className="mt-4 flex items-start gap-3">
        {icon ? (
          <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-500">
            {icon}
          </span>
        ) : null}
        <p className="text-sm leading-relaxed text-slate-400">{text}</p>
      </div>
    </motion.div>
  );
}

/** Boxes from the response, positioned as percentages of the displayed frame. */
function DetectionOverlay({
  detections,
  width,
  height,
}: {
  detections: Detection[];
  width: number;
  height: number;
}) {
  if (!width || !height) return null;

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {detections.map((detection, index) => {
        const [x1, y1, x2, y2] = detection.bbox;
        return (
          <div
            key={`${index}-${x1}-${y1}`}
            className="absolute rounded-[2px] border-2 border-red-400 shadow-[0_0_18px_rgba(248,113,113,0.55)]"
            style={{
              left: `${(x1 / width) * 100}%`,
              top: `${(y1 / height) * 100}%`,
              width: `${((x2 - x1) / width) * 100}%`,
              height: `${((y2 - y1) / height) * 100}%`,
            }}
          >
            <span className="absolute top-0 left-0 bg-red-500/90 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
              {detection.class_name} · {Math.round(detection.confidence * 100)}%
            </span>
          </div>
        );
      })}
    </div>
  );
}

function PreviewPanel({
  scan,
  result,
  analyzing,
}: {
  scan: Scan | null;
  result: AnalysisResult | null;
  analyzing: boolean;
}) {
  if (!scan) {
    return (
      <div className="grid aspect-[4/3] w-full place-items-center rounded-2xl border-2 border-dashed border-white/15 bg-white/[0.02] px-6 py-16 text-center lg:aspect-auto lg:h-full lg:min-h-[440px]">
        <div>
          <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-white/10 bg-white/5 text-slate-500">
            <ScanLine aria-hidden className="size-6" />
          </span>
          <p className="mt-4 text-sm font-medium text-white">No frame loaded</p>
          <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-slate-400">
            Drop a frame above and run the analysis. The boxes, their confidences and the
            verdict appear here once the API answers.
          </p>
        </div>
      </div>
    );
  }

  const width = result?.image_width || scan.width;
  const height = result?.image_height || scan.height;
  const isVideo = isVideoFile(scan.file);

  return (
    <div className="relative grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-2xl border border-white/10 bg-black/50 lg:aspect-auto lg:h-full lg:min-h-[440px]">
      <div className="relative max-h-full">
        {isVideo ? (
          <video
            src={scan.url}
            aria-label={`Uploaded inspection video: ${scan.file.name}`}
            muted
            playsInline
            preload="metadata"
            className="block h-auto max-h-[min(72vh,640px)] w-auto max-w-full object-contain"
          />
        ) : (
          <Image
            src={scan.url}
            alt={`Uploaded inspection frame: ${scan.file.name}`}
            width={width || 1200}
            height={height || 800}
            unoptimized
            className="block h-auto max-h-[min(72vh,640px)] w-auto max-w-full object-contain"
          />
        )}
        {result && !analyzing ? (
          <DetectionOverlay
            detections={result.detections}
            width={result.image_width}
            height={result.image_height}
          />
        ) : null}
      </div>

      {analyzing ? <ScanOverlay /> : null}

      {result && !analyzing ? (
        <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#05070c] via-[#05070c]/80 to-transparent px-5 pt-10 pb-3 text-[11px] text-slate-300">
          {result.crack_count === 0
            ? "No cracks detected in this frame."
            : `${result.crack_count} detection${result.crack_count === 1 ? "" : "s"} drawn from the API response · frame ${result.image_width}×${result.image_height}`}
        </p>
      ) : null}
    </div>
  );
}

/** One line of the weather card. */
function WeatherRow({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex items-center gap-2 text-slate-400">
        <span className="text-sky-300">{icon}</span>
        {label}
      </dt>
      <dd className="font-medium text-white">{value}</dd>
    </div>
  );
}

function WeatherPanel({ weather }: { weather: Weather | null }) {
  if (!weather) {
    return (
      <EmptyCard
        title="Site conditions"
        icon={<CloudRain className="size-5" />}
        text="Weather is fetched for the structure's coordinates when an analysis runs."
      />
    );
  }

  const mocked = weather.source === "mock";

  return (
    <motion.div
      variants={item}
      className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-lg"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
          Site conditions
        </h3>
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium tracking-[0.1em] uppercase ${
            mocked
              ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
              : "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
          }`}
        >
          {mocked ? "Fallback" : "Live"}
        </span>
      </div>

      <div className="mt-4 flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-sky-300/25 bg-sky-400/10 text-sky-200">
          <CloudRain aria-hidden className="size-5" />
        </span>
        <div>
          {weather.temperature_c !== null ? (
            <p className="text-2xl leading-none font-semibold text-white">
              {weather.temperature_c.toFixed(1)}°C
            </p>
          ) : null}
          <p className={`text-xs text-slate-400 ${weather.temperature_c !== null ? "mt-1" : ""}`}>
            {weather.description}
          </p>
        </div>
      </div>

      {weather.humidity_pct !== null || weather.wind_kph !== null ? (
        <dl className="mt-5 space-y-2.5 text-xs">
          {weather.humidity_pct !== null ? (
            <WeatherRow
              icon={<Droplets className="size-3.5" />}
              label="Humidity"
              value={`${weather.humidity_pct}%`}
            />
          ) : null}
          {weather.wind_kph !== null ? (
            <WeatherRow
              icon={<Wind className="size-3.5" />}
              label="Wind"
              value={`${weather.wind_kph.toFixed(1)} km/h`}
            />
          ) : null}
          {weather.temperature_c !== null ? (
            <WeatherRow
              icon={<Thermometer className="size-3.5" />}
              label="Temperature"
              value={`${weather.temperature_c.toFixed(1)} °C`}
            />
          ) : null}
        </dl>
      ) : null}

      {mocked ? (
        <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-relaxed text-amber-200/80">
          The live lookup failed, so this verdict was scored against the fallback sentence
          above. Treat the conditions as unverified.
        </p>
      ) : null}
    </motion.div>
  );
}

function FindingsPanel({ result }: { result: AnalysisResult }) {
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
            {result.reason || "The engine returned no reason for this verdict."}
          </p>
        </div>

        <div>
          <h3 className="flex items-center gap-2 text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
            <Wrench className="size-3.5 text-cyan-300" />
            Action
          </h3>
          <p className="mt-2 border-l-2 border-cyan-300/60 pl-3 text-sm leading-relaxed text-slate-200">
            {result.action || "The engine returned no action for this verdict."}
          </p>
        </div>
      </div>
    </motion.div>
  );
}

/** Gauge, priority and the facts the verdict was made from. */
function RiskPanel({ result }: { result: AnalysisResult | null }) {
  if (!result) {
    return (
      <EmptyCard
        title="Risk assessment"
        icon={<ShieldAlert className="size-5" />}
        text="No verdict yet. The gauge, priority, reason and action appear only after the API has scored a frame."
      />
    );
  }

  const priority = toPriority(result.priority);
  const risk = RISK_STYLES[priority];
  const structure: Structure = result.structure;

  return (
    <motion.div
      variants={item}
      className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
          Risk assessment
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-medium text-slate-300">
          <ShieldAlert aria-hidden className="size-3 text-cyan-300" />
          {result.engine}
        </span>
      </div>

      <div className="mt-3 flex flex-col items-center gap-y-5 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-6">
        <RiskGauge priority={priority} score={result.risk_score} size={190} />

        <dl className="w-full min-w-0 space-y-3 text-xs sm:min-w-36 sm:flex-1">
          <div>
            <dt className="text-slate-500">Priority</dt>
            <dd className="mt-1">
              <span
                className={`inline-block rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] uppercase ${risk.badge}`}
              >
                {result.priority}
              </span>
            </dd>
          </div>

          <div>
            <dt className="text-slate-500">Structure</dt>
            <dd className="mt-0.5 text-sm font-medium text-white">{structure.name}</dd>
            <dd className="mt-0.5 text-[11px] text-slate-400">{structure.type}</dd>
          </div>

          {structure.location || (structure.latitude !== null && structure.longitude !== null) ? (
            <div>
              <dt className="text-slate-500">Site</dt>
              <dd className="mt-0.5 flex items-start gap-1.5 text-sm font-medium text-white">
                <MapPin aria-hidden className="mt-0.5 size-3.5 shrink-0 text-slate-500" />
                <span>
                  {structure.location ||
                    `${structure.latitude?.toFixed(4)}, ${structure.longitude?.toFixed(4)}`}
                  {structure.location && structure.latitude !== null
                    ? ` · ${structure.latitude.toFixed(4)}, ${structure.longitude?.toFixed(4)}`
                    : ""}
                </span>
              </dd>
            </div>
          ) : null}

          <div>
            <dt className="text-slate-500">Cracks</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-white">
                {result.crack_count} total
              </span>
              <span className="rounded-full border border-red-400/30 bg-red-400/10 px-2 py-0.5 text-[10px] font-medium text-red-300">
                {result.severity.severe} severe
              </span>
              <span className="rounded-full border border-orange-400/30 bg-orange-400/10 px-2 py-0.5 text-[10px] font-medium text-orange-300">
                {result.severity.moderate} moderate
              </span>
              <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                {result.severity.minor} minor
              </span>
            </dd>
          </div>

          <div>
            <dt className="text-slate-500">Analyzed</dt>
            <dd className="mt-0.5 text-sm font-medium text-white">
              {formatStamp(result.timestamp)}
            </dd>
            <dd className="mt-0.5 font-mono text-[11px] text-slate-500">{result.scan_id}</dd>
          </div>
        </dl>
      </div>
    </motion.div>
  );
}
export default function DashboardPage() {
  const [form, setForm] = useState<StructureForm>(EMPTY_FORM);
  const [scan, setScan] = useState<Scan | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyNote, setHistoryNote] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: "ok" | "warn"; message: string } | null>(null);
  const objectUrl = useRef<string | null>(null);

  // Object URLs must be revoked or the dropped file is held in memory forever.
  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  // The toast is a nudge, not a record: it clears itself.
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function handleFile(next: File | null) {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    // A new frame invalidates the verdict that belonged to the previous one.
    setResult(null);
    setError(null);
    setHistoryNote(null);

    if (!next) {
      setScan(null);
      return;
    }

    const url = URL.createObjectURL(next);
    objectUrl.current = url;
    setScan({ file: next, url, width: 0, height: 0 });

    // The browser knows the frame's pixel size; the overlay needs it to place boxes.
    if (isVideoFile(next)) {
      // A video is inspected from its first frame, so that is the frame whose
      // pixel size the overlay needs — a plain Image probe never loads it.
      const videoProbe = document.createElement("video");
      videoProbe.preload = "metadata";
      videoProbe.onloadedmetadata = () => {
        setScan((current) =>
          current && current.url === url
            ? { ...current, width: videoProbe.videoWidth, height: videoProbe.videoHeight }
            : current,
        );
      };
      videoProbe.src = url;
      return;
    }

    const probe = new window.Image();
    probe.onload = () => {
      setScan((current) =>
        current && current.url === url
          ? { ...current, width: probe.naturalWidth, height: probe.naturalHeight }
          : current,
      );
    };
    probe.src = url;
  }

  /** Everything the API cannot guess: the frame, and the site it belongs to. */
  function validationError(): string | null {
    if (!scan) return "Drop a frame to inspect first.";
    if (!form.name.trim()) return "Give the structure a name before running an analysis.";

    return null;
  }

  /**
   * Write the verdict to the signed-in user's scan history.
   *
   * A failure here must not discard a verdict the API already produced, so it
   * becomes a note next to the result instead of an error.
   */
  async function saveScan(data: AnalysisResult) {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setHistoryNote("You are signed out, so this scan was not added to your history.");
        return;
      }

      // A REST request only runs as `authenticated` when it carries the user's
      // access token. With none the SDK sends the anon key instead, and PostgREST
      // answers 42501 "permission denied for table scans" — `anon` holds no
      // privilege on public.scans by design. So the session is read here and its
      // token handed to the client explicitly, instead of trusting the cached
      // client to still be holding one.
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setHistoryNote(
          "Your session has expired, so this scan was not added to your history. Sign in again and re-run the analysis.",
        );
        return;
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

      if (insertError) {
        setHistoryNote(`This scan was not saved to your history: ${insertError.message}`);
      }
    } catch (cause) {
      setHistoryNote(
        `This scan was not saved to your history: ${(cause as Error).message}`,
      );
    }
  }

  async function handleAnalyze() {
    if (analyzing) return;

    const problem = validationError();
    if (problem) {
      setError(problem);
      return;
    }
    if (!scan) return;

    setAnalyzing(true);
    setError(null);
    setHistoryNote(null);
    setResult(null);

    const body = new FormData();
    body.append("file", scan.file, scan.file.name);
    body.append("structure_name", form.name.trim());
    body.append("structure_type", form.type);
    body.append("location", form.location.trim());

    // A cold backend plus the nine-tile YOLO pass can outlast the browser's
    // default patience, so the request gets a deadline of its own.
    const controller = new AbortController();
    const deadline = window.setTimeout(() => controller.abort(), ANALYZE_TIMEOUT_MS);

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

      const data = (await response.json()) as AnalysisResult;
      setResult(data);
      await saveScan(data);
    } catch (cause) {
      setResult(null);
      setError(
        (cause as Error)?.name === "AbortError"
          ? `The analysis was still running after ${ANALYZE_TIMEOUT_MS / 1000} seconds, so the request was cancelled. The API may be warming up — try again.`
          : cause instanceof TypeError
            ? `Could not reach the analysis API at ${API_BASE}. Start it with "uvicorn backend.main:app --port 8000".`
            : (cause as Error).message,
      );
    } finally {
      window.clearTimeout(deadline);
      setAnalyzing(false);
    }
  }

  const phase = analyzing ? "Analyzing" : result ? "Complete" : "Idle";
  const phaseTone = analyzing
    ? "border-cyan-300/30 bg-cyan-400/10 text-cyan-200"
    : result
      ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
      : "border-white/15 bg-white/5 text-slate-300";

  /**
   * The bucket holding the most cracks — what the advanced model is told about.
   * `reduce` without a seed starts at "severe", so ties hand over the worse of
   * the two buckets rather than understating the damage.
   */
  const severityKey = result
    ? (["severe", "moderate", "minor"] as const).reduce((worst, key) =>
        result.severity[key] > result.severity[worst] ? key : worst,
      )
    : null;

  /**
   * Hand this scan to the advanced model: copy the summary, then open Adaption.
   *
   * The clipboard write is *started* first, while the page still has focus, and
   * the tab opens straight after, still inside the click. Awaiting the write
   * before `window.open` would drop the user gesture and the browser would treat
   * the tab as a popup; opening first would move focus off the document and the
   * copy could be refused.
   */
  async function handleAdvancedAnalysis() {
    if (!result) return;

    const copied = navigator.clipboard?.writeText(scanSummary(result, severityKey));
    window.open(ADAPTION_APP_URL, "_blank", "noopener,noreferrer");

    try {
      if (!copied) throw new Error("This browser exposes no clipboard API.");
      await copied;
      setToast({ tone: "ok", message: "Scan data copied! Paste it into the Adaption form." });
    } catch {
      setToast({
        tone: "warn",
        message: "Could not copy the scan data. Paste it into the Adaption form by hand.",
      });
    }
  }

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
              {form.name.trim() || "No structure selected"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] ${phaseTone}`}
          >
            <span className="relative flex size-1.5">
              {analyzing ? (
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-cyan-300/80" />
              ) : null}
              <span
                className={`relative inline-flex size-1.5 rounded-full ${
                  analyzing ? "bg-cyan-300" : result ? "bg-emerald-400" : "bg-slate-500"
                }`}
              />
            </span>
            {phase}
          </span>
          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-slate-400">
            {result ? formatStamp(result.timestamp) : "No scan yet"}
          </span>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid gap-4">
          <StructureFormFields value={form} onChange={setForm} disabled={analyzing} />
          <UploadZone file={scan?.file ?? null} onFile={handleFile} disabled={analyzing} />
          <CameraCapture onCapture={handleFile} disabled={analyzing} />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {analyzing ? (
              "Running YOLOv8 over nine tiles, then the rules engine…"
            ) : scan ? (
              <>
                Ready to inspect <span className="text-slate-300">{scan.file.name}</span>.
              </>
            ) : (
              "Fill in the structure, drop a frame, then run the analysis."
            )}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAdvancedAnalysis}
              disabled={!result}
              title={
                result
                  ? "Copies this scan's summary and opens the Adaption form"
                  : "Run an analysis first — there is no scan data to copy yet"
              }
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-cyan-300/40 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070c] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles aria-hidden className="size-4 text-cyan-300" />
              Run Advanced AI Analysis
            </button>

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
              {analyzing ? "Analyzing…" : "Analyze frame"}
            </button>
          </div>
        </div>

        {error ? (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-200"
          >
            {error}
          </p>
        ) : null}

        {historyNote ? (
          <p
            role="status"
            className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-200"
          >
            {historyNote}
          </p>
        ) : null}

        <motion.section
          variants={panel}
          initial="hidden"
          animate="show"
          className="mt-6 grid gap-5 xl:grid-cols-2"
        >
          {/* Left: the frame that was inspected, boxed once the API answers */}
          <motion.div variants={item} className="min-w-0">
            <PreviewPanel scan={scan} result={result} analyzing={analyzing} />
          </motion.div>

          {/* Right: gauge, weather and the written verdict */}
          <div className="grid min-w-0 content-start gap-5">
            <RiskPanel result={result} />
            <WeatherPanel weather={result?.weather ?? null} />
            {result ? (
              <FindingsPanel result={result} />
            ) : (
              <EmptyCard
                title="Reason & action"
                icon={<Wrench className="size-5" />}
                text="The engine's reasoning and recommended action appear here once a frame has been scored."
              />
            )}
          </div>
        </motion.section>
      </main>

      {toast ? (
        <div
          role={toast.tone === "ok" ? "status" : "alert"}
          className={`fixed inset-x-4 bottom-6 z-50 mx-auto flex max-w-md items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-xl ${
            toast.tone === "ok"
              ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-100"
              : "border-amber-400/30 bg-amber-500/15 text-amber-100"
          }`}
        >
          {toast.tone === "ok" ? (
            <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-300" />
          ) : (
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-300" />
          )}
          <p className="flex-1 leading-relaxed">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="-mr-1 grid size-6 shrink-0 place-items-center rounded-md opacity-70 transition-opacity hover:opacity-100"
          >
            <X aria-hidden className="size-3.5" />
          </button>
        </div>
      ) : null}
    </>
  );
}
