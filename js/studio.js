/* Public collections. Staff-entered text is never inserted as HTML. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  function element(tag, css, text) {
    const el = document.createElement(tag);
    if (css) el.className = css;
    if (text) el.textContent = text;
    return el;
  }
  function external(anchor, url) {
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    return anchor;
  }
  function image(src, alt) {
    const img = new Image();
    img.alt = alt;
    window.StudioThumb(img,src);
    return img;
  }
  function email(site, subject) {
    return (site.emailHref || 'mailto:iloveyoutattoo143@gmail.com') + '?subject=' + encodeURIComponent(subject);
  }

  // Native modal traps focus and supports Escape and return to the trigger.
  function view(photos, start, name) {
    const dialog = element('dialog', 'studio-view');
    dialog.setAttribute('aria-label', name);
    const img = new Image();
    const count = element('p');
    count.setAttribute('aria-live', 'polite');
    let i = start;
    function show(delta) {
      i = (i + delta + photos.length) % photos.length;
      const p = photos[i];
      StudioMedia.set(img,p.src);
      img.alt = p.caption || name;
      count.textContent = (i + 1) + ' / ' + photos.length + (p.caption ? ' · ' + p.caption : '');
    }
    function control(label, symbol, action) {
      const btn = element('button', '', symbol);
      btn.setAttribute('aria-label', label);
      btn.onclick = action;
      return btn;
    }
    dialog.append(img, control('Close photos', '×', () => dialog.close()));
    if (photos.length > 1) {
      dialog.append(control('Previous photo', '‹', () => show(-1)), control('Next photo', '›', () => show(1)));
    }
    dialog.append(count);
    dialog.onkeydown = e => {
      if (e.key === 'ArrowLeft') show(-1);
      if (e.key === 'ArrowRight') show(1);
    };
    dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
    dialog.onclose = () => dialog.remove();
    show(0);
    document.body.append(dialog);
    dialog.showModal();
  }
  function thumbnail(photos, i, label, css) {
    const btn = element('button', css);
    btn.type = 'button';
    btn.setAttribute('aria-label', label + ' · View photo ' + (i + 1) + ' of ' + photos.length);
    btn.append(image(photos[i], photos[i].title || photos[i].caption || label));
    btn.onclick = () => view(photos, i, label);
    return btn;
  }
  window.studioThumbnail = thumbnail;

  async function shop() {
    const grid = byId('shop-grid'), more = byId('shop-more'), count = byId('shop-count');
    const photos = await Studio.gallery('shop');
    let shown = 0;
    function append() {
      const end = Math.min(shown + 30, photos.length);
      while (shown < end) grid.append(thumbnail(photos, shown++, 'From the shop', 'shop-gallery-item'));
      count.textContent = shown ? shown + ' of ' + photos.length + ' photos' : 'No shop photos yet.';
      more.hidden = shown >= photos.length;
    }
    more.onclick = () => {
      const first = shown;
      append();
      grid.children[first].focus({ preventScroll: true });
      grid.children[first].scrollIntoView({ block: 'start', behavior: 'instant' });
    };
    append();
  }
  async function guests() {
    const site = await window.studioSite;
    const url = StudioLinks.form(site,'guestForm');
    const apply = byId('guest-apply');
    if(window.studioRequestRoute?.('guestForm',site,byId('guest-request'))){
      document.querySelector('.page-hero-sub').textContent='Planning a visit to Maryville? Request a guest spot below.';
    }else if (url) {
      const studioForm = StudioLinks.shared(site);
      if (!studioForm) document.querySelector('.page-hero-sub').textContent =
        'Planning a visit to Maryville? Request a guest spot using the form below.';
      const emailLink = element('a', 'btn-outline', 'Email a guest request →');
      emailLink.href = email(site, 'Guest spot request');
      apply.after(emailLink);
      external(apply, url);
      apply.textContent = studioForm ? 'Studio appointment form →' : 'Open guest form in new tab →';
      const frame = element('iframe', 'guest-form');
      frame.title = studioForm ? 'Tattoo appointment request' : 'Guest artist spot request';
      byId('guest-request').after(frame);
      window.mountStudioForm(frame,url);
    } else {
      apply.href = email(site, 'Guest spot request');
    }
    const photos = await Studio.gallery('guests');
    byId('guest-status').hidden = !!photos.length;
    byId('guest-status').textContent = 'Check back for visiting artists.';
    for (const p of photos) {
      const ig = Studio.instagram(p.ig);
      const card = element('article');
      const tile = element(ig ? 'a' : 'div', 'guest-item');
      if (ig) external(tile, ig);
      const name = p.caption || p.ig || 'Guest artist';
      tile.append(image(p, ''), element('span', 'guest-cap', name + (ig ? ' · Instagram' : '')));
      card.append(tile);
      if (p.visitDate && p.visitDate>=Discovery.now().slice(0,10))card.append(element('p','guest-info','Visiting '+new Date(p.visitDate+'T12:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'})));
      if (p.info) card.append(element('p', 'guest-info', p.info));
      byId('guest-grid').append(card);
    }
  }
  async function care() {
    const root = byId('care-guides');
    const piercing = root.hasAttribute('data-piercing');
    const guides = await Studio.read('aftercare');
    const visible = guides.filter((g, i) => (window.ILYDraftView || (g.approvedAt && !g.hidden)) && (piercing ? i === 3 : i < 3));
    if (!visible.length) return;
    root.replaceChildren();
    visible.forEach((g, i) => {
      const panel = element('details', 'care-guide');
      panel.id='guide-'+(guides.indexOf(g)+1);
      panel.open = location.hash.startsWith('#guide-') ? location.hash==='#'+panel.id : i===0;
      const heading = element('summary');
      const status=window.ILYDraftView?(!g.approvedAt?'Needs approval · ':g.hidden?'Hidden · ':''):'';
      heading.append(element('span', '', g.title), element('small', '', status+(g.subtitle||'')));
      const steps = element('ol');
      g.steps.forEach(step => steps.append(element('li', '', step)));
      const url = Studio.link(g.source);
      panel.append(heading, steps);
      if (url) panel.append(external(element('a', 'section-link', piercing ? 'Association of Professional Piercers →' : 'Product instructions →'), url));
      root.append(panel);
    });
    function followGuide(){
      const match=[...root.children].find(el=>'#'+el.id===location.hash);
      if(!match)return;
      match.open=true;
      match.scrollIntoView({block:'start'});
    }
    followGuide();
    window.addEventListener('hashchange',followGuide);
  }
  if (byId('shop-grid')) shop().catch(() => byId('shop-count').textContent = 'Photos unavailable. Please try again later.');
  if (byId('guest-grid')) guests().catch(() => byId('guest-status').textContent = 'Guest photos unavailable. Try again later.');
  if (byId('care-guides')) care().catch(() => {});
})();
