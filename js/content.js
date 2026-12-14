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
    return artists.filter(a => [a.name, a.style, a.role, a.ig, a.label].join(' ').toLowerCase().includes(term));
  }
  function portraitPath(artist) {
    const src = artist.photo;
    return !src ? '' : src.startsWith('/images/') ? src : '/images/artists/' + encodeURIComponent(src);
  }
  function portraitPoint(value) {
    const match = /^(\d{1,3})% (\d{1,3})%$/.exec(value || '');
    if (!match || +match[1] > 100 || +match[2] > 100) return null;
    return {x:Number(match[1]),y:Number(match[2])};
  }
  // A focal point is a location in the uncut source. Center it in each
  // viewport as far as the available image allows, without leaving gaps.
  function portraitPosition(point, sourceWidth, sourceHeight, width, height) {
    if (!(sourceWidth && sourceHeight && width && height)) return '50% 50%';
    const scale = Math.max(width / sourceWidth, height / sourceHeight);
    function position(percent, source, frame) {
      const overflow = source * scale - frame;
      if (overflow < 0.01) return '50%';
      const ratio = (percent * source * scale - 50 * frame) / overflow;
      return Math.max(0, Math.min(100,ratio)).toFixed(3) + '%';
    }
    return position(point.x,sourceWidth,width) + ' ' + position(point.y,sourceHeight,height);
  }
  const points = new WeakMap();
  let sizes;
  function positionPortrait(img) {
    const point = points.get(img);
    if (point) img.style.objectPosition = portraitPosition(point, img.naturalWidth, img.naturalHeight,
      img.clientWidth, img.clientHeight);
  }
  function framePortrait(img, artist) {
    const point = portraitPoint(artist.portraitFocus);
    if (!point) {
      points.delete(img);
      sizes?.unobserve(img);
      img.style.objectPosition = portraitPoint(artist.pos) ? artist.pos : '';
      return;
    }
    if (!points.has(img)) {
      sizes ||= new ResizeObserver(entries => entries.forEach(entry => positionPortrait(entry.target)));
      sizes.observe(img);
      img.addEventListener('load', () => positionPortrait(img));
    }
    points.set(img,point);
    positionPortrait(img);
  }
  function changePortrait(artist, path) {
    if (artist.photo === path) return;
    artist.photo = path;
    delete artist.portraitFocus;
    delete artist.pos;
  }
  const piercingGroups = {ears:'Ear piercings', face:'Facial piercings', jewelry:'Jewelry'};
  function piercingCollections(photos) {
    const groups = [];
    for (const [slug, name] of Object.entries(piercingGroups)) {
      const items = photos.map(photo).filter(p => p?.src && p.collection === slug);
      if (items.length) groups.push({slug, name, collection:slug, photos:items, photo:items[0].src});
    }
    return groups;
  }
  function piercer(roster) {
    const person = roster.find(a => a.slug === 'zoie');
    let slug = 'body-piercing';
    while (roster.some(a => a.slug === slug)) slug += '-service';
    return {...person, name:person?.name || 'The studio', slug, service:true, hasProfile:!!person,
      role:'Resident piercer', style:'Piercing · Jewelry'};
  }
  return { piercingGroups, piercingCollections, piercer, read, gallery, id, photo, order, link, instagram, featured, homeOrder, coverPhoto, searchArtists,
    portraitPath, portraitPoint, portraitPosition, framePortrait, changePortrait };
})();
