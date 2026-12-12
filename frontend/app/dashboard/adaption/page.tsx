import Link from "next/link";
import { ArrowLeft, ExternalLink, Sparkles } from "lucide-react";

/**
 * Adaption's advanced analysis runs on its own deployment, so this screen is a
 * frame around it rather than a reimplementation. The query string read here is
 * what the dashboard hands over from the last `/analyze` response.
 */
export const instant = false;

const ADAPTION_URL = "https://cracksight.adaptionlabs.app/";

/** `?severity=` is one word and `?weather=` one phrase; anything longer is junk. */
const MAX_LENGTH = { severity: 40, weather: 80 } as const;

type SearchParams = { [key: string]: string | string[] | undefined };

/**
 * Read one query value as a short, printable string.
 *
 * The value is interpolated into a URL the browser then loads, so control
 * characters are stripped and the length is capped. An absent or repeated
 * parameter reads as the first value, or as nothing.
 */
function readParam(value: string | string[] | undefined, max: number) {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);
}

export default async function AdaptionPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const severity = readParam(params.severity, MAX_LENGTH.severity);
  const weather = readParam(params.weather, MAX_LENGTH.weather);

  // URLSearchParams does the escaping, so "light rain" survives the trip intact.
  const target = new URL(ADAPTION_URL);
  if (severity) target.searchParams.set("severity", severity);
  if (weather) target.searchParams.set("weather", weather);
  const src = target.toString();

  return (
    <>
      <header className="relative z-10 border-b border-white/10 px-4 py-5 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition-colors hover:text-cyan-200 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
            >
              <ArrowLeft className="size-3.5" />
              Command Center
            </Link>

            <h1 className="mt-3 flex items-center gap-2 text-lg font-semibold text-white sm:text-xl">
              <Sparkles aria-hidden className="size-4 text-cyan-300" />
              Advanced AI analysis
            </h1>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-400">
              Adaption&apos;s model reviews the same frame with the crack severity and
              site weather carried across from your last scan.
            </p>
          </div>

          <a
            href={src}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-slate-300 transition-colors hover:border-cyan-300/40 hover:text-cyan-200 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
          >
            <ExternalLink aria-hidden className="size-3" />
            Open in a new tab
          </a>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {severity ? (
            <span className="rounded-full border border-red-400/30 bg-red-400/10 px-2.5 py-1 text-[10px] font-medium text-red-200">
              severity: {severity}
            </span>
          ) : null}
          {weather ? (
            <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-2.5 py-1 text-[10px] font-medium text-sky-200">
              weather: {weather}
            </span>
          ) : null}
          {!severity && !weather ? (
            <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] text-slate-400">
              No scan context — run an analysis first to pass severity and weather
            </span>
          ) : null}
        </div>
      </header>

      <main className="relative z-10 flex w-full max-w-7xl flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex min-h-[70vh] flex-1 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
          <iframe
            src={src}
            title="CrackSight advanced analysis by Adaption"
            className="h-full min-h-[70vh] w-full flex-1 border-0 bg-[#05070c]"
            allow="clipboard-write; fullscreen"
          />
        </div>

        <p className="mt-3 text-[11px] text-slate-500">
          Blank panel? The provider may refuse to be embedded — use{" "}
          <a href={src} target="_blank" rel="noreferrer" className="text-cyan-300 hover:underline">
            Open in a new tab
          </a>
          .
        </p>
      </main>
    </>
  );
}
