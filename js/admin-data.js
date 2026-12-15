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
  var staged = {};
  var justPublished = {};
  function media(src) { return staged[src] || justPublished[src] || src; }
  function stage(src, url) { staged[src] = url; }
  function createGallery(id, title) {
    if (get('gallery:' + id)) throw new Error('Gallery already exists.');
    cache['gallery:' + id] = { id, title, photos: [] };
    GALLERIES.push(id);
  }
  function removeDraftGallery(id) {
    var key = 'gallery:' + id;
    if (!cache[key] || original[key]) return;
    delete cache[key];
    GALLERIES.splice(GALLERIES.indexOf(id), 1);
  }
  function storageDoc(k, value) {
    const doc = JSON.parse(JSON.stringify(value));
    if (k.startsWith('gallery:')) doc.photos = Studio.order(k.slice(8), doc.photos);
    return doc;
  }
  function currentDocs() {
    return Object.fromEntries(Object.entries(cache).map(([k, doc]) => [path(k), storageDoc(k, doc)]));
  }
  function photosInUse() {
    const active = new Set();
    for (const key of Object.keys(cache)) {
      if (key.startsWith('gallery:')) cache[key].photos.forEach(p => {const item=Studio.photo(p);active.add(item.src);if(item.thumb)active.add(item.thumb);});
    }
    return Object.fromEntries(Object.entries(staged).filter(([path]) => active.has(path)));
  }
  function baseline(key) {
    return original[key] ? JSON.parse(original[key]) : null;
  }
  function draft() {
    const entries = dirtyKeys().map(key => ({ key, base: original[key] ?? null, value: cache[key] }));
    return { entries, images: photosInUse() };
  }
  function restore(d) {
    if (!d || !Array.isArray(d.entries) || !d.entries.length) return;
    if (d.entries.some(item => item.base !== (original[item.key] ?? null) ||
      (!original[item.key] && !/^gallery:[a-z0-9-]+$/.test(item.key)))) {
      throw new Error('The website changed since this draft was saved. It has been kept separate.');
    }
    for (const item of d.entries) {
      if (item.base === null) createGallery(item.key.slice(8), item.value.title);
      cache[item.key] = item.value;
    }
    staged = d.images || {};
    touch();
  }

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
    var expected = {};
    keys.forEach(function (k) {
      expected[path(k)] = original[k] ? storageDoc(k, baseline(k)) : null;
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
          expected[path('gallery:' + id)] = null;
          files[path('gallery:' + id)] = JSON.stringify(manifest, null, 2) + '\n';
        });
        snapshot[k] = JSON.stringify(doc);
      }
      files[path(k)] = JSON.stringify(doc, null, 2) + '\n';
    });

    const images = photosInUse();
    if (!api.backend && Object.keys(images).length) throw new Error('Photo publishing needs the admin service.');
    var send = (api.backend && typeof api.backend.commit === 'function')
      ? api.backend.commit(files, { expected, images })
      : downloadFallback(files);

    return Promise.resolve(send).then(function (res) {
      created.forEach(function (item) {
        item.artist.gallery = item.doc.id;
        GALLERIES.push(item.doc.id);
        var key = 'gallery:' + item.doc.id;
        cache[key] = item.doc;
        original[key] = JSON.stringify(item.doc);
      });
      if (res?.aliases && Object.keys(res.aliases).length) {
        const remap = raw => JSON.stringify(JSON.parse(raw), (_, value) =>
          typeof value==='string' && Object.hasOwn(res.aliases,value) ? res.aliases[value] : value);
        for (const k of keys) {
          snapshot[k] = remap(snapshot[k]);
          cache[k] = JSON.parse(remap(JSON.stringify(cache[k])));
        }
        for (const [src, dest] of Object.entries(res.aliases)) justPublished[dest]=images[src];
      }
      keys.forEach(function (k) { original[k] = snapshot[k]; });
      Object.assign(justPublished, images);
      staged = {};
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
    staged = {};
    GALLERIES.slice().forEach(removeDraftGallery);
    Object.keys(original).forEach(function (k) { cache[k] = JSON.parse(original[k]); });
    touch();
  }

  var api = {
    draft, restore, baseline, currentDocs, stage, media, photosInUse, createGallery, removeDraftGallery,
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
