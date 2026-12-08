/* bergeronmaps.com, every page: puts the visitor's text size and contrast on <html> before the page draws,
   so it doesn't jump. Loaded without defer in <head>. The choices are made in the header menu (site/nav.js);
   with no choice saved, a device set to "increase contrast" gets high contrast. */
(function () {
  var root = document.documentElement, text = '', contrast = '';
  try { text = localStorage.getItem('bm.siteText') || ''; contrast = localStorage.getItem('bm.siteContrast') || ''; } catch { /* private mode */ }
  if (!contrast && window.matchMedia && window.matchMedia('(prefers-contrast: more)').matches) contrast = 'high';
  if (text === 'larger' || text === 'largest') root.setAttribute('data-text', text);
  if (contrast === 'high') root.setAttribute('data-contrast', 'high');
})();
