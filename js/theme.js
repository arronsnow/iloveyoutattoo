/* Public pages embedded by the signed-in owner can render the editor's
   current content. Direct visits always read published data. */
(() => {
  if (window === window.parent || !new URLSearchParams(location.search).has('studio-preview')) return;
  let snapshot;
  try {
    if (parent.location.origin !== location.origin ||
        parent.document.getElementById('preview-frame')?.contentWindow !== window) return;
    snapshot = parent.ILYPreview;
  } catch { return; }
  if (!snapshot) return;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    const key = url.pathname.slice(1);
    if (url.origin === location.origin && Object.hasOwn(snapshot.docs,key)) {
      return Promise.resolve(Response.json(snapshot.docs[key]));
    }
    return nativeFetch(input,init);
  };
  const image = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', { ...image, set(src) {
    image.set.call(this,snapshot.images[src] || src);
  }});
  document.addEventListener('click',e => {
    const a=e.target.closest('a');
    if(!a)return;
    e.preventDefault();
    const url = new URL(a.href);
    if(url.origin !== location.origin || ['/booking/','/piercingbooking/','/tattoobooking/'].includes(url.pathname) || url.pathname.startsWith('/admin')) return;
    url.searchParams.set('studio-preview','1');
    location.href=url.href;
  },true);
  window.ILYTPreview=true;
})();
/* ─────────────────────────────────────────
   I Love You Tattoo - Theme runtime

   Applies theme overrides saved by the admin
   editor (admin/theme.html). Two sources:

   1. localStorage - a theme saved in THIS browser.
      Used so staff can preview changes on the real
      site before committing them.
   2. postMessage - live updates from the editor
      while its preview iframe is open.

   3. data/theme.json - the PUBLISHED theme, committed to
      the repo by the admin. Every visitor sees this.

   Precedence: published theme loads for everyone, then any
   locally-saved staff preview is layered on top so editors
   can try changes without shipping them.
   ───────────────────────────────────────── */
(function () {
  'use strict';

  var STORAGE_KEY = 'ilyt-theme';

  // Fonts the editor offers. Keyed by the family name so we can
  // build a Google Fonts URL for any of them on demand.
  var GOOGLE_FONTS = {
    'Playfair Display':   'ital,wght@0,400;0,700;1,400;1,700',
    'Cormorant Garamond': 'ital,wght@0,400;0,600;1,400',
    'Libre Baskerville':  'ital,wght@0,400;0,700;1,400',
    'DM Serif Display':   'ital@0;1',
    'Bodoni Moda':        'ital,wght@0,400;0,700;1,400',
    'Abril Fatface':      '',
    'Crimson Text':       'ital,wght@0,400;0,600;1,400',
    'Lora':               'ital,wght@0,400;0,600;1,400',
    'EB Garamond':        'ital,wght@0,400;0,600;1,400',
    'Spectral':           'ital,wght@0,300;0,400;1,400',
    'DM Sans':            'wght@300;400;500;700',
    'Inter':              'wght@300;400;500;600',
    'Work Sans':          'wght@300;400;500;600',
    'Montserrat':         'wght@300;400;500;600',
    'Karla':              'wght@300;400;500;600',
    'Jost':               'wght@300;400;500;600'
  };

  var loaded = {};

  /* Pull "Playfair Display" out of a stack like: 'Playfair Display', serif */
  function familyOf(stack) {
    var m = String(stack).match(/^\s*['"]?([^'",]+)['"]?/);
    return m ? m[1].trim() : null;
  }

  function ensureFont(stack) {
    var fam = familyOf(stack);
    if (!fam || loaded[fam] || !(fam in GOOGLE_FONTS)) return;
    loaded[fam] = true;
    var axis = GOOGLE_FONTS[fam];
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=' +
      fam.replace(/ /g, '+') + (axis ? ':' + axis : '') + '&display=swap';
    document.head.appendChild(link);
  }

  function apply(theme) {
    if (!theme) return;
    var root = document.documentElement;
    Object.keys(theme).forEach(function (key) {
      var value = theme[key];
      if (value === null || value === undefined || value === '') {
        root.style.removeProperty('--' + key);
        return;
      }
      root.style.setProperty('--' + key, value);
      if (key.indexOf('font-') === 0) ensureFont(value);
    });
  }

  function read() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (e) {
      return null;
    }
  }

  /* theme.json is nested for readability; the applier wants a flat
     map of CSS custom-property names to values. */
  function flatten(doc) {
    if (!doc) return null;
    var out = {};
    Object.keys(doc.fonts || {}).forEach(function (k) { out['font-' + k] = doc.fonts[k]; });
    Object.keys(doc.colors || {}).forEach(function (k) { out[k] = doc.colors[k]; });
    return out;
  }

  // Apply any saved staff preview immediately to avoid a flash of
  // the default palette.
  apply(read());

  // Then the published theme, which every visitor gets. A staff
  // preview is re-applied afterwards so it still wins locally.
  fetch('/data/theme.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (doc) { apply(flatten(doc)); apply(read()); })
    .catch(function () { /* fall back to the defaults in css/main.css */ });

  // Live preview: the editor posts the working theme on every change.
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent) return;
    var data = e.data;
    if (!data || data.type !== 'ilyt-theme') return;
    if (data.reset) {
      var root = document.documentElement;
      (data.keys || []).forEach(function (k) { root.style.removeProperty('--' + k); });
    }
    apply(data.theme);
  });

  // Expose for the editor page itself.
  window.ILYTTheme = {
    apply: apply,
    read: read,
    ensureFont: ensureFont,
    fonts: GOOGLE_FONTS,
    STORAGE_KEY: STORAGE_KEY
  };
})();
