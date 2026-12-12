/**
 * The two public Supabase values, read from `frontend/.env.local` and inlined
 * into the bundle at build time.
 *
 * Throwing a readable error here beats handing `undefined` to the SDK, which
 * otherwise fails much later as an opaque 401 from the REST endpoint.
 */
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in frontend/.env.local, then restart the dev server.",
    );
  }

  return { url, anonKey };
}
