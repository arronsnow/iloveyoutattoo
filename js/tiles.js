/* One responsive set of controls for artist profiles and piercing collections. */
window.StudioTiles = (() => {
  'use strict';
  const get = id => document.getElementById(id);
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function link(text,href,cls='btn-ig') {
    const a = el('a',cls,text);
    a.href = href;
    return a;
  }
  function instagram(handle) {
    const anchor = link('@' + handle.replace(/^@/,''), Studio.instagram(handle));
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    return anchor;
  }
  function viewWork(title='View work & flash ↓') {
    const jump = el('button','btn-ig see-portfolio',title);
    jump.onclick = () => {
      const tabs = get('g-tabs');
      const tab = !tabs.hidden && tabs.querySelector('[aria-pressed=true]');
      (tab || get('g-title')).focus({preventScroll:true});
      get('g-title').scrollIntoView({block:'start'});
    };
    return jump;
  }
  function availability(info,artist) {
    const box = el('div','acc-availability');
    if (artist.hours) box.append(el('p','','Hours · ' + artist.hours));
    if (artist.walkIns) box.append(el('p','','Walk-ins · ' + artist.walkIns));
    if (box.children.length) info.append(box);
  }
  function piercingDetails(info,artist,standalone) {
    info.append(el('div','acc-role overline',standalone ? 'Resident piercer' : 'Body piercing'),
      el('h2','profile-name',artist.name),
      el('div','acc-style',standalone ? 'Placement & jewelry' : 'Resident piercer'));
    availability(info, artist);
    const intro = el('div','acc-bio');
    intro.append(el('p','',artist.piercingIntro || 'Talk with us about placement, jewelry and the look you have in mind.'));
    const actions = el('div','acc-actions');
    actions.append(link('Piercing consult →','/piercingbooking/','btn-gold'),
      standalone ? viewWork('View piercings ↓') : link('Piercing gallery →','/piercing/','btn-ig see-portfolio'));
    if (!standalone) actions.append(link('Aftercare ↓','/piercing/#aftercare'));
    if (Studio.instagram(artist.ig)) actions.append(instagram(artist.ig));
    if (standalone && artist.hasProfile) actions.append(link('Tattoo profile →','/team/#zoie'));
    info.append(intro,actions);
  }

  function create(entries, renderDetails, choose) {
    const acc = get('acc');
    const panels = new Map();
    const directory = get('artist-index');
    let matches = entries, active;
    function panel(a) {
      const row = el('article', 'acc-panel');
      row.id = 'panel-' + a.slug;
      const label = a.label || a.name;
      if (a.service) row.classList.add('service-tile');
      if (a.collection) row.classList.add('collection-tile');
      const photo = el('div', 'acc-photo');
      const img = new Image();
      img.alt = '';
      img.src = Studio.portraitPath(a) || '/images/logo-transparent.png';
      if (!a.photo) photo.classList.add('no-photo');
      Studio.framePortrait(img,a);
      img.onerror = () => { img.onerror = null; photo.classList.add('no-photo'); img.src = '/images/logo-transparent.png'; };
      photo.append(img);
      const name = el('button', 'acc-name');
      name.setAttribute('aria-label', label);
      name.setAttribute('aria-controls', 'info-' + a.slug);
      if (a.photo || a.cover) {
        const thumb = new Image();
        thumb.alt = '';
        thumb.onerror = () => thumb.replaceWith(initial(a));
        thumb.src = a.cover || img.src;
        if (a.cover) {
          const cover = new Image();
          cover.alt = '';
          cover.className = 'service-cover';
          cover.onerror = () => cover.remove();
          cover.src = a.cover;
          photo.append(cover);
        } else Studio.framePortrait(thumb,a);
        name.append(thumb);
      } else name.append(initial(a));
      name.append(el('span', 'tile-name', label));
      if (a.shortLabel) name.append(el('span', 'tile-short', a.shortLabel));
      name.onclick = () => {
        if (active !== a) choose(a);
      };
      directory.append(name);
      name.onkeydown = e => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const next = matches[(matches.indexOf(a) + step + matches.length) % matches.length];
        panels.get(next.slug).name.focus({preventScroll:true});
        choose(next);
      };
      const info = el('div', 'acc-info');
      info.id = 'info-' + a.slug;
      renderDetails(info,a);
      const more = info.querySelector('details');
      const second = info.querySelector('.acc-bio > p:nth-of-type(2)');
      row.append(photo, info);
      row.addEventListener('transitionend', e => {
        if (tiles && active === a && e.target === row && e.propertyName === 'width') showName(a);
      });
      acc.append(row);
      panels.set(a.slug, { row, info, name, more, second });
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
        if (second && more?.parentNode) {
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
    function filter(list) {
      matches = list;
      for (const a of entries) {
        const panel = panels.get(a.slug);
        panel.name.hidden = panel.row.hidden = !matches.includes(a);
      }
      acc.hidden = !matches.length;
      acc.style.setProperty('--others', Math.max(0,matches.length-1));
      if (matches.includes(active)) showName(active);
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

    function activate(a) {
      if (active !== a) {
        active = a;
        panels.forEach(({row,name,info}, slug) => {
          const on = slug === a.slug;
          row.classList.toggle('open', on);
          name.setAttribute('aria-pressed', String(on));
          info.inert = !on;
          if (on) info.scrollTop = 0;
        });
      }
      showName(a);
    }
    entries.forEach(panel);
    layout();
    filter(entries);
    window.addEventListener('resize', layout);
    requestAnimationFrame(() => requestAnimationFrame(() => acc.classList.add('ready')));
    return { activate,filter };
  }
  return { create, el, link, instagram, viewWork, availability, piercingDetails };
})();
