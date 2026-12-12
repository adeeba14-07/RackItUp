import type { Metadata } from "next";

import LoginForm from "../login/LoginForm";

export const metadata: Metadata = {
  title: "Create your account — CrackSight",
  description: "Create a CrackSight account to start inspecting structures.",
};

/**
 * Reads `?error=` and `?next=`, so it renders per request rather than being
 * prerendered into a static shell.
 */
export const instant = false;

/** Only same-origin, absolute paths are allowed as a post-signup destination. */
function safeNext(next: string | undefined) {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/dashboard";
  return next;
}

/**
 * Sign-up is the same glass form as `/login`, opened in sign-up mode: the title
 * reads "Create your account" and a Full Name field is added above the email.
 */
export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;

  return (
    <LoginForm
      key={error ?? "no-error"}
      initialError={error}
      initialMode="signup"
      initialNext={safeNext(typeof params.next === "string" ? params.next : undefined)}
    />
  );
}
