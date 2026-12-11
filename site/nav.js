/* bergeronmaps.com, every page: the header menus (Industries, Language), the phone menu, the offer of the visitor's language, the footer year and the savings calculator. */
(function () {
  // Where this visit came from, kept for the visit only (sessionStorage), so an order can say how the
  // buyer found us (readLeadSource in worker/orders.js). The first page of the visit wins. The same
  // few lines are in site/get-your-map/page.js, for visitors who land straight on the purchase page.
  (function () {
    try {
      if (!sessionStorage.getItem('bm-source')) {
        var q = new URLSearchParams(location.search), ref = '';
        try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch { ref = ''; }
        if (ref === location.hostname) ref = '';
        sessionStorage.setItem('bm-source', JSON.stringify({
          source: q.get('utm_source') || '', medium: q.get('utm_medium') || '', campaign: q.get('utm_campaign') || '',
          referrer: ref, landing: location.pathname, direct: !ref && !q.get('utm_source'),
        }));
      }
    } catch { /* private browsing: no record */ }
  })();
  // Words on translated pages (bergeronmaps.com/es/ and the rest) come from <lang>/strings.js, written by
  // scripts/site-i18n.mjs from site/i18n/. English pages have none, so the English here is shown.
  var tr = function (s, v) { var m = (window.BM_STRINGS || {})[s] || s; return v ? m.replace(/\{(\w+)\}/g, function (_, k) { return v[k]; }) : m; };
  // Numbers in the page's own language (1,234 in English, 1 234 in French).
  var locale = document.documentElement.getAttribute('data-locale') || 'en-US';
  var money = window.Intl ? new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }) : null;
  var whole = function (v) { return Math.round(v).toLocaleString(locale); };
  var dollars = function (v) { return money ? money.format(Math.round(v)) : '$' + whole(v); };
  [].forEach.call(document.querySelectorAll('[data-year]'), function (el) { el.textContent = new Date().getFullYear(); });

  // Header menus (Industries, and Language with text size and contrast): open on hover with a mouse (CSS), and on click, Enter or Space
  // for touch and keyboards. One open at a time.
  var drops = [].slice.call(document.querySelectorAll('[data-menu]'));
  function setDrop(drop, open) { drop.classList.toggle('open', open); drop.querySelector('button').setAttribute('aria-expanded', String(open)); }
  drops.forEach(function (drop) {
    drop.querySelector('button').addEventListener('click', function () {
      var open = !drop.classList.contains('open');
      drops.forEach(function (d) { if (d !== drop) setDrop(d, false); });
      setDrop(drop, open);
    });
    drop.addEventListener('focusout', function (e) { if (!drop.contains(e.relatedTarget)) setDrop(drop, false); });
    drop.addEventListener('mouseleave', function () { setDrop(drop, false); });
  });

  // Text size and contrast (header menu and phone menu). display.js put the saved choice on <html> as the
  // page loaded; here the buttons show it and change it. Standard is saved too, so it wins over the device setting.
  var root = document.documentElement;
  var displayButtons = [].slice.call(document.querySelectorAll('[data-display]'));
  function showDisplay() {
    displayButtons.forEach(function (b) {
      var on = (root.getAttribute('data-' + b.getAttribute('data-display')) || 'standard') === b.value;
      b.setAttribute('aria-pressed', String(on));
    });
  }
  displayButtons.forEach(function (b) {
    b.addEventListener('click', function () {
      var setting = b.getAttribute('data-display'), key = setting === 'text' ? 'bm.siteText' : 'bm.siteContrast';
      if (b.value === 'standard') root.removeAttribute('data-' + setting);
      else root.setAttribute('data-' + setting, b.value);
      try { localStorage.setItem(key, b.value); } catch { /* private mode: for this page only */ }
      showDisplay();
    });
  });
  showDisplay();

  // Phone and tablet menu.
  var burger = document.querySelector('.nav-burger'), mnav = document.getElementById('mnav');
  function setMenu(open) { if (!mnav) return; mnav.classList.toggle('open', open); burger.setAttribute('aria-expanded', String(open)); }
  if (burger && mnav) {
    burger.addEventListener('click', function () { setMenu(!mnav.classList.contains('open')); });
    // Same-page links (#how) close the menu as they scroll.
    mnav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    drops.forEach(function (d) { if (d.classList.contains('open')) { setDrop(d, false); d.querySelector('button').focus(); } });
    if (mnav && mnav.classList.contains('open')) { setMenu(false); burger.focus(); }
  });
  document.addEventListener('click', function (e) {
    drops.forEach(function (d) { if (!d.contains(e.target)) setDrop(d, false); });
    if (mnav && mnav.classList.contains('open') && !mnav.contains(e.target) && !burger.contains(e.target)) setMenu(false);
  });

  // Offer the visitor's own language, once, on an English page. Never switch by itself: people often
  // read English on a phone set to another language, and a page that jumps is hard to share.
  offerLanguage();
  function offerLanguage() {
    var links = document.querySelector('[data-lang-links]');
    if (!links || document.documentElement.lang !== 'en') return;
    try { if (localStorage.getItem('bm.siteLanguageOffer')) return; } catch { return; }
    var wanted = null;
    (navigator.languages || [navigator.language]).some(function (tag) {
      var p = String(tag || '').toLowerCase().split(/[-_]/);
      if (p[0] === 'en') return true; // English comes first for this visitor: nothing to offer.
      var code = p[0] === 'fil' ? 'tl' : p[0] === 'zh' ? (p.indexOf('hant') >= 0 || /^(tw|hk|mo)$/.test(p[1] || '') || /^(tw|hk|mo)$/.test(p[2] || '') ? 'zh-Hant' : 'zh-Hans') : p[0] === 'pt' ? 'pt-BR' : p[0];
      wanted = links.querySelector('a[hreflang="' + code + '"]');
      return !!wanted;
    });
    if (!wanted) return;
    var bar = document.createElement('div');
    bar.className = 'lang-offer';
    bar.setAttribute('lang', wanted.getAttribute('lang'));
    var go = document.createElement('a'), no = document.createElement('button');
    go.href = wanted.getAttribute('href');
    go.textContent = wanted.getAttribute('data-offer');
    no.type = 'button';
    no.textContent = wanted.getAttribute('data-close');
    function remember() { try { localStorage.setItem('bm.siteLanguageOffer', '1'); } catch { /* private mode */ } }
    go.addEventListener('click', remember);
    no.addEventListener('click', function () { remember(); bar.remove(); });
    bar.appendChild(go); bar.appendChild(no);
    var head = document.querySelector('.site-head');
    if (head) head.parentNode.insertBefore(bar, head); else document.body.prepend(bar);
  }

  // Savings calculator on the dealership and valet pages: the visitor's own numbers, nothing stored or sent.
  // The results count up or down to each new figure (400ms, ease-out) so the change reads as a change,
  // not a flicker. Visitors who ask for reduced motion get the new figure straight away.
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  function countTo(el, format) {
    var shown = 0, target = 0, frame = 0;
    function paint(v) { el.textContent = format(v); }
    return function (next, animate) {
      target = next;
      cancelAnimationFrame(frame);
      if (!animate || (still && still.matches) || shown === target) { shown = target; paint(target); return; }
      var from = shown, start = 0;
      frame = requestAnimationFrame(function step(now) {
        if (!start) start = now;
        var t = Math.min((now - start) / 400, 1);
        shown = from + (target - from) * (1 - Math.pow(1 - t, 3));
        paint(shown);
        if (t < 1) frame = requestAnimationFrame(step);
      });
    };
  }
  [].forEach.call(document.querySelectorAll('[data-calc]'), function (form) {
    var setHours = countTo(form.querySelector('[data-out="h"]'), whole);
    var setCost = countTo(form.querySelector('[data-out="d"]'), dollars);
    // Screen readers hear the final figures once, from this hidden line, rather than every step of the count.
    var said = document.createElement('p');
    said.setAttribute('aria-live', 'polite');
    said.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
    form.appendChild(said);
    function num(name, max) { var v = parseFloat(form.elements[name].value); return isFinite(v) && v > 0 ? Math.min(v, max) : 0; }
    function update(animate) {
      var exact = num('n', 100000) * num('m', 120) * 30 / 60;
      var hours = Math.round(exact), cost = Math.round(exact * num('w', 1000));
      setHours(hours, animate);
      setCost(cost, animate);
      // Only as the visitor changes a number, not the starting figures as the page loads.
      if (animate) said.textContent = tr('{hours} labor hours a month, {cost} labor cost a month.', { hours: whole(hours), cost: dollars(cost) });
    }
    form.addEventListener('input', function () { update(true); });
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    update(false);
  });
})();
