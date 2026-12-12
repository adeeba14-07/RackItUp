# Prompts for OxCode

Paste these one at a time into the OxCode chat, in your project folder. Read what it changes before you approve,
run the app after each one, and let OxCode make the commit.

---

## Prompt 1: add the new landing page

```
I added a folder called cracksight-landing at the project root. Inside it, the folder landing contains a finished
scroll-driven landing page (Landing.tsx, markup.js, scene.js, landing.css, and two .d.ts files).

Do this:
1. Copy cracksight-landing/landing into components/landing (use src/components/landing if this project uses src).
2. Make the home page (app/page.tsx or src/app/page.tsx) render the Landing component from it. Do not change
   the /login or /dashboard routes.
3. In landing/markup.js, make sure LINKS.login and LINKS.app match this project's real routes.
4. Do not edit scene.js or landing.css.
5. Run npm run build and fix any TypeScript or ESLint errors without changing how the landing page looks.
6. Run the dev server and check http://localhost:3000 has no console errors.
7. Commit with the message "feat: scroll-driven bridge landing page" and push.
```

---

## Prompt 2: make login real (stops the fake login and the stuck "Connecting...")

First, do this yourself in the browser: open DevTools (F12), click "Continue with Google", and look at the
Console and Network tabs. The error message there tells you why it hangs. It is usually a missing key or a provider
that is not turned on.

```
The login page currently does not really sign anyone in (the Google button stays on "Connecting..."). Replace
any simulated login with real authentication using Supabase Auth.

First inspect the existing login page, auth code and environment variable names (do not print any secret values) and
tell me what is there and what is missing.

Then implement:
- Install @supabase/supabase-js and @supabase/ssr.
- Environment variables NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local and as names only in .env.example.
- Email and password sign up and sign in.
- "Continue with Google" using signInWithOAuth, plus an /auth/callback route that finishes the sign in.
- Sign out.
- Middleware that protects /dashboard and any /scan routes and sends signed-out users to /login, and sends signed-in users
  who open /login to /dashboard.
- Real error messages and loading states. Remove any setTimeout, hardcoded redirect or fake user.
- Show the signed-in user's real email (or name) in the dashboard sidebar instead of any hardcoded name.
Keep the current login page design. Run it, test it, and commit in small steps.
```

Settings you must do yourself (OxCode cannot click these for you):
1. supabase.com, New project. Copy the Project URL and the anon key into `.env.local`.
2. Authentication, Providers: turn on Email. Turn on Google.
3. Google Cloud Console: create an OAuth client (Web). Put Supabase's callback URL (shown on the Google provider page) in
   "Authorized redirect URIs". Publish the consent screen (move it out of "Testing") or other people cannot sign in.
4. Supabase, Authentication, URL Configuration: add `http://localhost:3000/auth/callback` and your deployed address
   plus `/auth/callback` to Redirect URLs. Set Site URL to your deployed address.
5. For the hackathon, either turn off "Confirm email" or set up your own email sender. Supabase's built-in email is limited.

---

## Prompt 3: remove every hardcoded value from the dashboard

```
The dashboard shows hardcoded data. Find every hardcoded value and replace it with real data. I can see these now:
- Structure name "Forth Bridge - North Girder, Span 7"
- User "Inspector Azzam / Field Engineer"
- Model status "YOLOv8 - 4-quadrant sweep - 94% recall"
- Risk gauge 100 and "URGENT", "Reference frame", "Analyzed"
- Weather card: 18C, Light rain, humidity 82%, wind 24 km/h, deck temp 22C
- The Reason and Action paragraphs
- A "CRACK - 94%" box that is drawn even when no image is loaded
Search the whole frontend for any others.

Rules:
- Show no result until the backend returns one. Before an upload, show a clear empty state.
- Structure name, structure type and location (or latitude and longitude) come from a form the user fills in.
- Weather comes from the backend for those coordinates.
- Boxes, confidences, crack count and severity come from the backend response, with boxes scaled to the displayed image.
- Priority, risk score, reason and action come from the backend response. Also show which engine produced them
  ("Rules engine" or "Adaption model"), taken from a field in the response.
- The model status panel calls the backend /health route and shows Online or Offline. Show accuracy numbers only if the
  backend has real metrics from training; otherwise hide them.
- The list of past inspections comes from the scans table in Supabase for the signed-in user.
- Add loading, progress and error states.

Before changing anything, read the backend code and tell me the real shape of its analyze response. Adapt the frontend
to it. If a field the UI needs does not exist, add it to the backend. Run the full flow with a real image and commit
in small steps.
```

If you want a /demo page, store one real result you generated yourself as a saved file and label it "Sample result" on
the screen. Do not present sample numbers as live output.

---

## Prompt 4: honest model labelling

```
The Adaption model is not connected yet, so the app uses the rules-based fallback. Make this honest everywhere:
- The backend response includes "engine": "rules" or "engine": "adaption".
- The UI shows the engine name next to the priority.
- Nothing on the site says "powered by Adaption" unless the engine is actually "adaption".
- Make the switch depend on environment variables (ADAPTION_API_KEY and ADAPTION_MODEL_ID). If either is missing, use rules.
```

---

## Prompt 5: deploy on Render (no Docker)

```
Prepare this project for deployment on Render without Docker.

Backend (FastAPI): add requirements.txt with pinned versions (use opencv-python-headless and the CPU build of
PyTorch or ONNX runtime). Start command: uvicorn main:app --host 0.0.0.0 --port $PORT. Add a /health route.
Read the model file location and all keys from environment variables. Add CORS for the frontend origin read from an
environment variable. Do not commit model files, videos or .env.

Frontend (Next.js): make sure npm run build passes. Read the backend address from NEXT_PUBLIC_API_URL.

Write DEPLOY.md with the exact Render settings (service type, build command, start command, environment variable names)
for both services.
```

Notes:
- A free Render web service sleeps when idle, and the first request after sleeping is slow. Before every test and demo,
  open `/health` to wake it, and use a free uptime monitor to ping it every few minutes. Check Render's current free-tier limits.
- A big model plus PyTorch may not fit in a small free instance. If the build or start fails on memory, export the model
  to ONNX and use onnxruntime, or move to a paid instance.
