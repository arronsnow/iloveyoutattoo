(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const grid = get('g-grid');
  const status = get('g-status');
  const pageSize = 12;
  const {el, link, instagram, viewWork, availability} = StudioTiles;
  const filter = get('artist-filter');
  let active, selection, artists, tiles;

  function profile(info,a) {
    info.append(el('div', 'acc-role overline', a.role || 'Artist'), el(get('share-profile')?'h1':'h2', 'profile-name', a.name));
    if (a.style) info.append(el('div', 'acc-style', a.style));
    availability(info,a);
    StudioVisit.hours(a,info);
    const bio = el('div', 'acc-bio');
    const more = el('details', '');
    more.append(el('summary', '', 'Full bio'));
    (a.bio || []).forEach((text, i) => (i < 2 ? bio : more).append(el('p', '', text)));
    if (more.children.length > 1) bio.append(more);
    const actions = el('div', 'acc-actions');
    actions.append(link('Consult with ' + a.name + ' →','/booking/#artist-' + a.slug,'btn-gold'));
    if (Studio.instagram(a.ig)) actions.append(instagram(a.ig));
    actions.append(viewWork());
    if (get('share-profile')) {
      actions.append(link('Save favorites →','/portfolio/#artist-'+a.slug));
    } else actions.append(link('Artist page →', StudioVisit.profile(a.slug)));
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
      const item=window.studioThumbnail(photos,i,label,'gallery-cell');
      if(photos[i].kind==='flash') {
        const state=Discovery.availability(photos[i]);
        item.append(el('span','design-state',state));
        const design=link('', '/flash/#piece-'+encodeURIComponent(photos[i].src),'gallery-cell');
        design.setAttribute('aria-label',state+' flash · '+(photos[i].title||'View design'));
        design.append(...item.childNodes);
        grid.append(design);
        continue;
      }
      grid.append(item);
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
    const tabs = {work:'Current work',flash:'Available flash & art'};
    if (!Object.hasOwn(tabs, kind)) kind = 'work';
    const hash = a.slug + (kind === 'work' ? '' : '/' + kind);
    selection = hash;
    if (updateHash) history.replaceState(null, '', '#' + hash);
    if (changed) {
      tiles.activate(a);
      window.StudioVisit?.track('artist',a.slug);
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
    get('g-title').textContent = a.name + '’s ' + (kind === 'work' ? 'work' : 'flash & art');
    get('g-count').textContent = '';
    get('g-pagination').style.display = 'none';
    grid.replaceChildren();
    status.hidden = false;
    status.textContent = 'Loading gallery…';
    try {
      const all = await Studio.gallery(a.gallery || a.slug);
      if (selection !== hash) return;
      const photos = all.filter(p => (p.kind || 'work') === kind);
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
    // Send bookmarks for the retired service tile and portfolio tab to the dedicated page.
    if ((slug === 'body-piercing' && !artists.some(a => a.slug === slug)) ||
        (slug === 'zoie' && kind === 'piercing')) {
      location.replace('/studio-review-71c9/piercing/' + location.search);
      return;
    }
    filter.value = '';
    tiles.filter(artists);
    get('portfolio').hidden = false;
    get('artist-result').hidden = true;
    select(artists.find(a => a.slug === slug) || artists[0], kind, false);
  }
  async function start() {
    artists = await window.studioArtists;
    const share=document.querySelector?.('#share-profile');
    if (share) {
      artists=artists.filter(a=>a.slug===StudioVisit.query.get('id'));
      if(artists.length) {
        const a=artists[0];
        const url='https://iloveyou.tattoo'+StudioVisit.profile(a.slug);
        document.querySelector('link[rel=canonical]').href=url;
        document.querySelector('meta[property="og:url"]').content=url;
        document.title=a.name+' · Tattoo Artist | I Love You Tattoo';
        document.querySelector('meta[property="og:title"]').content=document.title;
        const description=[a.style,...(a.bio||[]).slice(0,1)].filter(Boolean).join(' · ');
        if(description) document.querySelector('meta[name=description]').content=description;
        StudioVisit.jsonLD({'@context':'https://schema.org','@type':'Person',name:a.name,url,jobTitle:a.role,
          worksFor:{'@type':'Organization',name:'I Love You Tattoo'},sameAs:Studio.instagram(a.ig)||undefined});
        share.onclick=()=>StudioVisit.copy(url,share);
      } else share.hidden=true;
    }
    if (!artists.length) {
      status.textContent = share ? 'Artist unavailable. Browse all artists above.' : 'No artists listed yet.';
      filter.disabled = true;
      return;
    }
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
