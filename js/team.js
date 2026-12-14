(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const acc = get('acc');
  const panels = new Map();
  const grid = get('g-grid');
  const status = get('g-status');
  const pageSize = 12;
  let active, selection, artists;
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    node.className = cls;
    if (text) node.textContent = text;
    return node;
  }
  const directory = get('artist-index');
  const filter = get('artist-filter');
  let matches = [];
  function panel(a) {
    const row = el('article', 'acc-panel');
    row.id = 'panel-' + a.slug;
    const photo = el('div', 'acc-photo');
    const img = new Image();
    img.alt = '';
    img.src = Studio.portraitPath(a) || '/images/logo-transparent.png';
    if (!a.photo) photo.classList.add('no-photo');
    Studio.framePortrait(img,a);
    img.onerror = () => { img.onerror = null; photo.classList.add('no-photo'); img.src = '/images/logo-transparent.png'; };
    photo.append(img);
    const name = el('button', 'acc-name');
    name.setAttribute('aria-label', a.name);
    name.setAttribute('aria-controls', 'info-' + a.slug);
    if (a.photo) {
      const thumb = new Image();
      thumb.alt = '';
      thumb.onerror = () => thumb.replaceWith(initial(a));
      thumb.src = img.src;
      Studio.framePortrait(thumb,a);
      name.append(thumb);
    } else name.append(initial(a));
    name.append(el('span', 'tile-name', a.name));
    name.onclick = () => {
      if (active !== a) select(a, 'work', true);
    };
    directory.append(name);
    name.onkeydown = e => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const next = matches[(matches.indexOf(a) + step + matches.length) % matches.length];
      panels.get(next.slug).name.focus({preventScroll:true});
      select(next, 'work', true);
    };
    const info = el('div', 'acc-info');
    info.id = 'info-' + a.slug;
    info.append(el('div', 'acc-role overline', a.role || 'Artist'), el('h2', 'profile-name', a.name));
    if (a.style) info.append(el('div', 'acc-style', a.style));
    const availability = el('div', 'acc-availability');
    if (a.hours) availability.append(el('p', '', 'Hours · ' + a.hours));
    if (a.walkIns) availability.append(el('p', '', 'Walk-ins · ' + a.walkIns));
    if (availability.children.length) info.append(availability);
    const bio = el('div', 'acc-bio');
    const more = el('details', '');
    more.append(el('summary', '', 'Full bio'));
    (a.bio || []).forEach((text, i) => (i < 2 ? bio : more).append(el('p', '', text)));
    if (more.children.length > 1) bio.append(more);
    const actions = el('div', 'acc-actions');
    const book = el('a', 'btn-gold', 'Consult with ' + a.name + ' →');
    book.href = '/booking/#artist-' + a.slug;
    actions.append(book);
    const url = Studio.instagram(a.ig);
    if (url) {
      const ig = el('a', 'btn-ig', '@' + a.ig.replace(/^@/, ''));
      ig.href = url;
      ig.target = '_blank';
      ig.rel = 'noopener noreferrer';
      actions.append(ig);
    }
    if (a.slug === 'zoie') {
      const piercing = el('a', 'btn-ig', 'Piercing consult →');
      piercing.href = '/piercingbooking/';
      actions.append(piercing);
    }
    const portfolio = el('button', 'btn-ig see-portfolio', 'View work & flash ↓');
    portfolio.onclick = () => {
      get('g-tabs').firstElementChild.focus({ preventScroll: true });
      get('g-title').scrollIntoView({ block: 'start' });
    };
    actions.append(portfolio);
    if (bio.childElementCount) info.append(bio);
    info.append(actions);
    row.append(photo, info);
    row.addEventListener('transitionend', e => {
      if (tiles && active === a && e.target === row && e.propertyName === 'width') showName(a);
    });
    acc.append(row);
    panels.set(a.slug, { row, info, name, more, second:bio.querySelector('p:nth-of-type(2)') });
  }
  function initial(a) {
    const letter = el('span', 'profile-initial', a.name[0]);
    letter.setAttribute('aria-hidden','true');
    return letter;
  }
  // Reuse the same buttons, links and bio in both layouts. This keeps the
  // selected artist and open portfolio intact when rotating a device.
  let tiles, compact;
  function layout() {
    const wide = getComputedStyle(acc).getPropertyValue('--artist-tiles').trim() === '1';
    const shortBio = wide && innerWidth < 1360;
    if (tiles === wide && compact === shortBio) return;
    const focused = document.activeElement;
    panels.forEach(({row,name,second,more}) => {
      if (tiles !== wide) {
        if (wide) row.prepend(name);
        else directory.append(name);
      }
      // Reserve space for both consultation and portfolio actions on laptops.
      if (second && more.parentNode) {
        if (shortBio) more.firstElementChild.after(second);
        else more.before(second);
      }
    });
    tiles = wide;
    compact = shortBio;
    acc.classList.toggle('tiles', tiles);
    if (focused?.classList.contains('acc-name')) focused.focus({preventScroll:true});
    if (active) showName(active);
  }
  function filterPanels() {
    for (const a of artists) {
      const panel = panels.get(a.slug);
      panel.name.hidden = panel.row.hidden = !matches.includes(a);
    }
    acc.style.setProperty('--others', Math.max(0,matches.length-1));
  }
  function search() {
    const query = filter.value.trim();
    matches = Studio.searchArtists(artists, query);
    filterPanels();
    acc.hidden = get('portfolio').hidden = !matches.length;
    const result = get('artist-result');
    result.hidden = !query;
    result.textContent = !matches.length ? 'No match. Try another name or style.' :
      matches.length === 1 ? '1 artist' : matches.length + ' artists';
    if (matches.length && !matches.includes(active)) select(matches[0], 'work', true);
    else if (matches.length) showName(active);
  }
  function showName(a) {
    const {row, name:button} = panels.get(a.slug);
    if (tiles) {
      if (acc.scrollWidth > acc.clientWidth + 1) {
        const strip = acc.getBoundingClientRect(), rect = row.getBoundingClientRect();
        const delta = rect.left < strip.left ? rect.left - strip.left :
          rect.right > strip.right ? rect.right - strip.right : 0;
        if (delta) acc.scrollBy({left:delta,behavior:'instant'});
      }
      return;
    }
    const left = button.offsetLeft - (directory.clientWidth - button.offsetWidth) / 2;
    directory.scrollTo({left, behavior:'instant'});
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
    const tabs = { work: 'Current work', flash: 'Available flash & art' };
    if (a.slug === 'zoie') tabs.piercing = 'Piercings';
    if (!Object.hasOwn(tabs, kind)) kind = 'work';
    const hash = a.slug + (kind === 'work' ? '' : '/' + kind);
    selection = hash;
    if (updateHash) history.replaceState(null, '', '#' + hash);
    if (changed) {
      panels.forEach(({ row, name, info }, slug) => {
        const on = slug === a.slug;
        row.classList.toggle('open', on);
        name.setAttribute('aria-pressed', String(on));
        info.inert = !on;
        if (on) info.scrollTop = 0;
      });
      showName(a);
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
    matches = artists;
    filterPanels();
    acc.hidden = get('portfolio').hidden = false;
    get('artist-result').hidden = true;
    const a = artists.find(a => a.slug === slug) || artists[0];
    select(a, kind, false);
    showName(a);
  }
  window.studioArtists.then(list => {
    artists = list;
    if (!list.length) { status.textContent = 'No artists listed yet.'; filter.disabled = true; return; }
    filter.addEventListener('input', search);
    list.forEach(panel);
    layout();
    followHash();
    window.addEventListener('resize', layout);
    requestAnimationFrame(() => requestAnimationFrame(() => acc.classList.add('ready')));
    window.addEventListener('hashchange', () => {
      followHash();
      get('content').scrollIntoView({block:'start'});
    });
  }).catch(() => { status.textContent = 'Could not load the artist list.'; });
})();
