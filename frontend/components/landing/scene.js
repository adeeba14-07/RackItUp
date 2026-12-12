/* eslint-disable */
/*
  CrackSight landing scene.
  - SVG bridge that stays in view while the sky runs dawn -> day -> sunset -> dusk -> night with scroll
  - Dither explosion (canvas) on load and on click in the hero
  - Follow text (cursor label) and word-by-word reveal
  No dependencies.
*/
(function (factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else window.CrackSightLanding = factory();
})(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var HORIZON = 690; // where water starts
  var DECK = 654; // top of bridge deck
  var TT = 372; // tower top
  var CT = 376; // main cable attach height
  var SAGY = 590; // main cable lowest point
  var TOWER_L = 540;
  var TOWER_R = 1060;

  // ---------- small helpers ----------
  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function hex(h) {
    h = h.replace('#', '');
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }
  function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function css(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function bezY(t, y0, yc, y1) { var u = 1 - t; return u * u * y0 + 2 * u * t * yc + t * t * y1; }

  // ---------- palettes: dawn, day, sunset, dusk, night ----------
  var RAW = [
    { p: 0.00, top: '#1b2a4d', mid: '#6b5a8e', hor: '#ffb98f', sun: '#fff1cc', glow: '#ffb98f', w0: '#46557f', w1: '#101a34', hills: '#212e50', bridge: '#131b32', cloud: '#f8b9a3', cOp: 0.55, gOp: 0.55 },
    { p: 0.30, top: '#2a6bb4', mid: '#79b1e1', hor: '#f6e8c9', sun: '#fffbe3', glow: '#fff0b8', w0: '#5b93c2', w1: '#1d4570', hills: '#557597', bridge: '#1d2b43', cloud: '#ffffff', cOp: 0.85, gOp: 0.25 },
    { p: 0.58, top: '#3b3a7c', mid: '#d8607c', hor: '#ffa44a', sun: '#ffd391', glow: '#ff8a3d', w0: '#b3506a', w1: '#2b1c42', hills: '#3b2452', bridge: '#190e2b', cloud: '#ff9b78', cOp: 0.75, gOp: 0.85 },
    { p: 0.75, top: '#171b46', mid: '#58397b', hor: '#da587b', sun: '#ffb4a0', glow: '#e0607a', w0: '#4b2e60', w1: '#130e2e', hills: '#1d1339', bridge: '#0d0820', cloud: '#b05b8c', cOp: 0.5, gOp: 0.6 },
    { p: 1.00, top: '#050818', mid: '#0b1331', hor: '#1a2852', sun: '#e8eeff', glow: '#2a3d78', w0: '#101c3d', w1: '#04060f', hills: '#070b1c', bridge: '#03050c', cloud: '#2a3a6a', cOp: 0.22, gOp: 0.25 }
  ];
  var COLOR_KEYS = ['top', 'mid', 'hor', 'sun', 'glow', 'w0', 'w1', 'hills', 'bridge', 'cloud'];
  var KEYS = RAW.map(function (k) {
    var o = { p: k.p, cOp: k.cOp, gOp: k.gOp };
    COLOR_KEYS.forEach(function (n) { o[n] = hex(k[n]); });
    return o;
  });

  function palette(p) {
    var i = 0;
    while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
    var a = KEYS[i], b = KEYS[i + 1];
    var t = smooth(0, 1, (p - a.p) / (b.p - a.p));
    var o = { cOp: lerp(a.cOp, b.cOp, t), gOp: lerp(a.gOp, b.gOp, t) };
    COLOR_KEYS.forEach(function (n) { o[n] = mix(a[n], b[n], t); });
    return o;
  }

  function sunPos(p) {
    var ks = [[0, 1150, 625], [0.30, 1010, 235], [0.58, 860, 540], [0.70, 800, 690], [0.78, 760, 790]];
    var i = 0;
    while (i < ks.length - 2 && p > ks[i + 1][0]) i++;
    var a = ks[i], b = ks[i + 1];
    var t = smooth(0, 1, (p - a[0]) / (b[0] - a[0]));
    return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }

  // ---------- bridge geometry ----------
  function tower(cx) {
    var s = '';
    s += '<rect x="' + (cx - 27) + '" y="' + TT + '" width="13" height="' + (HORIZON + 22 - TT) + '" fill="currentColor"/>';
    s += '<rect x="' + (cx + 14) + '" y="' + TT + '" width="13" height="' + (HORIZON + 22 - TT) + '" fill="currentColor"/>';
    s += '<rect x="' + (cx - 36) + '" y="' + (TT - 9) + '" width="72" height="15" rx="3" fill="currentColor"/>';
    s += '<rect x="' + (cx - 2) + '" y="' + (TT - 40) + '" width="4" height="34" fill="currentColor"/>';
    var beams = [TT + 52, TT + 112, TT + 172, TT + 232];
    for (var i = 0; i < beams.length; i++) {
      s += '<rect x="' + (cx - 27) + '" y="' + beams[i] + '" width="54" height="9" fill="currentColor"/>';
      var nextY = (i < beams.length - 1) ? beams[i + 1] : beams[i] + 52;
      s += '<path d="M' + (cx - 14) + ' ' + (beams[i] + 9) + ' L' + (cx + 14) + ' ' + nextY + ' M' + (cx + 14) + ' ' + (beams[i] + 9) + ' L' + (cx - 14) + ' ' + nextY + '" stroke="currentColor" stroke-width="3" fill="none"/>';
    }
    s += '<path d="M' + (cx - 52) + ' ' + (HORIZON - 12) + ' L' + (cx + 52) + ' ' + (HORIZON - 12) + ' L' + (cx + 42) + ' ' + (HORIZON + 24) + ' L' + (cx - 42) + ' ' + (HORIZON + 24) + ' Z" fill="currentColor"/>';
    return s;
  }

  function bridgeShape() {
    var s = '';
    // deck, truss, bottom chord
    s += '<rect x="-80" y="' + DECK + '" width="1760" height="12" fill="currentColor"/>';
    var z = 'M-80 ' + (DECK + 12), up = false;
    for (var x = -80; x <= 1680; x += 18) { z += ' L' + x + ' ' + (up ? (DECK + 12) : (DECK + 26)); up = !up; }
    s += '<path d="' + z + '" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".9"/>';
    s += '<rect x="-80" y="' + (DECK + 25) + '" width="1760" height="3" fill="currentColor"/>';
    // main and side cables
    var ctrl = 2 * SAGY - CT;
    s += '<path d="M' + TOWER_L + ' ' + CT + ' Q800 ' + ctrl + ' ' + TOWER_R + ' ' + CT +
      ' M' + TOWER_L + ' ' + CT + ' Q250 480 -40 ' + (DECK - 4) +
      ' M' + TOWER_R + ' ' + CT + ' Q1350 480 1640 ' + (DECK - 4) + '" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>';
    // hangers
    var h = '';
    var t, y;
    for (x = TOWER_L + 24; x <= TOWER_R - 24; x += 24) {
      t = (x - TOWER_L) / (TOWER_R - TOWER_L);
      y = bezY(t, CT, ctrl, CT);
      h += 'M' + x + ' ' + y.toFixed(1) + ' L' + x + ' ' + DECK + ' ';
    }
    for (x = -20; x <= TOWER_L - 24; x += 30) {
      t = (TOWER_L - x) / 580;
      y = bezY(t, CT, 480, DECK - 4);
      if (y < DECK - 3) h += 'M' + x + ' ' + y.toFixed(1) + ' L' + x + ' ' + DECK + ' ';
    }
    for (x = TOWER_R + 24; x <= 1620; x += 30) {
      t = (x - TOWER_R) / 580;
      y = bezY(t, CT, 480, DECK - 4);
      if (y < DECK - 3) h += 'M' + x + ' ' + y.toFixed(1) + ' L' + x + ' ' + DECK + ' ';
    }
    s += '<path d="' + h + '" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".85"/>';
    s += tower(TOWER_L) + tower(TOWER_R);
    return s;
  }

  function buildScene() {
    var o = [];
    var r = rng(11);
    var i, x, y;

    o.push('<svg class="cs-svg" data-svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" xmlns="' + NS + '">');
    o.push('<defs>');
    o.push('<linearGradient id="cs-sky" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="' + HORIZON + '"><stop id="cs-sk0" offset="0" stop-color="#1b2a4d"/><stop id="cs-sk1" offset="0.62" stop-color="#6b5a8e"/><stop id="cs-sk2" offset="1" stop-color="#ffb98f"/></linearGradient>');
    o.push('<linearGradient id="cs-hglow" gradientUnits="userSpaceOnUse" x1="0" y1="400" x2="0" y2="' + HORIZON + '"><stop id="cs-hg0" offset="0" stop-color="#ffb98f" stop-opacity="0"/><stop id="cs-hg1" offset="1" stop-color="#ffb98f" stop-opacity="1"/></linearGradient>');
    o.push('<radialGradient id="cs-sunglow"><stop id="cs-sg0" offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop id="cs-sg1" offset="0.22" stop-color="#ffb98f" stop-opacity=".55"/><stop id="cs-sg2" offset="1" stop-color="#ffb98f" stop-opacity="0"/></radialGradient>');
    o.push('<radialGradient id="cs-moonglow"><stop offset="0" stop-color="#cfe0ff" stop-opacity=".55"/><stop offset="1" stop-color="#cfe0ff" stop-opacity="0"/></radialGradient>');
    o.push('<linearGradient id="cs-water" x1="0" y1="0" x2="0" y2="1"><stop id="cs-w0" offset="0" stop-color="#46557f"/><stop id="cs-w1" offset="1" stop-color="#101a34"/></linearGradient>');
    o.push('<filter id="cs-blur3" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>');
    o.push('<filter id="cs-blur8" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="8"/></filter>');
    o.push('<filter id="cs-blur14" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="14"/></filter>');
    o.push('<filter id="cs-blurRef" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1.6 4"/></filter>');
    o.push('<g id="cs-bridge-shape">' + bridgeShape() + '</g>');
    o.push('</defs>');

    // sky + horizon glow
    o.push('<rect x="-400" y="-200" width="2400" height="' + (HORIZON + 200) + '" fill="url(#cs-sky)"/>');
    o.push('<rect id="cs-hglow-rect" x="-400" y="400" width="2400" height="' + (HORIZON - 400) + '" fill="url(#cs-hglow)"/>');

    // stars
    o.push('<g id="cs-stars" fill="#ffffff" opacity="0">');
    for (i = 0; i < 170; i++) {
      x = (r() * 2000 - 200).toFixed(1);
      y = (Math.pow(r(), 1.6) * 560).toFixed(1);
      o.push('<circle class="cs-tw" cx="' + x + '" cy="' + y + '" r="' + (0.5 + r() * 1.3).toFixed(2) + '" style="animation-delay:-' + (r() * 6).toFixed(2) + 's;animation-duration:' + (2.5 + r() * 4).toFixed(2) + 's"/>');
    }
    o.push('</g>');

    // moon
    o.push('<g id="cs-moon" opacity="0"><circle r="190" fill="url(#cs-moonglow)"/><circle r="34" fill="#eef3ff"/><circle cx="-10" cy="-8" r="7" fill="#c9d4ee" opacity=".7"/><circle cx="11" cy="10" r="5" fill="#c9d4ee" opacity=".6"/><circle cx="6" cy="-16" r="3.5" fill="#c9d4ee" opacity=".6"/></g>');

    // sun
    o.push('<g id="cs-sun"><circle r="340" fill="url(#cs-sunglow)"/><circle id="cs-sun-core" r="44" fill="#fff1cc"/></g>');

    // clouds
    var clouds = [[200, 170, 1.25, 70, -10], [640, 110, 0.95, 90, -40], [1000, 235, 1.45, 110, -20], [1360, 150, 1.05, 80, -60], [430, 330, 0.8, 100, -30]];
    o.push('<g id="cs-clouds" filter="url(#cs-blur3)">');
    for (i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      o.push('<g transform="translate(' + c[0] + ' ' + c[1] + ') scale(' + c[2] + ')"><g class="cs-cloud" style="animation-duration:' + c[3] + 's;animation-delay:' + c[4] + 's">' +
        '<ellipse cx="0" cy="0" rx="92" ry="22"/><ellipse cx="52" cy="-12" rx="60" ry="20"/><ellipse cx="-52" cy="-8" rx="56" ry="18"/><ellipse cx="112" cy="5" rx="50" ry="14"/><ellipse cx="-104" cy="6" rx="48" ry="14"/></g></g>');
    }
    o.push('</g>');

    // hills
    o.push('<g id="cs-hills">');
    o.push('<path d="M-200 ' + HORIZON + ' L-200 660 C -60 640 100 666 230 646 C 330 630 440 612 560 650 S 760 626 900 654 S 1120 624 1260 654 S 1500 628 1800 656 L1800 ' + HORIZON + ' Z" opacity=".75"/>');
    o.push('<path d="M-200 ' + HORIZON + ' L-200 666 C -60 656 80 676 200 690 Z"/>');
    o.push('<path d="M1800 ' + HORIZON + ' L1800 662 C 1640 654 1500 676 1390 ' + HORIZON + ' Z"/>');
    o.push('</g>');

    // water
    o.push('<rect x="-400" y="' + HORIZON + '" width="2400" height="' + (900 - HORIZON + 200) + '" fill="url(#cs-water)"/>');

    // waves
    o.push('<g id="cs-waves" fill="none" stroke="#ffffff" stroke-opacity=".09" stroke-width="1.4">');
    for (i = 0; i < 10; i++) {
      y = HORIZON + 16 + i * 20 + i * i * 0.7;
      var d = 'M-140 ' + y.toFixed(1);
      for (var k = 0; k < 24; k++) d += (k === 0 ? ' q 40 -5 80 0' : ' t 80 0');
      o.push('<path class="cs-wave" d="' + d + '" style="animation-delay:-' + (i * 1.3).toFixed(1) + 's"/>');
    }
    o.push('</g>');

    // sun reflection
    o.push('<g id="cs-sunref" fill="#fff1cc" opacity="0">');
    for (i = 0; i < 17; i++) {
      var w = lerp(10, 190, Math.pow(i / 16, 0.9));
      o.push('<rect class="cs-flick" x="' + (-w / 2).toFixed(1) + '" y="' + (HORIZON + 4 + i * 11) + '" width="' + w.toFixed(1) + '" height="3.2" rx="1.6" style="animation-delay:-' + (r() * 3).toFixed(2) + 's;animation-duration:' + (1.6 + r() * 2).toFixed(2) + 's"/>');
    }
    o.push('</g>');

    // camera group: bridge, reflection, lights, scanner
    o.push('<g id="cs-cam">');
    o.push('<use id="cs-bridge-ref" href="#cs-bridge-shape" transform="translate(0 ' + (2 * HORIZON) + ') scale(1 -1)" opacity=".22" filter="url(#cs-blurRef)" style="color:#131b32"/>');
    o.push('<use id="cs-bridge" href="#cs-bridge-shape" style="color:#131b32"/>');

    // lights
    var lg = '', lc = '';
    for (x = -60; x <= 1660; x += 34) { lg += '<circle cx="' + x + '" cy="' + (DECK - 4) + '" r="5.5"/>'; lc += '<circle cx="' + x + '" cy="' + (DECK - 4) + '" r="1.9"/>'; }
    var ctrl = 2 * SAGY - CT;
    for (x = TOWER_L + 48; x <= TOWER_R - 48; x += 48) {
      var tt = (x - TOWER_L) / (TOWER_R - TOWER_L);
      y = bezY(tt, CT, ctrl, CT).toFixed(1);
      lg += '<circle cx="' + x + '" cy="' + y + '" r="5"/>'; lc += '<circle cx="' + x + '" cy="' + y + '" r="1.7"/>';
    }
    o.push('<g id="cs-lights" opacity="0">');
    o.push('<g fill="#ffcf7a" opacity=".55" filter="url(#cs-blur3)">' + lg + '</g>');
    o.push('<g fill="#fff0c4">' + lc + '</g>');
    o.push('</g>');

    // tower beacons
    [TOWER_L, TOWER_R].forEach(function (cx) {
      o.push('<g class="cs-beacon"><circle cx="' + cx + '" cy="' + (TT - 44) + '" r="9" fill="#ff4d4d" opacity=".35" filter="url(#cs-blur3)"/><circle cx="' + cx + '" cy="' + (TT - 44) + '" r="3.4" fill="#ff6b6b"/></g>');
    });

    // scanner brackets (travels along the deck as you scroll)
    o.push('<g id="cs-scan" opacity="0"><g transform="translate(0 ' + (DECK - 84) + ')">' +
      '<path d="M0 24 V0 H24 M116 0 H140 V24 M140 116 V140 H116 M24 140 H0 V116" fill="none" stroke="#5eead4" stroke-width="3" stroke-linecap="round"/>' +
      '<rect class="cs-scan-line" x="6" y="2" width="128" height="2" fill="#5eead4" opacity=".85"/>' +
      '<text x="0" y="-10" fill="#5eead4" font-size="13" letter-spacing="3.5">SCANNING</text>' +
      '</g></g>');
    o.push('</g>'); // cam
    o.push('</svg>');
    return o.join('');
  }

  // ---------- dither explosion ----------
  function Dither(canvas, win) {
    var ctx = canvas.getContext('2d');
    var cell = 5, cw = 0, ch = 0, img = null, bursts = [], raf = 0;
    var B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

    function resize() {
      cw = Math.ceil(win.innerWidth / cell);
      ch = Math.ceil(win.innerHeight / cell);
      canvas.width = cw; canvas.height = ch;
      img = ctx.createImageData(cw, ch);
    }
    function hash(x, y) {
      var h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    }
    function frame(now) {
      var d = img.data;
      d.fill(0);
      var alive = [];
      for (var n = 0; n < bursts.length; n++) {
        var b = bursts[n];
        var u = (now - b.t0) / b.dur;
        if (u >= 1) continue;
        alive.push(b);
        var maxR = Math.sqrt(cw * cw + ch * ch) * 0.62;
        var R = (1 - Math.pow(1 - u, 3)) * maxR;
        var th = 2 + u * 9;
        var life = Math.pow(1 - u, 1.4);
        var x0 = Math.max(0, Math.floor(b.x - R - th * 3)), x1 = Math.min(cw - 1, Math.ceil(b.x + R + th * 3));
        var y0 = Math.max(0, Math.floor(b.y - R - th * 3)), y1 = Math.min(ch - 1, Math.ceil(b.y + R + th * 3));
        var tick = (now / 80) | 0;
        for (var y = y0; y <= y1; y++) {
          for (var x = x0; x <= x1; x++) {
            var dx = x - b.x, dy = y - b.y;
            var dd = Math.sqrt(dx * dx + dy * dy);
            var q = (dd - R) / th;
            var ring = Math.exp(-q * q);
            var core = dd < R ? (1 - dd / Math.max(R, 1)) * 0.2 * (1 - u) : 0;
            var v = (ring + core) * life;
            if (v < 0.04) continue;
            v *= 0.7 + 0.6 * hash(x, y + tick);
            if (v * 0.95 > (B[(y & 3) * 4 + (x & 3)] + 0.5) / 16) {
              var idx = (y * cw + x) * 4;
              d[idx] = b.c[0]; d[idx + 1] = b.c[1]; d[idx + 2] = b.c[2]; d[idx + 3] = 235;
            }
          }
        }
      }
      bursts = alive;
      ctx.putImageData(img, 0, 0);
      if (bursts.length) raf = win.requestAnimationFrame(frame);
      else { raf = 0; ctx.clearRect(0, 0, cw, ch); }
    }
    function burst(px, py, color) {
      bursts.push({ x: px / cell, y: py / cell, t0: win.performance.now(), dur: 1500, c: color || [255, 214, 150] });
      if (bursts.length > 3) bursts.shift();
      if (!raf) raf = win.requestAnimationFrame(frame);
    }
    function destroy() { if (raf) win.cancelAnimationFrame(raf); raf = 0; bursts = []; }
    resize();
    return { burst: burst, resize: resize, destroy: destroy };
  }

  // ---------- mount ----------
  function mountLanding(root) {
    if (!root || typeof window === 'undefined') return function () {};
    var win = window, doc = document;
    var reduce = !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var coarse = !!(win.matchMedia && win.matchMedia('(hover: none)').matches);

    var sceneHost = root.querySelector('[data-scene]');
    if (!sceneHost) return function () {};
    sceneHost.innerHTML = buildScene();

    var $ = function (id) { return sceneHost.querySelector('#' + id); };
    var svg = sceneHost.querySelector('[data-svg]');
    var el = {
      sk0: $('cs-sk0'), sk1: $('cs-sk1'), sk2: $('cs-sk2'),
      hg0: $('cs-hg0'), hg1: $('cs-hg1'), hgr: $('cs-hglow-rect'),
      stars: $('cs-stars'), moon: $('cs-moon'), sun: $('cs-sun'), sunCore: $('cs-sun-core'),
      sg0: $('cs-sg0'), sg1: $('cs-sg1'), sg2: $('cs-sg2'),
      clouds: $('cs-clouds'), hills: $('cs-hills'), w0: $('cs-w0'), w1: $('cs-w1'),
      sunref: $('cs-sunref'), cam: $('cs-cam'), bridge: $('cs-bridge'), bridgeRef: $('cs-bridge-ref'),
      lights: $('cs-lights'), scan: $('cs-scan')
    };
    var bigword = root.querySelector('[data-bigword]');
    var phaseEl = root.querySelector('[data-phase]');
    var fillEl = root.querySelector('[data-progress-fill]');
    var navEl = root.querySelector('[data-nav]');
    var canvas = root.querySelector('[data-dither]');
    var heroEl = root.querySelector('[data-hero]');
    var fEl = root.querySelector('[data-follow-el]');
    var fTxt = fEl ? fEl.querySelector('[data-follow-text]') : null;

    // ----- word split + reveal -----
    var splits = root.querySelectorAll('[data-split]');
    for (var si = 0; si < splits.length; si++) {
      var sp = splits[si];
      if (sp.getAttribute('data-split-done')) continue;
      var text = sp.textContent.replace(/\s+/g, ' ').trim();
      var words = text.split(' ');
      sp.setAttribute('aria-label', text);
      sp.textContent = '';
      for (var wi = 0; wi < words.length; wi++) {
        var outer = doc.createElement('span');
        outer.className = 'cs-w';
        outer.setAttribute('aria-hidden', 'true');
        var inner = doc.createElement('span');
        inner.textContent = words[wi];
        inner.style.transitionDelay = (wi * 70) + 'ms';
        outer.appendChild(inner);
        sp.appendChild(outer);
      }
      sp.setAttribute('data-split-done', '1');
    }
    var revealEls = root.querySelectorAll('.cs-reveal, [data-split]');
    var io = null;
    if (reduce || !('IntersectionObserver' in win)) {
      for (var ri = 0; ri < revealEls.length; ri++) revealEls[ri].classList.add('is-in');
    } else {
      io = new win.IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
      }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
      for (var rj = 0; rj < revealEls.length; rj++) io.observe(revealEls[rj]);
    }

    // ----- dither -----
    var dither = (!reduce && canvas) ? Dither(canvas, win) : null;
    function sunScreenPos() {
      var r = el.sunCore.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    }
    var introTimer = null;
    if (dither) {
      introTimer = win.setTimeout(function () {
        var p = sunScreenPos();
        dither.burst(p[0], p[1], [255, 205, 140]);
      }, 650);
    }
    function onClick(e) {
      if (!dither) return;
      if (!heroEl || !heroEl.contains(e.target)) return;
      if (e.target.closest && e.target.closest('a,button,input')) return;
      dither.burst(e.clientX, e.clientY, [150, 240, 255]);
    }
    doc.addEventListener('click', onClick);

    // ----- follow label + glass highlight -----
    var tx = win.innerWidth / 2, ty = win.innerHeight / 2, cx = tx, cy = ty;
    function onMove(e) {
      tx = e.clientX; ty = e.clientY;
      if (fEl) fEl.classList.add('is-on');
      var g = e.target.closest ? e.target.closest('.cs-glass') : null;
      if (g) {
        var r = g.getBoundingClientRect();
        g.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
        g.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      }
    }
    function onOver(e) {
      if (!fEl || !fTxt) return;
      var t = e.target.closest ? e.target.closest('[data-follow]') : null;
      if (t) { fTxt.textContent = t.getAttribute('data-follow'); fEl.classList.add('is-label'); }
      else fEl.classList.remove('is-label');
    }
    function onLeave() { if (fEl) fEl.classList.remove('is-on'); }
    if (!coarse) {
      doc.addEventListener('pointermove', onMove, { passive: true });
      doc.addEventListener('pointerover', onOver);
      doc.documentElement.addEventListener('mouseleave', onLeave);
    }

    // ----- resize -----
    function onResize() {
      var portrait = win.innerWidth / win.innerHeight < 0.85;
      svg.setAttribute('viewBox', portrait ? '430 0 740 900' : '0 0 1600 900');
      if (dither) dither.resize();
    }
    win.addEventListener('resize', onResize);
    onResize();

    // ----- render -----
    var phases = [[0.14, 'Dawn'], [0.46, 'Day'], [0.66, 'Golden hour'], [0.84, 'Dusk'], [2, 'Night']];
    var lastPhase = '';
    function getP() {
      var h = doc.documentElement;
      var max = Math.max(1, h.scrollHeight - win.innerHeight);
      return clamp((win.pageYOffset || h.scrollTop || 0) / max, 0, 1);
    }
    function render(p) {
      var pal = palette(p);
      el.sk0.setAttribute('stop-color', css(pal.top));
      el.sk1.setAttribute('stop-color', css(pal.mid));
      el.sk2.setAttribute('stop-color', css(pal.hor));
      el.hg0.setAttribute('stop-color', css(pal.glow));
      el.hg1.setAttribute('stop-color', css(pal.glow));
      el.hgr.setAttribute('opacity', pal.gOp.toFixed(3));

      var starOp = Math.max(0.5 * (1 - smooth(0, 0.14, p)), smooth(0.72, 0.95, p));
      el.stars.setAttribute('opacity', starOp.toFixed(3));

      var sp = sunPos(p);
      el.sun.setAttribute('transform', 'translate(' + sp[0].toFixed(1) + ' ' + sp[1].toFixed(1) + ')');
      el.sunCore.setAttribute('fill', css(pal.sun));
      el.sg1.setAttribute('stop-color', css(pal.glow));
      el.sg2.setAttribute('stop-color', css(pal.glow));
      var near = 1 - clamp((HORIZON - sp[1]) / 460, 0, 1);
      el.sun.setAttribute('opacity', (1 - smooth(0.74, 0.80, p)).toFixed(3));
      el.sunCore.setAttribute('r', (40 + near * 14).toFixed(1));

      var mt = smooth(0.74, 1, p);
      el.moon.setAttribute('transform', 'translate(' + lerp(330, 430, mt).toFixed(1) + ' ' + lerp(800, 235, mt).toFixed(1) + ')');
      el.moon.setAttribute('opacity', smooth(0.74, 0.86, p).toFixed(3));

      el.clouds.setAttribute('fill', css(pal.cloud));
      el.clouds.setAttribute('opacity', pal.cOp.toFixed(3));
      el.hills.setAttribute('fill', css(pal.hills));
      el.hills.setAttribute('transform', 'translate(' + (-p * 36).toFixed(1) + ' 0)');
      el.w0.setAttribute('stop-color', css(pal.w0));
      el.w1.setAttribute('stop-color', css(pal.w1));

      var refOp = sp[1] < HORIZON + 4 ? (0.18 + 0.7 * smooth(240, 680, sp[1])) : 0.9 * (1 - smooth(HORIZON + 4, HORIZON + 90, sp[1]));
      el.sunref.setAttribute('transform', 'translate(' + sp[0].toFixed(1) + ' 0)');
      el.sunref.setAttribute('fill', css(pal.sun));
      el.sunref.setAttribute('opacity', clamp(refOp, 0, 0.9).toFixed(3));

      var bc = css(pal.bridge);
      el.bridge.style.color = bc;
      el.bridgeRef.style.color = bc;

      var s = 1 + 0.32 * p;
      el.cam.setAttribute('transform', 'translate(800 ' + HORIZON + ') scale(' + s.toFixed(4) + ') translate(-800 -' + HORIZON + ')');
      el.lights.setAttribute('opacity', smooth(0.56, 0.78, p).toFixed(3));

      var scanX = lerp(-20, 1500, smooth(0.02, 0.96, p));
      el.scan.setAttribute('transform', 'translate(' + scanX.toFixed(1) + ' 0)');
      el.scan.setAttribute('opacity', (smooth(0.02, 0.07, p) * (1 - smooth(0.96, 1, p)) * 0.95).toFixed(3));

      if (bigword) {
        var bw = bigword.offsetWidth || win.innerWidth * 2;
        var bx = lerp(win.innerWidth * 0.08, win.innerWidth * 0.92 - bw, p);
        bigword.style.transform = 'translate3d(' + bx.toFixed(1) + 'px,-50%,0)';
      }
      if (fillEl) fillEl.style.transform = 'scaleY(' + p.toFixed(4) + ')';
      if (phaseEl) {
        var name = 'Night';
        for (var k = 0; k < phases.length; k++) { if (p < phases[k][0]) { name = phases[k][1]; break; } }
        if (name !== lastPhase) { phaseEl.textContent = name; lastPhase = name; }
      }
      if (navEl) navEl.classList.toggle('is-solid', (win.pageYOffset || 0) > 30);
    }

    var pTarget = getP(), pShown = pTarget, lastDrawn = -1, raf = 0, alive = true;
    function tick() {
      if (!alive) return;
      raf = win.requestAnimationFrame(tick);
      pTarget = getP();
      pShown += (pTarget - pShown) * (reduce ? 1 : 0.14);
      if (Math.abs(pTarget - pShown) < 0.0003) pShown = pTarget;
      if (pShown !== lastDrawn) { render(pShown); lastDrawn = pShown; }
      if (fEl && !coarse) {
        cx += (tx - cx) * (reduce ? 1 : 0.18);
        cy += (ty - cy) * (reduce ? 1 : 0.18);
        fEl.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0)';
      }
    }
    render(pShown);
    lastDrawn = pShown;
    tick();

    // ----- cleanup -----
    return function destroy() {
      alive = false;
      if (raf) win.cancelAnimationFrame(raf);
      if (introTimer) win.clearTimeout(introTimer);
      if (io) io.disconnect();
      if (dither) dither.destroy();
      doc.removeEventListener('click', onClick);
      doc.removeEventListener('pointermove', onMove);
      doc.removeEventListener('pointerover', onOver);
      doc.documentElement.removeEventListener('mouseleave', onLeave);
      win.removeEventListener('resize', onResize);
    };
  }

  return { mountLanding: mountLanding };
});
