import type { Metadata } from "next";

import LoginForm from "./LoginForm";

export const metadata: Metadata = {
  title: "Sign in — CrackSight",
  description: "Sign in to CrackSight to inspect your structural scans.",
};

/**
 * The page reads `?error=` and `?next=`, so it renders per request rather than
 * being prerendered into a static shell.
 */
export const instant = false;

/** Only same-origin, absolute paths are allowed as a post-login destination. */
function safeNext(next: string | undefined) {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/dashboard";
  return next;
}

/**
 * Server entry for `/login`. The query string is read here and handed to the
 * client form as props, so the form needs neither an effect nor a
 * `useSearchParams` Suspense boundary, and the markup is still server rendered.
 */
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;

  return (
    <LoginForm
      key={error ?? "no-error"}
      initialError={error}
      initialNext={safeNext(typeof params.next === "string" ? params.next : undefined)}
    />
  );
}
