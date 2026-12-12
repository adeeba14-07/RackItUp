import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

/**
 * Signs the user out server-side so the session cookies are cleared even when
 * JavaScript is not involved. The form in `components/SignOutButton.tsx` posts
 * here and the browser lands back on the login page.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
}
