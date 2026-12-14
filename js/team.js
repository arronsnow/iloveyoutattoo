(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const grid = get('g-grid');
  const status = get('g-status');
  const pageSize = 12;
  const {el, link, instagram, viewWork, availability, piercingDetails} = StudioTiles;
  const filter = get('artist-filter');
  let active, selection, artists, tiles;

  function profile(info,a) {
    if (a.service) return piercingDetails(info,a,false);
    info.append(el('div', 'acc-role overline', a.role || 'Artist'), el('h2', 'profile-name', a.name));
    if (a.style) info.append(el('div', 'acc-style', a.style));
    availability(info,a);
    const bio = el('div', 'acc-bio');
    const more = el('details', '');
    more.append(el('summary', '', 'Full bio'));
    (a.bio || []).forEach((text, i) => (i < 2 ? bio : more).append(el('p', '', text)));
    if (more.children.length > 1) bio.append(more);
    const actions = el('div', 'acc-actions');
    actions.append(link('Consult with ' + a.name + ' →','/booking/#artist-' + a.slug,'btn-gold'));
    if (Studio.instagram(a.ig)) actions.append(instagram(a.ig));
    if (a.slug === 'zoie') actions.append(link('Body piercing →','/piercing/'));
    actions.append(viewWork());
    if (bio.childElementCount) info.append(bio);
    info.append(actions);
  }

  function search() {
    const query = filter.value.trim();
    const matches = Studio.searchArtists(artists, query);
    tiles.filter(matches);
    get('portfolio').hidden = !matches.length;
    const result = get('artist-result');
    result.hidden = !query;
    result.textContent = !matches.length ? 'No match. Try another name or style.' :
      matches.length === 1 ? '1 match' : matches.length + ' matches';
    if (matches.length && !matches.includes(active)) select(matches[0], 'work', true);
  }

  function paginate(photos, page, label) {
    const pages = Math.ceil(photos.length / pageSize);
    const start = page * pageSize;
    grid.replaceChildren();
    for (let i = start; i < Math.min(photos.length, start + pageSize); i++) {
      grid.append(window.studioThumbnail(photos, i, label, 'gallery-cell'));
    }
    get('g-pagination').style.display = pages > 1 ? 'flex' : 'none';
    function go(to) {
      paginate(photos, to, label);
      grid.scrollIntoView({ block: 'start' });
    }
    get('g-prev').disabled = page === 0;
    get('g-next').disabled = page === pages - 1;
    get('g-prev').onclick = () => go(page - 1);
    get('g-next').onclick = () => go(page + 1);
    get('g-numbers').replaceChildren();
    for (let i = 0; i < pages; i++) {
      const b = el('button', 'page-num' + (i === page ? ' active' : ''), String(i + 1));
      b.onclick = () => go(i);
      get('g-numbers').append(b);
    }
  }

  async function select(a, kind, updateHash) {
    const changed = active !== a;
    active = a;
    const tabs = a.service ? { piercing:'Piercings' } : {work:'Current work',flash:'Available flash & art'};
    if (a.slug === 'zoie') tabs.piercing = 'Piercings';
    if (a.service) kind = 'piercing';
    else if (!Object.hasOwn(tabs, kind)) kind = 'work';
    const hash = a.slug + (kind === 'work' || a.service ? '' : '/' + kind);
    selection = hash;
    if (updateHash) history.replaceState(null, '', '#' + hash);
    if (changed) {
      tiles.activate(a);
      get('g-tabs').hidden = !!a.service;
      get('g-tabs').replaceChildren();
      for (const [key, title] of Object.entries(tabs)) {
        const tab = el('button', 'btn-outline', title);
        tab.dataset.kind = key;
        tab.onclick = () => select(a, key, true);
        get('g-tabs').append(tab);
      }
    }
    for (const tab of get('g-tabs').children) {
      tab.setAttribute('aria-pressed', String(tab.dataset.kind === kind));
    }
    get('g-title').textContent = a.name + '’s ' + (kind === 'work' ? 'work' : kind === 'flash' ? 'flash & art' : 'piercings');
    get('g-count').textContent = '';
    get('g-pagination').style.display = 'none';
    grid.replaceChildren();
    status.hidden = false;
    status.textContent = 'Loading gallery…';
    try {
      const all = await Studio.gallery(kind === 'piercing' ? 'zoie-piercing' : a.gallery || a.slug);
      if (selection !== hash) return;
      const photos = all.filter(p => kind === 'piercing' || (p.kind || 'work') === kind);
      if (!photos.length) {
        status.textContent = kind === 'flash' ? 'No flash listed right now. Ask ' + a.name + ' about available designs.' :
          'More work coming soon.' + (a.ig ? ' Find ' + a.name + ' on Instagram for updates.' : '');
        return;
      }
      status.hidden = true;
      get('g-count').textContent = photos.length + (photos.length === 1 ? ' photo' : ' photos');
      paginate(photos, 0, get('g-title').textContent);
    } catch {
      if (selection === hash) status.textContent = 'Could not load this gallery. Please try again later.';
    }
  }
  function followHash() {
    const [slug, kind] = location.hash.slice(1).toLowerCase().split('/');
    filter.value = '';
    tiles.filter(artists);
    get('portfolio').hidden = false;
    get('artist-result').hidden = true;
    select(artists.find(a => a.slug === slug) || artists[0], kind, false);
  }
  async function start() {
    const [list, photos] = await Promise.all([window.studioArtists, Studio.gallery('zoie-piercing').catch(() => [])]);
    const service = Studio.piercer(list);
    // The service is a directory entry only. Keep the booking roster, staff
    // records, gallery permissions and Fresh Ink ordering unchanged.
    service.label = 'Body piercing';
    service.shortLabel = 'Piercing';
    service.cover = photos[0]?.src;
    artists = list.slice();
    artists.splice(1,0,service);
    tiles = StudioTiles.create(artists,profile,a => select(a,'work',true));
    filter.addEventListener('input',search);
    followHash();
    window.addEventListener('hashchange', () => {
      followHash();
      get('content').scrollIntoView({block:'start'});
    });
  }
  start().catch(() => { status.textContent = 'Could not load the artist list.'; });
})();
