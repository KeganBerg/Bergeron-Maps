// Home page, two things a visitor can try:
//  - the hero picker swaps the live garage map for another industry's recorded clips;
//  - "Draw a row yourself": drag across an empty lot and the spaces number themselves, like the editor.
// Visitors who ask for reduced motion get the same results without the motion (and clips that wait
// for them to press play).
(function () {
  // Words on translated pages (bergeronmaps.com/es/ and the rest) come from <lang>/strings.js, written by
  // scripts/site-i18n.mjs from site/i18n/. English pages have none, so the English here is shown.
  var tr = function (s, v) { var m = (window.BM_STRINGS || {})[s] || s; return v ? m.replace(/\{(\w+)\}/g, function (_, k) { return v[k]; }) : m; };
  // Pictures are at the site root, also from a translated page one folder down.
  var root = new URL('.', document.querySelector('script[src$="try.js"]').src).href;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (id) { return document.getElementById(id); };

  /* ===== Hero picker ===== */
  // Each industry gets its own layer in the hero. A switch waits until the new clips can play, starts
  // them from their first frame, then crossfades: the old layer stays on screen until then, so there is
  // never a cut or a blank frame.
  var pick = document.querySelector('.hero-pick'), stage = $('hero-stage');
  if (pick && stage) {
    var tb = { project: $('tb-project'), map: $('tb-map'), count: $('tb-count') };
    var buttons = [].slice.call(pick.querySelectorAll('button'));
    var live = $('hero-live'), current = live, wanted = null;
    var layers = { '': { el: live, videos: [], block: { project: tb.project.textContent, map: tb.map.textContent, count: tb.count.textContent } } };
    buttons.forEach(function (b) {
      var scene = b.getAttribute('data-scene');
      if (!scene) return;
      var el = document.createElement('div');
      // Same layout and size as the live garage: the map on the left, the phone on the right.
      el.className = 'hero-layer grid items-start gap-6 p-3 sm:p-6 lg:grid-cols-[minmax(0,1fr)_290px] lg:gap-8 lg:p-8';
      el.setAttribute('aria-hidden', 'true');
      var src = root + 'img/industries/' + scene, project = b.getAttribute('data-project');
      el.innerHTML =
        '<div><img class="hero-shot" src="' + src + '-map.webp" width="2000" height="1408" loading="lazy" decoding="async" alt="' + tr('{project}, as the app draws it', { project: project }) + '" />' +
        '<p class="mt-3 text-sm text-white/60">' + tr('{project}, drawn by the app. The phone shows the same map in use.', { project: project }) + '</p></div>' +
        '<div class="mx-auto w-full max-w-[230px] sm:max-w-[290px]"><video class="shot shot-phone w-full" width="624" height="1248" muted loop playsinline preload="none" src="' + src + '-phone.mp4" aria-label="' + tr('Clip of the same map on a phone: a search for {find}, which lights up on the map', { find: b.getAttribute('data-find') }) + '"></video></div>';
      if (still) el.querySelectorAll('video').forEach(function (v) { v.controls = true; v.poster = v.src.replace('.mp4', '.webp'); v.preload = 'metadata'; });
      stage.appendChild(el);
      layers[scene] = { el: el, img: el.querySelector('img'), videos: [].slice.call(el.querySelectorAll('video')),
        block: { project: b.getAttribute('data-project'), map: b.getAttribute('data-map'), count: b.getAttribute('data-count') } };
    });
    // Start fetching the clips as soon as the visitor shows interest in the picker.
    var warmed = false;
    function warm() { if (warmed) return; warmed = true; Object.keys(layers).forEach(function (k) { var L = layers[k]; if (L.img) L.img.loading = 'eager'; L.videos.forEach(function (v) { v.preload = 'auto'; }); }); }
    pick.addEventListener('pointerenter', warm); pick.addEventListener('focusin', warm); pick.addEventListener('touchstart', warm, { passive: true });

    function ready(v) {
      return new Promise(function (res) {
        if (v.readyState >= 3) return res();
        var t = setTimeout(res, 2500);
        v.addEventListener('canplay', function () { clearTimeout(t); res(); }, { once: true });
        v.preload = 'auto'; if (v.readyState === 0) v.load();
      });
    }
    function show(scene) {
      var L = layers[scene];
      wanted = scene;
      buttons.forEach(function (o) { o.setAttribute('aria-pressed', String(o.getAttribute('data-scene') === scene)); });
      var pic = L.img ? (L.img.loading = 'eager', L.img.decode ? L.img.decode().catch(function () {}) : Promise.resolve()) : Promise.resolve();
      var prep = still ? pic : Promise.all(L.videos.map(ready).concat(pic)).then(function () {
        if (wanted !== scene) return;
        return Promise.all(L.videos.map(function (v) { v.currentTime = 0; var p = v.play(); return p && p.catch ? p.catch(function () {}) : null; }));
      });
      prep.then(function () {
        if (wanted !== scene || current === L.el) return;
        var old = current;
        old.classList.remove('on'); old.setAttribute('aria-hidden', 'true');
        L.el.classList.add('on'); L.el.removeAttribute('aria-hidden');
        current = L.el;
        setBlock(L.block);
        // Pause the old clips once they have faded out.
        setTimeout(function () { if (current !== old) old.querySelectorAll('video').forEach(function (v) { v.pause(); }); }, 500);
      });
    }
    function setBlock(o) {
      var fields = [[tb.project, o.project], [tb.map, o.map], [tb.count, o.count]];
      if (still) return fields.forEach(function (f) { f[0].textContent = f[1]; });
      fields.forEach(function (f) { f[0].classList.add('out'); });
      setTimeout(function () { fields.forEach(function (f) { f[0].textContent = f[1]; f[0].classList.remove('out'); }); }, 180);
    }
    buttons.forEach(function (b) {
      b.addEventListener('click', function () { warm(); show(b.getAttribute('data-scene')); });
    });
    // Phone browsers pause a playing clip once it scrolls off screen and leave it frozen when it comes
    // back, so start the shown clips again whenever the hero is back in view.
    if (!still && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        if (!es[0].isIntersecting) return;
        current.querySelectorAll('video').forEach(function (v) { if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } });
      }).observe(stage);
    }
  }

  /* ===== Draw a row yourself ===== */
  var lot = $('try-lot');
  if (!lot) return;
  var NS = 'http://www.w3.org/2000/svg';
  var row = $('try-row'), hint = $('try-hint'), tip = $('try-tip'), range = $('try-n'), say = $('try-say');
  // Phones get a shorter lot (8 spaces) drawn larger, so the numbers stay readable.
  var VW = lot.clientWidth < 520 ? 380 : 760;
  var X0 = 24, W = 44, MAX = VW === 760 ? 16 : 7, TOP = 40, H = 120;
  if (VW !== 760) { lot.setAttribute('viewBox', '0 0 ' + VW + ' 250'); hint.setAttribute('x', VW / 2); range.max = MAX; }
  var start = 0, count = 0, drawing = false;

  // A point on the lot, in the drawing's own units.
  function lotX(e) {
    var r = lot.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * VW;
  }
  function slot(x) { return Math.max(0, Math.min(MAX - 1, Math.floor((x - X0) / W))); }

  // Shows `n` spaces starting at slot `from`; only the new ones animate in.
  function draw(from, n) {
    // Dragging left moves the row's start: redraw it, and animate only the spaces that are new.
    var seen = 0;
    if (from !== start) { seen = start < 0 ? 0 : count; row.textContent = ''; count = 0; start = from; }
    while (count > n) { row.removeChild(row.lastChild); count--; }
    while (count < n) {
      var g = document.createElementNS(NS, 'g'), x = X0 + (start + count) * W;
      if (count >= seen) g.setAttribute('class', 'try-sp');
      g.innerHTML = '<rect x="' + x + '" y="' + TOP + '" width="' + W + '" height="' + H + '" fill="#fff" stroke="#0b0b0b" stroke-width="2"/>' +
        '<text x="' + (x + W / 2) + '" y="' + (TOP + 26) + '" text-anchor="middle" font-size="14" font-weight="700" fill="#0b0b0b">A' + (count + 1) + '</text>';
      row.appendChild(g); count++;
    }
    hint.style.display = count ? 'none' : '';
    range.value = count;
  }
  function done() {
    if (!count) { tip.setAttribute('opacity', '0'); say.textContent = tr('The lot is empty.'); return; }
    if (!still) { row.classList.remove('try-settle'); void row.getBoundingClientRect(); row.classList.add('try-settle'); }
    var text = count === 1 ? tr('1 space, A1') : tr('{n} spaces, A1 to A{n}', { n: count });
    tip.querySelector('text').textContent = text;
    var tx = Math.min(X0 + (start + count) * W - 176, VW - 184), tx2 = Math.max(8, tx);
    tip.setAttribute('transform', 'translate(' + tx2 + ' ' + (TOP + H + 6) + ')');
    tip.setAttribute('opacity', '1');
    say.textContent = tr('Row drawn: {text}.', { text: text });
  }

  lot.addEventListener('pointerdown', function (e) {
    drawing = true; lot.setPointerCapture(e.pointerId);
    tip.setAttribute('opacity', '0');
    var s = slot(lotX(e));
    start = -1; draw(s, 1); this._from = s;
  });
  lot.addEventListener('pointermove', function (e) {
    if (!drawing) return;
    var a = this._from, b = slot(lotX(e));
    draw(Math.min(a, b), Math.abs(b - a) + 1);
  });
  function stop() { if (!drawing) return; drawing = false; done(); }
  lot.addEventListener('pointerup', stop);
  lot.addEventListener('pointercancel', stop);
  range.addEventListener('input', function () { tip.setAttribute('opacity', '0'); draw(0, +range.value); });
  range.addEventListener('change', done);
  $('try-clear').addEventListener('click', function () { draw(0, 0); done(); });
})();
