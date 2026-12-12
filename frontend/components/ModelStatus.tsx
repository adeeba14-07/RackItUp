"use client";

import { useEffect, useState } from "react";
import { Activity, RefreshCw, ShieldAlert } from "lucide-react";

import { fetchHealth, type Health } from "@/lib/api";

/** `null` health means the API could not be reached at all. */
type State = { status: "loading" } | { status: "ready"; health: Health | null };

/**
 * The model panel in the sidebar.
 *
 * Everything it prints comes from `GET /health`: the model name, the sweep and
 * the confidence threshold. Accuracy is only shown when the backend reports
 * real training metrics — this checkpoint has none, so the row stays hidden
 * rather than advertising a number nobody measured.
 */
export default function ModelStatus() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    fetchHealth(controller.signal).then((health) => {
      if (controller.signal.aborted) return;
      setState({ status: "ready", health });
    });

    return () => controller.abort();
  }, [attempt]);

  if (state.status === "loading") {
    return (
      <div className="rounded-xl border border-white/10 bg-white/5 p-3">
        <div className="flex items-center gap-2 text-[11px] font-medium tracking-[0.16em] text-slate-400 uppercase">
          <RefreshCw className="size-3.5 animate-spin" />
          Checking model
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">Asking /health…</p>
      </div>
    );
  }

  const health = state.health;
  const online = health !== null;
  const model = health?.model;
  const metrics = health?.metrics ?? null;

  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-3">
      <div
        className={`flex items-center gap-2 text-[11px] font-medium tracking-[0.16em] uppercase ${
          online ? "text-emerald-300" : "text-red-300"
        }`}
      >
        {online ? <Activity className="size-3.5" /> : <ShieldAlert className="size-3.5" />}
        Model {online ? "online" : "offline"}
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
        {online && model
          ? `${model.name} · ${model.quadrants}-quadrant sweep · conf ≥ ${model.confidence_threshold}`
          : "The analysis API is not reachable. Start it with \"uvicorn backend.main:app --port 8000\"."}
      </p>

      {online && metrics ? (
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
          {typeof metrics.precision === "number"
            ? `Precision ${(metrics.precision * 100).toFixed(1)}%`
            : null}
          {typeof metrics.recall === "number"
            ? ` · Recall ${(metrics.recall * 100).toFixed(1)}%`
            : null}
          {typeof metrics.map50 === "number"
            ? ` · mAP@50 ${(metrics.map50 * 100).toFixed(1)}%`
            : null}
        </p>
      ) : null}

      {!online ? (
        <button
          type="button"
          onClick={() => {
            setState({ status: "loading" });
            setAttempt((value) => value + 1);
          }}
          className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-slate-400 underline-offset-2 transition-colors hover:text-cyan-200 hover:underline"
        >
          <RefreshCw className="size-3" />
          Retry
        </button>
      ) : null}
    </div>
  );
}
