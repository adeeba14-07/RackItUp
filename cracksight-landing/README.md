# CrackSight landing page (drop-in for Next.js)

A scroll-driven bridge scene. As you scroll, the sky runs dawn -> day -> golden hour -> dusk -> night,
the sun sets between the towers, the bridge lights come on, and a scanner frame travels along the deck.
Also included: dither explosion (on load and when you click the hero), cursor follow text, word-by-word
headline reveal, a giant scroll-linked "CRACKSIGHT" outline, and liquid-glass cards.

No new npm packages. It is plain React + CSS + a little JavaScript.

## 1. See it first (no setup)
Unzip, then double-click `preview.html`. It opens in your browser. Scroll slowly.

## 2. Put it in your Next.js app
1. Copy the `landing` folder into your project, for example `components/landing`
   (or `src/components/landing` if your project uses `src`).
2. Open your home page file (`app/page.tsx` or `src/app/page.tsx`) and render it
   (see `page.example.tsx`):

   ```tsx
   import Landing from '@/components/landing/Landing';
   export default function Home() { return <Landing />; }
   ```
   If `@/` does not work in your project, use a relative path such as `../components/landing/Landing`.
3. Open `landing/markup.js` and check the `LINKS` at the top. `login` and `app` must match your real routes
   (you have `/login` and `/dashboard`).
4. Run `npm run dev`, open http://localhost:3000, then run `npm run build` once to be sure it compiles.

## 3. Change the words
Everything you read on the page is in `landing/markup.js`. Edit the text there. Add `data-split` to a heading
for the word-by-word reveal, and `data-follow="Some label"` to anything that should show a follow label.

## 4. Change the look
- Sky colours for each time of day: `RAW` at the top of `landing/scene.js`.
- Bridge shape and size: the `bridgeShape` and `tower` functions in `scene.js`.
- Glass: `.cs-glass` in `landing/landing.css`.
- Dither size and speed: `cell` and `dur` inside `Dither()` in `scene.js`.

## 5. Notes
- Every CSS class starts with `cs-`, so it will not clash with your Tailwind or other styles.
- It respects "reduce motion" and hides the cursor label on touch screens.
- The bending-light glass effect only works in Chromium browsers (Chrome, Edge). Other browsers show plain frosted glass.
- This only replaces the front page. Your /login and /dashboard pages are not touched.
- Dashboard data and the working login are separate jobs. See `OXCODE_PROMPTS.md`.

## 6. If you are going for the Best Build with OxCode prize
Do not paste these files in by hand and commit from another tool. Give the folder to OxCode with Prompt 1 in
`OXCODE_PROMPTS.md`, and let OxCode make the commit.
