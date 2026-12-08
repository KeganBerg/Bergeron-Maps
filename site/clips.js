// Industry pages: the clips of the app play only while on screen, and never by
// themselves for visitors who ask for reduced motion (they see the last frame,
// and can press Play). One button pauses or plays both clips.
(function () {
  // Words on translated pages (bergeronmaps.com/es/ and the rest) come from <lang>/strings.js, written by
  // scripts/site-i18n.mjs from site/i18n/. English pages have none, so the English here is shown.
  var tr = function (s, v) { var m = (window.BM_STRINGS || {})[s] || s; return v ? m.replace(/\{(\w+)\}/g, function (_, k) { return v[k]; }) : m; };
  var clips = [].slice.call(document.querySelectorAll('video.clip'));
  var btn = document.querySelector('.clip-toggle');
  if (!clips.length || !btn) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)');
  var wanted = !still.matches, seen = false;

  function sync() {
    clips.forEach(function (v) {
      if (wanted && seen) { v.preload = 'auto'; var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      else v.pause();
    });
    btn.textContent = wanted ? tr('Pause') : tr('Play');
    btn.setAttribute('aria-label', wanted ? tr('Pause the clips') : tr('Play the clips'));
  }
  btn.hidden = false;
  btn.addEventListener('click', function () { wanted = !wanted; seen = true; sync(); });
  still.addEventListener && still.addEventListener('change', function () { wanted = !still.matches; sync(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { seen = es.some(function (e) { return e.isIntersecting; }); sync(); }, { threshold: 0.25 })
      .observe(clips[0].closest('figure'));
  } else { seen = true; }
  sync();
})();
