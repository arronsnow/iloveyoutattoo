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
    img.loading = 'lazy';
    img.src = src;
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
      img.src = p.src;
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
    btn.append(image(photos[i].src, photos[i].caption || label));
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
    const url = Studio.link(site.guestForm, 'jotform.com');
    const apply = byId('guest-apply');
    if (url) {
      const studioForm = url.split('?')[0] === 'https://www.jotform.com/app/251847711631154';
      if (!studioForm) document.querySelector('.page-hero-sub').textContent =
        'Planning a visit to Maryville? Request a guest spot using the form below.';
      const emailLink = element('a', 'btn-outline', 'Email a guest request →');
      emailLink.href = email(site, 'Guest spot request');
      apply.after(emailLink);
      external(apply, url);
      apply.textContent = studioForm ? 'Studio appointment form ↗' : 'Open guest form in new tab ↗';
      const frame = element('iframe', 'guest-form');
      frame.title = studioForm ? 'Tattoo appointment request' : 'Guest artist spot request';
      if (window.ILYTPreview) {
        frame.srcdoc = '<p style="padding:2rem;font:16px system-ui">Jotform is disabled while previewing changes.</p>';
        frame.style.height = '120px';
      } else frame.src = studioForm ? url + '?appEmbedded=1' : url;
      byId('guest-request').after(frame);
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
      tile.append(image(p.src, ''), element('span', 'guest-cap', name + (ig ? ' · Instagram ↗' : '')));
      card.append(tile);
      if (p.info) card.append(element('p', 'guest-info', p.info));
      byId('guest-grid').append(card);
    }
  }
  async function care() {
    const root = byId('care-guides');
    const piercing = root.hasAttribute('data-piercing');
    const guides = await Studio.read('aftercare');
    const visible = guides.filter((g, i) => g.hidden !== true && (piercing ? i === 3 : i < 3));
    if (!visible.length) return;
    root.replaceChildren();
    visible.forEach((g, i) => {
      const panel = element('details', 'care-guide');
      panel.open = i === 0;
      const heading = element('summary');
      heading.append(element('span', '', g.title), element('small', '', g.subtitle));
      const steps = element('ol');
      g.steps.forEach(step => steps.append(element('li', '', step)));
      const url = Studio.link(g.source);
      panel.append(heading, steps);
      if (url) panel.append(external(element('a', 'section-link', piercing ? 'Association of Professional Piercers ↗' : 'Product instructions ↗'), url));
      root.append(panel);
    });
  }
  async function store() {
    const [products, photos, site] = await Promise.all([
      Studio.read('store'), Studio.gallery('store').catch(() => []), window.studioSite
    ]);
    const root = byId('store-list');
    if (!products.some(p => !p.hidden)) return;
    root.replaceChildren();
    products.filter(p => !p.hidden).forEach(p => {
      const card = element('article', 'goods-item');
      const photo = photos.find(ph => ph.productId === p.id);
      if (photo) card.append(image(photo.src, p.name));
      card.append(element('h2', '', p.name), element('p', '', p.description));
      if (p.options) card.append(element('p', 'item-options', p.options));
      if (p.fulfillment) card.append(element('p', 'item-fulfillment', p.fulfillment));
      if (p.price) card.append(element('strong', '', p.price));
      const url = Studio.link(p.url);
      const link = element('a', 'section-link', url ? 'Shop now ↗' : 'Ask the shop →');
      if (url) external(link, url);
      else link.href = email(site, 'Shop inquiry — ' + p.name);
      card.append(link);
      root.append(card);
    });
  }
  if (byId('shop-grid')) shop().catch(() => byId('shop-count').textContent = 'Photos unavailable. Please try again later.');
  if (byId('guest-grid')) guests().catch(() => byId('guest-status').textContent = 'Guest photos unavailable. Try again later.');
  if (byId('care-guides')) care().catch(() => {});
  if (byId('store-list')) store().catch(() => {});
  const piercingGrid = byId('piercing-grid');
  if (piercingGrid) Studio.gallery('zoie-piercing').then(photos => {
    if (!photos.length) piercingGrid.textContent = 'More work coming soon.';
    photos.forEach((p, i) => piercingGrid.append(thumbnail(photos, i, 'Piercing by Zoie', 'piercing-photo')));
  }).catch(() => piercingGrid.textContent = 'Photos unavailable. Please try again later.');
})();
