/* ─────────────────────────────────────────
   I Love You Tattoo - shop details runtime

   data/site.json is the single source of truth for the
   address, phone, email, socials and opening hours. Before
   this existed those values were duplicated across 19 files,
   so changing the phone number meant 19 edits.

   Any element carrying data-site is filled in from that file:

     <span data-site="phone">(865) 724-1322</span>
     <a data-site-href="phoneHref" href="tel:...">call us</a>
     <p data-site="walkIns"></p>

   The markup keeps its current value as fallback content, so
   if the fetch fails the page still shows correct details.
   ───────────────────────────────────────── */
(function () {
  'use strict';

  function dig(obj, path) {
    return path.split('.').reduce(function (o, k) {
      return (o === null || o === undefined) ? undefined : o[k];
    }, obj);
  }

  function addressLine(site, which) {
    var a = site.address || {};
    if (which === 'street' || which === 'city') return a[which];
    if (which === 'locality') return a.city + ', ' + a.state;
    if (which === 'cityState') return a.city + ', ' + a.state + ' ' + a.zip;
    return [a.street, a.city + ', ' + a.state + ' ' + a.zip].join(', ');
  }

  function walkIns(hours) {
    var groups = [];
    (hours || []).forEach(function (day, i) {
      if (day.closed || day.appointmentOnly || !day.open || !day.close ||
          /appointment/i.test(day.open)) return;
      var time = day.open + ' – ' + day.close;
      var last = groups[groups.length - 1];
      if (last && last.index === i - 1 && last.time === time) {
        last.end = day.day;
        last.index = i;
      } else {
        groups.push({ start: day.day, time: time, index: i });
      }
    });
    return groups.map(function (g) {
      return g.start + (g.end ? ' – ' + g.end : '') + ', ' + g.time;
    }).join('\n') || 'By appointment only';
  }

  /* Link targets are derived from the display values so there is only
     ever one field to edit. Storing tel:/mailto: separately meant they
     could silently drift out of sync with the number shown. */
  function derive(site) {
    if (site.address && site.address.street) {
      site.mapHref = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(addressLine(site));
    }
    if (site.phone) site.phoneHref = 'tel:' + String(site.phone).replace(/[^0-9+]/g, '');
    if (site.email) site.emailHref = 'mailto:' + site.email;
    return site;
  }

  const links = window.StudioLinks;
  // A preview must never submit a booking or load a third-party form.
  window.mountStudioForm = function (frame,url) {
    const src = links.embedded(url);
    if (!src) { frame.remove(); return; }
    if (window.ILYTPreview) {
      const panel = document.createElement('div');
      panel.className = 'form-preview';
      const heading = document.createElement('strong');
      heading.textContent = frame.title;
      const source = document.createElement('span');
      source.textContent = url;
      panel.append(heading,source,'Submissions are disabled in preview.');
      frame.replaceWith(panel);
      return;
    }
    frame.src = src;
  };

  function render(site) {
    derive(site);
    document.querySelectorAll('[data-site]').forEach(function (el) {
      var key = el.getAttribute('data-site');

      if (key === 'walkIns') { el.textContent = walkIns(site.hours); return; }

      var value;
      if (key.indexOf('address.') === 0) value = addressLine(site, key.slice(8));
      else value = dig(site, key);

      if (value === '' && ['shopStory','tagline'].includes(key)) { el.hidden = true; return; }
      if (value === undefined || value === null || value === '') return;
      if (key === 'secondLine') {
        const words = String(value).trim().split(/\s+/);
        const accent = document.createElement('em');
        accent.textContent = words.pop();
        el.replaceChildren(words.length ? words.join(' ') + ' ' : '', accent);
      } else if (key === 'tagline' && el.classList.contains('hero-quote') && value.includes('\n')) {
        // Preserve the editable line break for assistive technology and narrow layouts.
        const [top,...rest] = value.split('\n');
        const first = document.createElement('span');
        const second = document.createElement('span');
        first.textContent = top;
        second.textContent = rest.join('\n');
        el.replaceChildren(first, '\n', second);
      } else el.textContent = value;
    });

    document.querySelectorAll('[data-site-href]').forEach(function (el) {
      const key = el.getAttribute('data-site-href');
      let value = dig(site,key);
      if (key.startsWith('social.')) {
        value = links.social(key.slice(7),value);
        if (!value) {
          el.removeAttribute('href');
          el.hidden = true;
          return;
        }
      }
      if (value) el.setAttribute('href', value);
    });
    document.querySelectorAll('[data-instagram-name]').forEach(el => {
      el.textContent = links.instagramName(site);
    });
    document.querySelectorAll('[data-form-link]').forEach(el => {
      const url = links.form(site,el.dataset.formLink);
      if (url) el.href = url;
      else el.href = site.emailHref || 'mailto:iloveyoutattoo143@gmail.com';
    });
    document.querySelectorAll('[data-studio-form]').forEach(frame => {
      window.mountStudioForm(frame,links.form(site,frame.dataset.studioForm));
    });
  }

  window.studioSite = fetch('/data/site.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (site) { render(site); return site; })
    .catch(function () {
      // If site.json is temporarily unavailable, retain the original form links.
      document.querySelectorAll('[data-studio-form]').forEach(frame => {
        window.mountStudioForm(frame,links.form({},frame.dataset.studioForm));
      });
      return {};
    });
})();
