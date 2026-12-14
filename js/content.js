/* Shared by the public site and editor. The existing upload service appends
   to each manifest. Reverse at the display boundary so new work leads, and
   reverse again when saving the editor's visible order. */
window.Studio = (() => {
  'use strict';
  const id = value => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value || '');
  const photo = item => typeof item === 'string' ? { src: item } : item;
  function order(slug, photos) {
    // Preserve the existing curated guest list.
    return slug === 'guests' ? photos.slice() : photos.slice().reverse();
  }
  async function read(key) {
    const response = await fetch('/data/' + key + '.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('Unable to load ' + key);
    return response.json();
  }
  const galleries = new Map();
  function gallery(slug) {
    if (!id(slug)) return Promise.resolve([]);
    if (!galleries.has(slug)) {
      galleries.set(slug, read('galleries/' + slug).then(doc =>
        order(slug, doc.photos).map(photo).filter(p => p && p.src)));
    }
    return galleries.get(slug);
  }
  function link(value, host) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password) return '';
      if (host && url.hostname !== host && !url.hostname.endsWith('.' + host)) return '';
      return url.href;
    } catch { return ''; }
  }
  function instagram(value) {
    const handle = String(value || '').trim().replace(/^@/, '');
    if (/^[a-z0-9._]{1,30}$/i.test(handle)) return 'https://www.instagram.com/' + handle + '/';
    return link(handle, 'instagram.com');
  }
  function featured(artist, photos) {
    const work = photos.map(photo).filter(p => !p.kind || p.kind === 'work');
    return work.find(p => p.src === artist.featuredPhoto) || work[0];
  }
  function homeOrder(artists, site) {
    const order = site.freshOrder || [];
    const rank = a => order.includes(a.slug) ? order.indexOf(a.slug) : order.length;
    return artists.slice().sort((a, b) => rank(a) - rank(b));
  }
  // Never treat arbitrary text in site settings as an image URL. Removing a
  // selected gallery photo restores the team picture automatically.
  function coverPhoto(site, photos) {
    return photos.map(photo).find(p => typeof p?.src === 'string' && p.src === site.coverPhoto && p.src.startsWith('/images/')) ||
      {src:'/images/hero-team.jpg', caption:'The I Love You Tattoo crew outside the shop'};
  }
  function searchArtists(artists, query) {
    const term = query.trim().toLowerCase();
    return artists.filter(a => [a.name, a.style, a.role, a.ig].join(' ').toLowerCase().includes(term));
  }
  return { read, gallery, id, photo, order, link, instagram, featured, homeOrder, coverPhoto, searchArtists };
})();
