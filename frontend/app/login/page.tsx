"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";

/** Length of the simulated auth round-trip before the redirect fires. */
const REDIRECT_DELAY_MS = 1000;

/** Cubic-bezier "expo out" — fast start, long settle. Matches the landing page. */
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** Orbit rings drawn over the bridge photo; each sweeps at its own speed. */
const RINGS = [
  { size: 300, duration: 26, reverse: false },
  { size: 450, duration: 38, reverse: true },
  { size: 620, duration: 52, reverse: false },
];

const panel = {
  hidden: { opacity: 0, y: 32 },
  show: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.8,
      ease: EASE,
      delayChildren: 0.15,
      staggerChildren: 0.1,
    },
  },
};

const item = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
};

/** Which button started the fake request, so only that one spins. */
type Pending = "form" | "google" | null;

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className="size-4 shrink-0">
      <path
        fill="#FFC107"
        d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
      />
      <path
        fill="#FF3D00"
        d="m6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Drop a pending redirect if the page unmounts mid-spin.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const isLoading = pending !== null;

  function signIn(source: Exclude<Pending, null>) {
    if (pending) return;
    setPending(source);
    timer.current = setTimeout(() => router.push("/dashboard"), REDIRECT_DELAY_MS);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    signIn("form");
  }

  return (
    <main className="grid min-h-screen flex-1 bg-[#05070c] lg:grid-cols-2">
      {/* ── Left: glass login form ─────────────────────────────────────────── */}
      <section className="relative flex flex-col justify-center overflow-hidden px-5 py-12 sm:px-10 lg:py-16">
        {/* The bridge sits behind the glass card — blurred and darkened so the form reads */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <Image
            src="/bridge-bg.webp"
            alt=""
            fill
            priority
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="scale-110 object-cover object-center blur-md"
          />
          <div className="absolute inset-0 bg-[#05070c]/80" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#05070c] via-transparent to-[#05070c]" />
        </div>

        {/* Soft cyan blooms so the flat panel isn't dead space */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-28 -left-24 size-[420px] rounded-full bg-cyan-400/10 blur-[130px]" />
          <div className="absolute -right-20 -bottom-32 size-[380px] rounded-full bg-sky-500/10 blur-[130px]" />
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <Link
            href="/"
            className="group inline-flex items-center gap-2 rounded-full text-sm text-slate-400 transition-colors hover:text-cyan-200 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
          >
            <ArrowLeft className="size-4 transition-transform duration-300 group-hover:-translate-x-1" />
            Back to home
          </Link>

          <div className="mt-9 flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl border border-white/20 bg-white/10 text-xs font-bold text-cyan-200 backdrop-blur-md">
              CS
            </span>
            <span className="bg-gradient-to-r from-white to-cyan-400 bg-clip-text text-lg font-semibold tracking-tight text-transparent">
              CrackSight
            </span>
          </div>

          <motion.div
            variants={panel}
            initial="hidden"
            animate="show"
            className="relative mt-6 rounded-[1.75rem] border border-white/20 bg-white/10 p-7 shadow-[0_24px_80px_-28px_rgba(34,211,238,0.4)] backdrop-blur-lg sm:p-9"
          >
            {/* Glass edge highlight */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent"
            />

            <motion.h1 variants={item} className="text-2xl font-semibold text-white">
              Welcome back
            </motion.h1>
            <motion.p variants={item} className="mt-2 text-sm text-slate-300/80">
              Sign in to inspect your latest structural scans.
            </motion.p>

            <motion.div variants={item} className="mt-7">
              <button
                type="button"
                onClick={() => signIn("google")}
                disabled={isLoading}
                className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/20 bg-white/5 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending === "google" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <GoogleIcon />
                )}
                {pending === "google" ? "Connecting…" : "Sign in with Google"}
              </button>
            </motion.div>

            <motion.div variants={item} className="my-6 flex items-center gap-3">
              <span className="h-px flex-1 bg-white/15" />
              <span className="text-[11px] tracking-[0.16em] text-slate-400 uppercase">
                or use email
              </span>
              <span className="h-px flex-1 bg-white/15" />
            </motion.div>

            <form onSubmit={handleSubmit} noValidate>
              <motion.div variants={item} className="space-y-5">
                <div>
                  <label
                    htmlFor="email"
                    className="mb-2 block text-[11px] font-medium tracking-[0.16em] text-slate-300 uppercase"
                  >
                    Email
                  </label>
                  <div className="relative">
                    <Mail
                      aria-hidden
                      className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="inspector@cracksight.ai"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      disabled={isLoading}
                      className="w-full rounded-xl border border-white/15 bg-white/5 py-3 pr-4 pl-11 text-sm text-white placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-300/25 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-baseline justify-between">
                    <label
                      htmlFor="password"
                      className="block text-[11px] font-medium tracking-[0.16em] text-slate-300 uppercase"
                    >
                      Password
                    </label>
                    <Link
                      href="/"
                      className="text-[11px] text-cyan-200/80 transition-colors hover:text-cyan-200"
                    >
                      Forgot?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock
                      aria-hidden
                      className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      disabled={isLoading}
                      className="w-full rounded-xl border border-white/15 bg-white/5 py-3 pr-11 pl-11 text-sm text-white placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-300/25 focus:outline-none disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition-colors hover:text-cyan-200 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="relative">
                  {/* Glow behind the submit button */}
                  <div
                    aria-hidden
                    className="absolute -inset-1.5 rounded-xl bg-cyan-400/35 blur-lg motion-safe:animate-pulse"
                  />
                  <button
                    type="submit"
                    disabled={isLoading}
                    aria-busy={pending === "form"}
                    className="relative inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-cyan-300 to-sky-500 px-6 py-3.5 text-sm font-semibold text-slate-950 shadow-[0_0_28px_rgba(34,211,238,0.45)] transition-all duration-300 hover:shadow-[0_0_44px_rgba(34,211,238,0.7)] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070c] focus-visible:outline-none disabled:cursor-not-allowed disabled:brightness-95"
                  >
                    {pending === "form" ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Signing in…
                      </>
                    ) : (
                      "Login"
                    )}
                  </button>
                </div>
              </motion.div>
            </form>

            <motion.p variants={item} className="mt-6 text-center text-xs text-slate-400">
              No account yet?{" "}
              <Link href="/" className="text-cyan-200 transition-colors hover:text-cyan-100">
                Request access
              </Link>
            </motion.p>
          </motion.div>
        </div>
      </section>

      {/* ── Right: cropped bridge photo with a slow abstract loop ──────────── */}
      <section className="relative hidden overflow-hidden border-l border-white/10 lg:block">
        <motion.div
          className="absolute inset-0"
          initial={{ scale: 1.06, x: 0, y: 0 }}
          animate={{ scale: 1.2, x: -20, y: -12 }}
          transition={{
            duration: 24,
            ease: "easeInOut",
            repeat: Infinity,
            repeatType: "reverse",
          }}
        >
          <Image
            src="/bridge-bg.webp"
            alt="Steel truss bridge spanning a calm estuary at dusk"
            fill
            sizes="50vw"
            className="object-cover object-center"
          />
        </motion.div>

        {/* Grade so the photo stays dark and the left edge blends into the form */}
        <div aria-hidden className="absolute inset-0 bg-[#05070c]/55" />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-r from-[#05070c] via-[#05070c]/35 to-transparent"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-[#05070c] via-transparent to-[#05070c]/60"
        />

        {/* Abstract loop: orbiting arcs and a breathing cyan core */}
        <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
          <motion.div
            className="absolute size-52 rounded-full bg-cyan-300/20 blur-3xl"
            animate={{ opacity: [0.35, 0.8, 0.35], scale: [0.94, 1.08, 0.94] }}
            transition={{ duration: 9, ease: "easeInOut", repeat: Infinity }}
          />
          {RINGS.map((ring) => (
            <motion.div
              key={ring.size}
              className="absolute rounded-full border border-cyan-200/15 border-t-cyan-200/70"
              style={{ width: ring.size, height: ring.size }}
              animate={{ rotate: ring.reverse ? -360 : 360 }}
              transition={{ duration: ring.duration, ease: "linear", repeat: Infinity }}
            />
          ))}
        </div>

        {/* Caption over the photo */}
        <div className="relative z-10 flex h-full flex-col justify-end p-10 xl:p-14">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-[11px] font-medium tracking-[0.18em] text-cyan-100/90 uppercase backdrop-blur-md">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-cyan-300/80" />
              <span className="relative inline-flex size-1.5 rounded-full bg-cyan-300" />
            </span>
            Structural AI Inspection
          </span>
          <p className="mt-5 max-w-sm text-2xl leading-snug font-medium text-white">
            Every crack tells a story before the structure does.
          </p>
          <p className="mt-3 max-w-sm text-sm text-slate-300/80">
            YOLOv8 inspection across overlapping quadrants — hairline fractures caught
            before they become failures.
          </p>
        </div>
      </section>
    </main>
  );
}
