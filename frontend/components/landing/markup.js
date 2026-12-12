/* eslint-disable */
/*
  CrackSight landing page markup.
  Edit the text and links here. Nothing else needs to change.
*/
(function (factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else window.CrackSightMarkup = factory();
})(function () {
  // ---- change these if your routes are different ----
  var LINKS = {
    login: '/login',
    app: '/dashboard',
  };

  var markup = [
    // SVG filter used for the "liquid glass" refraction on Chromium browsers
    '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">',
    '  <defs>',
    '    <filter id="cs-refract" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">',
    '      <feTurbulence type="fractalNoise" baseFrequency="0.012 0.018" numOctaves="2" seed="7" result="noise"/>',
    '      <feGaussianBlur in="noise" stdDeviation="2" result="soft"/>',
    '      <feDisplacementMap in="SourceGraphic" in2="soft" scale="26" xChannelSelector="R" yChannelSelector="G"/>',
    '    </filter>',
    '  </defs>',
    '</svg>',

    '<div class="cs-scene" data-scene aria-hidden="true"></div>',
    '<canvas class="cs-dither" data-dither aria-hidden="true"></canvas>',
    '<div class="cs-bigword" data-bigword aria-hidden="true">CRACKSIGHT</div>',
    '<div class="cs-shade" aria-hidden="true"></div>',

    // ---------- NAV ----------
    '<header class="cs-nav cs-glass" data-nav>',
    '  <a class="cs-logo" href="#top" data-follow="Top"><span class="cs-logo-mark"><svg class="cs-logo-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/></svg></span><span class="cs-logo-text">CrackSight</span></a>',
    '  <nav class="cs-nav-links" aria-label="Sections">',
    '    <a href="#how" data-follow="How it works">How it works</a>',
    '    <a href="#tech" data-follow="The technology">Technology</a>',
    '    <a href="#who" data-follow="Who it is for">Who it is for</a>',
    '  </nav>',
    '  <div class="cs-nav-cta">',
    '    <a class="cs-btn cs-btn--ghost" href="' + LINKS.login + '" data-follow="Sign in">Sign in</a>',
    '    <a class="cs-btn cs-btn--primary" href="' + LINKS.app + '" data-follow="Open app">Open dashboard</a>',
    '  </div>',
    '</header>',

    // ---------- PHASE INDICATOR ----------
    '<aside class="cs-phase" aria-hidden="true">',
    '  <div class="cs-phase-track"><div class="cs-phase-fill" data-progress-fill></div></div>',
    '  <div class="cs-phase-label" data-phase>Dawn</div>',
    '</aside>',

    '<main class="cs-main">',

    // ---------- HERO ----------
    '<section id="top" class="cs-sec cs-hero" data-hero>',
    '  <div class="cs-hero-inner">',
    '    <div class="cs-eyebrow cs-reveal"><span class="cs-dot"></span>Structural AI inspection</div>',
    '    <h1 class="cs-title cs-reveal" data-follow="Click for a burst">CrackSight</h1>',
    '    <p class="cs-tagline cs-reveal" data-split>See the unseen. Secure the structure.</p>',
    '    <p class="cs-sub cs-reveal">Upload a drone video or a photo of a bridge or building. CrackSight finds the cracks, checks the weather, and tells you what to repair first.</p>',
    '    <div class="cs-cta cs-reveal">',
    '      <a class="cs-btn cs-btn--primary cs-btn--lg" href="' + LINKS.login + '" data-follow="Start now">Start inspecting</a>',
    '      <a class="cs-btn cs-btn--ghost cs-btn--lg" href="#how" data-follow="Scroll down">See how it works</a>',
    '    </div>',
    '  </div>',
    '  <div class="cs-scroll-cue" aria-hidden="true"><span>Scroll to watch the day pass</span><i></i></div>',
    '</section>',

    // ---------- PROBLEM ----------
    '<section id="problem" class="cs-sec">',
    '  <div class="cs-card cs-glass cs-glass--refract cs-wide cs-reveal" data-follow="Move to shine">',
    '    <div class="cs-kicker">The problem</div>',
    '    <h2 class="cs-h2" data-split>Cracks grow quietly.</h2>',
    '    <p class="cs-lead">Bridges, flyovers and buildings are checked by people walking, climbing and squinting. Full inspections are slow and expensive, so many structures wait. Monsoon rain, heat and heavy traffic keep working on a crack in the meantime.</p>',
    '    <p class="cs-lead">The question is never just "is there a crack?" It is "which one do we fix first?"</p>',
    '  </div>',
    '</section>',

    // ---------- HOW IT WORKS ----------
    '<section id="how" class="cs-sec">',
    '  <div class="cs-col">',
    '    <div class="cs-kicker cs-reveal">How it works</div>',
    '    <h2 class="cs-h2 cs-reveal" data-split>Three steps from footage to a decision.</h2>',
    '    <div class="cs-grid3">',
    '      <article class="cs-card cs-glass cs-reveal" data-follow="Step 1">',
    '        <div class="cs-step">01</div>',
    '        <h3>Upload</h3>',
    '        <p>Drop in a drone video or a close-up photo. Tell CrackSight what the structure is and where it stands.</p>',
    '      </article>',
    '      <article class="cs-card cs-glass cs-reveal" data-follow="Step 2">',
    '        <div class="cs-step">02</div>',
    '        <h3>Detect</h3>',
    '        <p>A YOLOv8 model scans every frame, draws a box around each crack, and counts each one once.</p>',
    '      </article>',
    '      <article class="cs-card cs-glass cs-reveal" data-follow="Step 3">',
    '        <div class="cs-step">03</div>',
    '        <h3>Prioritise</h3>',
    '        <p>Crack severity and live weather become a repair priority, a plain-language reason and a recommended action.</p>',
    '      </article>',
    '    </div>',
    '  </div>',
    '</section>',

    // ---------- TECHNOLOGY ----------
    '<section id="tech" class="cs-sec">',
    '  <div class="cs-col">',
    '    <div class="cs-kicker cs-reveal">The technology</div>',
    '    <h2 class="cs-h2 cs-reveal" data-split>Eyes, weather and judgement.</h2>',
    '    <div class="cs-grid3">',
    '      <article class="cs-card cs-glass cs-glass--refract cs-reveal" data-follow="The Eyes">',
    '        <h3>The Eyes</h3>',
    '        <p>YOLOv8 object detection, trained on public crack datasets, finds cracks in photos and drone video.</p>',
    '      </article>',
    '      <article class="cs-card cs-glass cs-reveal" data-follow="The Weather">',
    '        <h3>The Weather</h3>',
    '        <p>Rainfall, temperature and humidity at the site are fetched live, because water and heat decide how fast a crack grows.</p>',
    '      </article>',
    '      <article class="cs-card cs-glass cs-reveal" data-follow="The Brain">',
    '        <h3>The Brain</h3>',
    '        <p>A priority model turns severity and conditions into a clear level, a reason and an action. Rules keep it transparent.</p>',
    '      </article>',
    '    </div>',
    '    <p class="cs-note cs-reveal">CrackSight is a triage aid. A qualified engineer should confirm every finding.</p>',
    '  </div>',
    '</section>',

    // ---------- WHO ----------
    '<section id="who" class="cs-sec">',
    '  <div class="cs-col">',
    '    <div class="cs-kicker cs-reveal">Who it is for</div>',
    '    <h2 class="cs-h2 cs-reveal" data-split>Built for the people who walk the structure.</h2>',
    '    <div class="cs-grid3">',
    '      <article class="cs-card cs-glass cs-reveal" data-follow="Engineers"><h3>City and state engineers</h3><p>A fast first pass across many bridges and flyovers, so inspection time goes where it matters.</p></article>',
    '      <article class="cs-card cs-glass cs-reveal" data-follow="Contractors"><h3>Contractors</h3><p>Photograph the work, flag problems early, and hand over a report with evidence.</p></article>',
    '      <article class="cs-card cs-glass cs-reveal" data-follow="Societies"><h3>Housing societies</h3><p>Understand a cracked wall or beam before it becomes an expensive surprise.</p></article>',
    '    </div>',
    '  </div>',
    '</section>',

    // ---------- CTA ----------
    '<section id="start" class="cs-sec cs-end">',
    '  <div class="cs-card cs-glass cs-glass--refract cs-wide cs-center cs-reveal" data-follow="Let us begin">',
    '    <h2 class="cs-h2" data-split>Inspect your first structure.</h2>',
    '    <p class="cs-lead">Create an account, upload a clip, and get a priority in minutes.</p>',
    '    <div class="cs-cta cs-cta--center">',
    '      <a class="cs-btn cs-btn--primary cs-btn--lg" href="' + LINKS.login + '" data-follow="Sign in">Sign in</a>',
    '      <a class="cs-btn cs-btn--ghost cs-btn--lg" href="' + LINKS.app + '" data-follow="Dashboard">Open dashboard</a>',
    '    </div>',
    '  </div>',
    '  <footer class="cs-foot">Built for Rack It Up 2026 &middot; CrackSight is a triage aid, not a substitute for a qualified engineer.</footer>',
    '</section>',

    '</main>',

    '<div class="cs-follow" data-follow-el aria-hidden="true"><span data-follow-text></span></div>',
  ].join('\n');

  return { markup: markup, LINKS: LINKS };
});
