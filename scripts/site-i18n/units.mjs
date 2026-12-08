// Finds the words people read on a marketing-site page, and puts translations back in their place.
//
// A "unit" is one run of text with its inline markup, such as a paragraph with a link in it. Its key
// is the text with each inline tag written as a numbered placeholder, so a translation can move the
// link to where the sentence needs it without copying the link's address or classes:
//   <p>Call <a href="tel:…" class="underline">(802) 578-3856</a> or email us.</p>
//   key: "Call <a1>(802) 578-3856</a1> or email us."
// Icons and images inside a unit become <x1/>, line breaks stay <br/>.
// Attributes people read or hear (alt, aria-label, title, placeholder, page descriptions) are units too.
// Used by scripts/site-i18n.mjs (the build) and src/siteI18n.test.ts.
import { createHash } from 'node:crypto';

/** Tags that sit inside a sentence. Anything else starts a new unit. */
const INLINE = new Set([
  'a',
  'abbr',
  'b',
  'em',
  'i',
  'kbd',
  'mark',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'time',
  'u',
]);
/** Kept as they are inside a sentence, as <x1/>. */
const OPAQUE = new Set(['svg', 'img', 'input', 'video', 'picture', 'wbr', 'select', 'textarea']);
/** Never translated: code, styles, and the sample map's drawing (its labels are handled below). */
const SKIP = new Set(['script', 'style', 'template', 'code', 'pre']);
/** Attributes read out or shown. */
const ATTRS = ['alt', 'title', 'aria-label', 'placeholder', 'data-project', 'data-map', 'data-count', 'data-kind'];
/** <meta> tags whose content is shown in search results and link previews. */
const META = [
  'meta[name="description"]',
  'meta[property="og:title"]',
  'meta[property="og:description"]',
  'meta[property="og:image:alt"]',
  'meta[name="twitter:title"]',
  'meta[name="twitter:description"]',
  'meta[name="twitter:image:alt"]',
];

/** Stable short id for an English key, so translation files don't repeat the English. */
export const unitId = (key) => createHash('sha1').update(key).digest('hex').slice(0, 10);

const hasWords = (s) => /\p{L}{2,}/u.test(s);
/** Codes like 1C12, U19, F10 and 7KQ4XM, and units like "50 ft", stay as they are in every language. */
export const isCode = (s) => !hasWords(s.replace(/\b(ft|[A-Z]{1,3}\d+[A-Z\d]*|\d+[A-Z]+\d*)\b/g, ''));

const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const squash = (s) => s.replace(/\s+/g, ' ');

/** True when an element holds only text and inline markup, all the way down. */
function pureInline(el) {
  for (const n of el.childNodes) {
    if (n.nodeType === 1) {
      const tag = n.localName;
      if (SKIP.has(tag)) return false;
      if (OPAQUE.has(tag) || tag === 'br') continue;
      if (!INLINE.has(tag) || !pureInline(n)) return false;
    }
  }
  return true;
}

/** The key for an element's contents, and the placeholders' original nodes. */
function keyOf(el) {
  const nodes = {};
  let k = 0;
  const walk = (parent) => {
    let out = '';
    for (const n of parent.childNodes) {
      if (n.nodeType === 3) out += escText(n.data);
      else if (n.nodeType === 1) {
        const tag = n.localName;
        if (tag === 'br') out += '<br/>';
        else if (OPAQUE.has(tag)) {
          const id = `x${++k}`;
          nodes[id] = n;
          out += `<${id}/>`;
        } else {
          const id = `${tag}${++k}`;
          nodes[id] = n;
          out += `<${id}>${walk(n)}</${id}>`;
        }
      }
    }
    return out;
  };
  return { key: squash(walk(el)).trim(), nodes };
}

function textOf(n) {
  return squash(n.textContent).trim();
}

/**
 * Every unit on a page, in reading order. Each has the English key and a `put(translation)` that
 * writes the translation into the page.
 */
export function pageUnits(doc) {
  const units = [];
  const add = (key, put, where) => {
    if (key && hasWords(key) && !isCode(key)) units.push({ key, id: unitId(key), put, where });
  };

  // Text of the sample maps' drawings (landmark names, notes). Space numbers are codes and stay.
  const svgText = (svg) => {
    for (const t of svg.querySelectorAll('text, title, desc')) {
      const no = t.closest('[translate="no"]');
      if (no && svg.contains(no)) continue;
      if (t.querySelector('tspan')) {
        for (const s of t.querySelectorAll('tspan')) add(textOf(s), (v) => (s.textContent = v), 'svg');
      } else add(textOf(t), (v) => (t.textContent = v), 'svg');
    }
  };

  const visit = (el) => {
    const tag = el.localName;
    if (SKIP.has(tag) || el.getAttribute('translate') === 'no') return keepGoing(el);
    if (tag === 'svg') return svgText(el);
    const inline = pureInline(el) && !OPAQUE.has(tag);
    // A row of separate links or label-and-value pairs with no text between them: each is its own unit.
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && hasWords(n.data));
    const parts = [...el.children].filter((c) => hasWords(c.textContent));
    if (
      (inline && !ownText && parts.length > 1) ||
      (inline &&
        !ownText &&
        parts.length === 1 &&
        el.children.length === 1 &&
        INLINE.has(el.children[0].localName) &&
        el.children[0].localName !== 'span')
    ) {
      for (const c of el.children) visit(c);
      return;
    }
    if (inline && hasWords(el.textContent)) {
      const { key, nodes } = keyOf(el);
      // Opaque children keep their own words: an icon's labels, a list's choices.
      for (const n of Object.values(nodes)) {
        if (n.localName === 'svg') svgText(n);
        if (n.localName === 'select') for (const o of n.querySelectorAll('option')) visit(o);
      }
      add(key, (v) => fill(el, v, nodes), 'text');
      return;
    }
    for (const n of [...el.childNodes]) {
      if (n.nodeType === 3 && hasWords(n.data)) {
        const lead = n.data.match(/^\s*/)[0],
          tail = n.data.match(/\s*$/)[0];
        add(squash(escText(n.data)).trim(), (v) => (n.data = lead + unescape(v) + tail), 'text');
      } else if (n.nodeType === 1) visit(n);
    }
  };
  // Inside a part marked translate="no" (a map drawing whose names stay as typed), a part marked
  // translate="yes" is translated again.
  const keepGoing = (el) => {
    for (const yes of el.querySelectorAll('[translate="yes"]')) visit(yes);
  };
  visit(doc.head.querySelector('title') ?? doc.createElement('title'));
  visit(doc.body);

  for (const sel of META)
    for (const m of doc.querySelectorAll(sel))
      add(squash(m.getAttribute('content')).trim(), (v) => m.setAttribute('content', v), 'meta');
  for (const a of ATTRS)
    for (const el of doc.querySelectorAll(`[${a}]`)) {
      if (el.closest('script, template') || skipped(el)) continue;
      add(squash(el.getAttribute(a)).trim(), (v) => el.setAttribute(a, v), 'attr');
    }
  // The sample map's search finds things by name: names that are words are translated, codes stay.
  for (const el of doc.querySelectorAll('[data-find]'))
    if (!skipped(el)) add(squash(el.getAttribute('data-find')).trim(), (v) => el.setAttribute('data-find', v), 'attr');
  return units;
}

/** Inside the nearest translate="no" (and not a translate="yes" inside it). */
const skipped = (el) => el.closest('[translate]')?.getAttribute('translate') === 'no';

const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** The placeholders in a key or translation, sorted, so the two can be compared. */
export function placeholders(s) {
  return (s.match(/<\/?[a-z]+\d+\/?>|<br\/>/g) ?? []).sort();
}

/** Writes a translation into an element, putting its own inline tags and icons back. */
function fill(el, value, nodes) {
  const doc = el.ownerDocument;
  const out = doc.createDocumentFragment();
  // A tiny parser for "text <a1>text</a1> <x2/> <br/>": no attributes, so no HTML parser needed.
  const stack = [out];
  const re = /<(\/?)([a-z]+\d+|br)(\/?)>/g;
  let last = 0,
    m;
  const text = (s) => s && stack[stack.length - 1].append(doc.createTextNode(unescape(s)));
  while ((m = re.exec(value))) {
    text(value.slice(last, m.index));
    last = re.lastIndex;
    const [, close, id, self] = m;
    if (id === 'br') stack[stack.length - 1].append(doc.createElement('br'));
    else if (close) stack.pop();
    else {
      const orig = nodes[id];
      if (!orig) throw new Error(`Unknown placeholder <${id}> in "${value}"`);
      if (self || OPAQUE.has(orig.localName)) stack[stack.length - 1].append(orig.cloneNode(true));
      else {
        const copy = orig.cloneNode(false);
        stack[stack.length - 1].append(copy);
        stack.push(copy);
      }
    }
  }
  text(value.slice(last));
  el.replaceChildren(out);
}

/** Strings in the site's scripts, written as tr('…'). Placeholders in them look like {name}. */
export function scriptStrings(source) {
  const out = [];
  for (const m of source.matchAll(/\btr\(\s*'((?:[^'\\]|\\.)*)'/g)) out.push(m[1].replace(/\\(.)/g, '$1'));
  return out;
}
