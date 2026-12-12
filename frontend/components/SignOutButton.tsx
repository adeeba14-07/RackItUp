"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2, LogOut } from "lucide-react";

/**
 * Clears the Supabase session through the `/auth/signout` route handler, which
 * is the only place that can drop the server-set cookies. The form still works
 * without JavaScript; the fetch path only adds the spinner.
 */
export default function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setPending(true);
    setError(null);

    try {
      const response = await fetch("/auth/signout", { method: "POST", redirect: "follow" });
      if (!response.ok) throw new Error(`Sign out failed (${response.status}).`);

      router.replace("/login");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign out failed.");
      setPending(false);
    }
  }

  return (
    <form action="/auth/signout" method="post" onSubmit={handleSubmit} className="mt-3">
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-cyan-300/30 hover:bg-white/10 hover:text-cyan-100 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : <LogOut className="size-3.5" />}
        {pending ? "Signing out…" : "Log out"}
      </button>

      {error ? (
        <p role="alert" className="mt-2 text-[11px] leading-relaxed text-rose-300">
          {error}
        </p>
      ) : null}
    </form>
  );
}
