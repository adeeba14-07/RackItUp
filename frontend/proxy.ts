import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { supabaseEnv } from "./lib/supabase/env";

/**
 * Next 16 renamed the `middleware` convention to `proxy`; this file is the
 * network boundary in front of the app. It does two jobs:
 *
 *  1. refresh the Supabase session cookie (Server Components cannot write cookies)
 *  2. gate the private routes and bounce signed-in users away from `/login`
 */
const PROTECTED = ["/dashboard", "/scan"];

function isProtected(pathname: string) {
  return PROTECTED.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export async function proxy(request: NextRequest) {
  const { url, anonKey } = supabaseEnv();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  // getUser() revalidates the access token against Supabase. getSession() only
  // reads the cookie, so it must never decide access.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;

  // A redirect must still carry any cookie the refresh above just wrote.
  const redirectTo = (target: string) => {
    const redirect = NextResponse.redirect(new URL(target, request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  if (!user && isProtected(pathname)) {
    const next = encodeURIComponent(`${pathname}${search}`);
    return redirectTo(`/login?next=${next}`);
  }

  if (user && (pathname === "/login" || pathname === "/signup")) {
    return redirectTo("/dashboard");
  }

  return response;
}

export const config = {
  matcher: [
    "/dashboard",
    "/dashboard/:path*",
    "/scan",
    "/scan/:path*",
    "/login",
    "/signup",
  ],
};
