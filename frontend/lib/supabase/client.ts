"use client";

import { createBrowserClient } from "@supabase/ssr";

import { supabaseEnv } from "./env";

/**
 * Supabase client for the browser, used by the login form.
 *
 * In a browser `createBrowserClient` caches its first instance and silently
 * ignores the options of every later call, so a second call cannot be given a
 * token. A caller that must act as the signed-in user passes that user's access
 * token instead: `isSingleton: false` returns an uncached client whose requests
 * carry it as `Authorization: Bearer …`, which is what makes PostgREST run the
 * statement as `authenticated` rather than as `anon`.
 */
export function createClient(accessToken?: string) {
  const { url, anonKey } = supabaseEnv();

  if (!accessToken) {
    return createBrowserClient(url, anonKey);
  }

  return createBrowserClient(url, anonKey, {
    isSingleton: false,
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}
