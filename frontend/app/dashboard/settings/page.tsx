"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Eye, EyeOff, KeyRound, Loader2, Mail, User } from "lucide-react";

/** A stand-in credential — no endpoint reads it yet. */
const DEMO_API_KEY = "cs_live_9f4c2a7e18b64d05a3c8e7f19b2d6a4c";

/** How long the simulated save round-trip takes. */
const SAVE_DELAY_MS = 700;

export default function SettingsPage() {
  const [name, setName] = useState("Inspector Azzam");
  const [email, setEmail] = useState("azzam@cracksight.ai");
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Drop a pending "saved" confirmation if the page unmounts mid-save.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setSaved(false);
    timer.current = setTimeout(() => {
      setSaving(false);
      setSaved(true);
    }, SAVE_DELAY_MS);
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

        <h1 className="mt-3 text-lg font-semibold text-white sm:text-xl">Settings</h1>
        <p className="mt-1 max-w-lg text-xs leading-relaxed text-slate-400">
          The inspector profile attached to every scan, and the key the API uses to
          identify this workspace.
        </p>
      </header>

      <main className="relative z-10 w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-lg sm:p-7"
        >
          <h2 className="text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
            Profile
          </h2>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="name"
                className="mb-2 block text-[11px] font-medium tracking-[0.16em] text-slate-300 uppercase"
              >
                Name
              </label>
              <div className="relative">
                <User
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setSaved(false);
                  }}
                  disabled={saving}
                  className="w-full rounded-xl border border-white/15 bg-white/5 py-3 pr-4 pl-11 text-sm text-white placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-300/25 focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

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
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setSaved(false);
                  }}
                  disabled={saving}
                  className="w-full rounded-xl border border-white/15 bg-white/5 py-3 pr-4 pl-11 text-sm text-white placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-300/25 focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>
          </div>

          <h2 className="mt-8 text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
            API key
          </h2>

          <div className="mt-5">
            <label
              htmlFor="api-key"
              className="mb-2 block text-[11px] font-medium tracking-[0.16em] text-slate-300 uppercase"
            >
              Secret key
            </label>
            <div className="relative">
              <KeyRound
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
              />
              <input
                id="api-key"
                name="api-key"
                type={showKey ? "text" : "password"}
                readOnly
                value={DEMO_API_KEY}
                aria-describedby="api-key-hint"
                className="w-full rounded-xl border border-white/15 bg-white/5 py-3 pr-12 pl-11 font-mono text-sm text-white focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-300/25 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((visible) => !visible)}
                aria-label={showKey ? "Hide API key" : "Show API key"}
                className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition-colors hover:text-cyan-200 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
              >
                {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <p id="api-key-hint" className="mt-2 text-[11px] leading-relaxed text-slate-500">
              Demo key — rotating it is not wired up yet.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
            <button
              type="submit"
              disabled={saving}
              aria-busy={saving}
              className="inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-gradient-to-r from-cyan-400 to-sky-500 px-6 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_12px_40px_-14px_rgba(34,211,238,0.9)] transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070c] focus-visible:outline-none disabled:cursor-not-allowed disabled:brightness-95"
            >
              {saving ? (
                <Loader2 aria-hidden className="size-4 animate-spin" />
              ) : (
                <Check aria-hidden className="size-4" />
              )}
              {saving ? "Saving…" : "Save Changes"}
            </button>

            <p role="status" aria-live="polite" className="text-xs text-slate-400">
              {saved ? "Changes saved." : "Changes are stored for this session only."}
            </p>
          </div>
        </form>
      </main>
    </>
  );
}
