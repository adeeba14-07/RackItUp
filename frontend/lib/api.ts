/**
 * The FastAPI analysis service, and the shapes it answers with.
 *
 * Read from `NEXT_PUBLIC_API_URL` (set in `frontend/.env.local`) so the
 * dashboard can be pointed at a deployed API without touching the components.
 * Next inlines the value at build time, so a rebuild is needed after changing
 * it. The trailing slash is trimmed because every call site appends its own.
 */
export const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "");

/** One box the model drew, in original-image pixels. */
export type Detection = {
  bbox: [number, number, number, number];
  confidence: number;
  class_name: string;
};

/** How many cracks fell into each size bucket. */
export type Severity = { severe: number; moderate: number; minor: number };

/** Conditions at the site. `source` says whether they were measured or mocked. */
export type Weather = {
  description: string;
  temperature_c: number | null;
  humidity_pct: number | null;
  wind_kph: number | null;
  source: "live" | "mock";
};

/** The asset the frame belongs to, echoed back from the form. */
export type Structure = {
  name: string;
  type: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
};

/** Exactly what `POST /analyze` answers with. */
export type AnalysisResult = {
  scan_id: string;
  timestamp: string;
  annotated_image_base64: string;
  priority: string;
  risk_score: number;
  engine: string;
  reason: string;
  action: string;
  crack_count: number;
  severity: Severity;
  detections: Detection[];
  image_width: number;
  image_height: number;
  structure: Structure;
  weather: Weather;
};

/** Training metrics, or null when the checkpoint has none worth printing. */
export type ModelMetrics = {
  precision?: number;
  recall?: number;
  map50?: number;
};

/** `GET /health`. */
export type Health = {
  status: string;
  model?: {
    name: string;
    weights: string;
    quadrants: number;
    confidence_threshold: number;
  };
  metrics: ModelMetrics | null;
};

/**
 * Resolve a stored asset reference into something an `<img>`/`<Image>` can load.
 *
 * Absolute URLs, `data:` and `blob:` values are returned untouched — a data URL
 * is already self-contained, so prefixing the API host onto it would corrupt it.
 * Only a root-relative path still needs the API host in front.
 */
export function assetUrl(path: string): string {
  if (/^(https?:\/\/|data:|blob:)/i.test(path)) return path;
  return `${API_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
}

/**
 * `/analyze` returns the annotated frame as bare base64, so it survives the
 * ephemeral filesystem on Render. This turns it into a `src` value.
 *
 * A value that is already a data URL is passed through, which is what a scan row
 * written by the previous release holds.
 */
export function annotatedDataUrl(base64: string): string {
  if (base64.startsWith("data:")) return base64;
  return `data:image/jpeg;base64,${base64}`;
}

/**
 * Ask the analysis service whether it is up.
 *
 * Resolves to `null` when it cannot be reached, so a caller can render
 * "Offline" without having to tell a network failure from a timeout.
 */
export async function fetchHealth(signal?: AbortSignal): Promise<Health | null> {
  try {
    const response = await fetch(`${API_BASE}/health`, { signal, cache: "no-store" });
    if (!response.ok) return null;
    return (await response.json()) as Health;
  } catch {
    return null;
  }
}
