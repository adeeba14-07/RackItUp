"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
} from "framer-motion";

export type Priority = "Low" | "Medium" | "High" | "Urgent";

type RiskStyle = {
  /** Ring colour, reused for the glow and the centre label. */
  color: string;
  /** Percentage of the ring that fills at this level. */
  fill: number;
  /** Tailwind text colour for labels outside the gauge. */
  text: string;
  /** Tailwind border + background + text for badges at this level. */
  badge: string;
};

/** One source of truth for the four risk levels, so callers can reuse the colours. */
export const RISK_STYLES: Record<Priority, RiskStyle> = {
  Low: {
    color: "#22c55e",
    fill: 25,
    text: "text-emerald-300",
    badge: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  },
  Medium: {
    color: "#eab308",
    fill: 50,
    text: "text-yellow-300",
    badge: "border-yellow-400/30 bg-yellow-400/10 text-yellow-300",
  },
  High: {
    color: "#f97316",
    fill: 75,
    text: "text-orange-300",
    badge: "border-orange-400/30 bg-orange-400/10 text-orange-300",
  },
  Urgent: {
    color: "#ef4444",
    fill: 100,
    text: "text-red-300",
    badge: "border-red-400/30 bg-red-400/10 text-red-300",
  },
};

/** Cubic-bezier "expo out" — matches the landing and login pages. */
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** How long the ring takes to sweep to its value. */
const SWEEP_SECONDS = 1.4;

type RiskGaugeProps = {
  priority: Priority;
  /**
   * The real 0-100 score from the API. When omitted the ring falls back to the
   * nominal fill for the level, which is what the badge alone can tell us.
   */
  score?: number;
  /** Outer diameter in pixels. */
  size?: number;
  /** Ring thickness in pixels. */
  thickness?: number;
  className?: string;
};

export default function RiskGauge({
  priority,
  score,
  size = 220,
  thickness = 16,
  className,
}: RiskGaugeProps) {
  const reduceMotion = useReducedMotion();
  const { color, fill, text } = RISK_STYLES[priority];
  const value = score ?? fill;

  // The radius runs through the middle of the stroke, so the glow is never clipped.
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - value / 100);

  // The number counts up in step with the ring. The motion value owns the
  // animation; state only receives the rounded value it needs to print.
  const dial = useMotionValue(0);
  const [display, setDisplay] = useState(0);
  useMotionValueEvent(dial, "change", (current) => setDisplay(Math.round(current)));

  useEffect(() => {
    if (reduceMotion) {
      dial.set(value);
      return;
    }
    const controls = animate(dial, value, { duration: SWEEP_SECONDS, ease: EASE });
    return () => controls.stop();
  }, [value, reduceMotion, dial]);

  return (
    <motion.div
      className={clsx("relative inline-grid place-items-center", className)}
      style={{ width: size, height: size }}
      initial={reduceMotion ? false : { opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.7, ease: EASE }}
    >
      {/* Breathing halo behind the dial, tinted by the current risk level */}
      <motion.div
        aria-hidden
        className="absolute inset-0 rounded-full blur-2xl"
        style={{ background: `radial-gradient(circle, ${color}55 0%, transparent 68%)` }}
        animate={reduceMotion ? undefined : { opacity: [0.45, 0.85, 0.45], scale: [0.94, 1.05, 0.94] }}
        transition={{ duration: 4.5, ease: "easeInOut", repeat: Infinity }}
      />

      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        role="img"
        aria-label={`${priority} risk, ${value} out of 100`}
        className="relative -rotate-90"
      >
        {/* Track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={thickness}
          className="gauge-track"
        />
        {/* Inner hairline for a dial-like depth */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius - thickness}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={1}
          className="gauge-track"
        />
        {/* Value arc */}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset, stroke: color }}
          transition={{ duration: reduceMotion ? 0 : SWEEP_SECONDS, ease: EASE }}
          style={{
            filter: `drop-shadow(0 0 8px ${color}) drop-shadow(0 0 22px ${color}80)`,
          }}
        />
      </svg>

      {/* Centre readout */}
      <div
        aria-hidden
        className="absolute inset-0 grid place-content-center justify-items-center text-center"
      >
        <span className="text-[10px] font-medium tracking-[0.24em] text-slate-500 uppercase">
          Risk
        </span>
        <span
          className="mt-0.5 font-semibold tabular-nums text-white"
          style={{ fontSize: size * 0.22, lineHeight: 1.1 }}
        >
          {display}
        </span>
        <span
          className={clsx("mt-1 text-[11px] font-semibold tracking-[0.2em] uppercase", text)}
        >
          {priority}
        </span>
      </div>
    </motion.div>
  );
}
