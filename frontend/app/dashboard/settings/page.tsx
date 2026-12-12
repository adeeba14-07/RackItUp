"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Check, Loader2, Mail, User } from "lucide-react";

import { createClient } from "@/lib/supabase/client";

/** The signed-in account, as Supabase reports it. */
type Profile = { name: string; email: string };

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; profile: Profile };

const INPUT_CLASS =
  "w-full rounded-xl border border-white/15 bg-white/5 py-3 pr-4 pl-11 text-sm text-white placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-300/25 focus:outline-none disabled:opacity-60";

export default function SettingsPage() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let alive = true;

    async function loadProfile() {
      const supabase = createClient();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (!alive) return;

      if (error) {
        setState({ status: "error", message: error.message });
        return;
      }
      if (!user) {
        setState({ status: "error", message: "You are signed out. Sign in again to edit your profile." });
        return;
      }

      const metadata = user.user_metadata ?? {};
      const fullName =
        (typeof metadata.full_name === "string" && metadata.full_name.trim()) ||
        (typeof metadata.name === "string" && metadata.name.trim()) ||
        "";

      setName(fullName);
      setState({ status: "ready", profile: { name: fullName, email: user.email ?? "" } });
    }

    void loadProfile();
    return () => {
      alive = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const trimmed = name.trim();
    if (!trimmed) {
      setNotice({ tone: "error", text: "A display name is required." });
      return;
    }

    setSaving(true);
    setNotice(null);

    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ data: { full_name: trimmed } });

    setSaving(false);
    setNotice(
      error
        ? { tone: "error", text: `Could not save your profile: ${error.message}` }
        : { tone: "ok", text: "Profile saved to your account." },
    );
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
          The profile attached to your account. It is the name shown in the sidebar and on
          every scan you record.
        </p>
      </header>

      <main className="relative z-10 w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {state.status === "loading" ? (
          <div className="rounded-2xl border border-white/20 bg-white/10 p-7 backdrop-blur-lg">
            <span role="status" className="inline-flex items-center gap-2 text-sm text-slate-400">
              <Loader2 aria-hidden className="size-4 animate-spin" />
              Loading your profile…
            </span>
          </div>
        ) : state.status === "error" ? (
          <div
            role="alert"
            className="rounded-2xl border border-red-400/30 bg-red-500/10 p-6 text-sm leading-relaxed text-red-200"
          >
            <p className="flex items-center gap-2 font-medium">
              <AlertTriangle aria-hidden className="size-4" />
              Could not load your profile
            </p>
            <p className="mt-2 text-xs">{state.message}</p>
          </div>
        ) : (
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
                      setNotice(null);
                    }}
                    disabled={saving}
                    placeholder="Your display name"
                    className={INPUT_CLASS}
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
                    readOnly
                    value={state.profile.email}
                    aria-describedby="email-hint"
                    className={`${INPUT_CLASS} text-slate-300`}
                  />
                </div>
                <p id="email-hint" className="mt-2 text-[11px] leading-relaxed text-slate-500">
                  Changing your email needs a confirmation link, so it is managed in Supabase
                  Auth rather than here.
                </p>
              </div>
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

              <p
                role="status"
                aria-live="polite"
                className={`text-xs ${
                  notice?.tone === "error" ? "text-red-300" : "text-slate-400"
                }`}
              >
                {notice ? notice.text : "Saved to your Supabase account."}
              </p>
            </div>
          </form>
        )}
      </main>
    </>
  );
}
