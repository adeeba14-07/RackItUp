import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

/** Only same-origin, absolute paths are allowed as a post-login destination. */
function safeNext(next: string | null) {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/dashboard";
  return next;
}

/**
 * Finishes the OAuth handshake: Supabase sends the browser back here with a
 * `code`, which is exchanged for a session cookie. Email confirmation links
 * land here too when `emailRedirectTo` points at this route.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));
  const denied = searchParams.get("error_description") ?? searchParams.get("error");

  const failure = (message: string) =>
    NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(message)}`, request.url),
    );

  if (denied) return failure(denied);
  if (!code) return failure("That sign-in link was missing its code. Please try again.");

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) return failure(error.message);

  return NextResponse.redirect(new URL(next, request.url));
}
