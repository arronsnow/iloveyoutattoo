/* ─────────────────────────────────────────
   Admin data layer

   Loads the JSON under data/, tracks which files the editor has
   changed, and hands them to whatever can persist them.

   Persistence is pluggable. On the live site ILYData.backend is the
   sign-in service, and save() publishes straight to the repo. With no
   backend — the local preview — save() falls back to downloading the
   changed files so they can be committed by hand.
   ───────────────────────────────────────── */
window.ILYData = (function () {
  'use strict';

  var FILES = {
    artists:  'data/artists.json',
    events:   'data/events.json',
    store:    'data/store.json',
    aftercare: 'data/aftercare.json',
    site:     'data/site.json',
    theme:    'data/theme.json',
    sections: 'data/sections.json',
    reviews:  'data/reviews.json'
  };

  var GALLERIES = ['guests', 'shop', 'events', 'store', 'zoie-piercing'];

  // An empty manifest still needs a folder for the first upload.
  function folder(slug) {
    var doc = get('gallery:' + slug);
    var first = doc && doc.photos && Studio.photo(doc.photos[0]);
    var match = first && /^\/images\/(.+)\/[^/]+$/.exec(first.src);
    if (match) return match[1];
    var special = new Map([['shop', 'the shop'], ['guests', 'guests'], ['events', 'events'],
      ['store', 'store'], ['zoie', 'tattoo galleries/zoie tattoo'], ['zoie-piercing', 'tattoo galleries/zoie piercing']]);
    return special.get(slug) || 'tattoo galleries/' + slug;
  }

  var cache = {};      // key -> parsed JSON
  var original = {};   // key -> pristine JSON string, for dirty checks
  var listeners = [];

  function path(key) {
    if (FILES[key]) return FILES[key];
    if (key.indexOf('gallery:') === 0) return 'data/galleries/' + key.slice(8) + '.json';
    throw new Error('unknown data key: ' + key);
  }

  function fetchJSON(p) {
    return fetch('/' + p, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(p + ' -> ' + r.status);
      return r.json();
    });
  }

  function load(key) {
    if (cache[key]) return Promise.resolve(cache[key]);
    return fetchJSON(path(key)).then(function (doc) {
      if (key.startsWith('gallery:')) doc.photos = Studio.order(key.slice(8), doc.photos);
      cache[key] = doc;
      original[key] = JSON.stringify(doc);
      return doc;
    });
  }

  async function loadAll() {
    async function attempt(key) {
      try { await load(key); }
      catch (e) { console.warn('could not load', key, e.message); }
    }
    await Promise.all(Object.keys(FILES).map(attempt));
    var assigned = window.ILYAuth ? window.ILYAuth.ownGalleries() : [];
    var ids = (get('artists') || []).map(a => a.gallery || a.slug).concat(assigned);
    ids.forEach(id => { if (Studio.id(id) && !GALLERIES.includes(id)) GALLERIES.push(id); });
    await Promise.all(GALLERIES.map(g => attempt('gallery:' + g)));
    return cache;
  }

  function get(key) { return cache[key]; }

  function touch(key) {
    listeners.forEach(function (fn) { try { fn(dirtyKeys()); } catch (e) {} });
  }

  function dirtyKeys() {
    return Object.keys(cache).filter(function (k) {
      return JSON.stringify(cache[k]) !== original[k];
    });
  }

  function isDirty() { return dirtyKeys().length > 0; }
  function onChange(fn) { listeners.push(fn); }

  /* No backend: hand the changed files to the browser so they can be
     dropped into the repo. Only reachable in the local preview. */
  function downloadFallback(files) {
    Object.keys(files).forEach(function (p, i) {
      setTimeout(function () {
        var blob = new Blob([files[p]], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = p.split('/').pop();
        a.click();
        URL.revokeObjectURL(a.href);
      }, i * 250);   // browsers throttle simultaneous downloads
    });
    return Promise.resolve({ mode: 'download', count: Object.keys(files).length });
  }

  function save() {
    var keys = dirtyKeys();
    if (!keys.length) return Promise.resolve({ mode: 'noop', count: 0 });

    var files = {};
    var snapshot = {};
    var created = [];
    keys.forEach(function (k) {
      snapshot[k] = JSON.stringify(cache[k]);
      var doc = JSON.parse(snapshot[k]);
      if (k.startsWith('gallery:')) doc.photos = Studio.order(k.slice(8), doc.photos);
      // Create new portfolios with a unique id alongside the roster, in
      // the same commit. An old gallery is never overwritten on rehire.
      if (k === 'artists' && window.ILYAuth.isOwner()) {
        doc.forEach(function (artist, i) {
          if (artist.gallery) return;
          var id = artist.slug + '-' + crypto.randomUUID().slice(0, 8);
          var manifest = { id: id, title: artist.name, photos: [] };
          artist.gallery = id;
          created.push({ artist: cache[k][i], doc: manifest });
          files[path('gallery:' + id)] = JSON.stringify(manifest, null, 2) + '\n';
        });
        snapshot[k] = JSON.stringify(doc);
      }
      files[path(k)] = JSON.stringify(doc, null, 2) + '\n';
    });

    var send = (api.backend && typeof api.backend.commit === 'function')
      ? api.backend.commit(files)
      : downloadFallback(files);

    return Promise.resolve(send).then(function (res) {
      created.forEach(function (item) {
        item.artist.gallery = item.doc.id;
        GALLERIES.push(item.doc.id);
        var key = 'gallery:' + item.doc.id;
        cache[key] = item.doc;
        original[key] = JSON.stringify(item.doc);
      });
      keys.forEach(function (k) { original[k] = snapshot[k]; });
      touch();
      return res || { mode: 'saved', count: keys.length };
    });
  }

  /* The service updates a gallery manifest itself when a photo is
     uploaded, so take its version as the new baseline rather than
     leaving the editor looking dirty against a file it did not change. */
  function resync(key, doc) {
    cache[key] = doc;
    original[key] = JSON.stringify(doc);
    touch();
  }

  function revert() {
    Object.keys(original).forEach(function (k) { cache[k] = JSON.parse(original[k]); });
    touch();
  }

  var api = {
    FILES: FILES,
    GALLERIES: GALLERIES,
    load: load,
    loadAll: loadAll,
    get: get,
    touch: touch,
    dirtyKeys: dirtyKeys,
    isDirty: isDirty,
    onChange: onChange,
    save: save,
    resync: resync,
    revert: revert,
    path: path,
    folder: folder,
    backend: null      // set by the sign-in service
  };
  return api;
})();
