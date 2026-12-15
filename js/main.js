/* Public navigation and scrollable photo strips. */
(() => {
  const nav = document.getElementById('main-nav');
  const hamburger = document.getElementById('nav-hamburger');
  if (!nav || !hamburger) return;
  const controls = [...nav.querySelectorAll('button[aria-controls]')];
  function toggle(button, open) {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    button.setAttribute('aria-expanded', String(open));
    if (button === hamburger) panel.classList.toggle('open', open);
    else panel.hidden = !open;
  }
  function close() { controls.forEach(b => toggle(b, false)); }
  for (const button of controls) {
    button.onclick = () => {
      const open = button.getAttribute('aria-expanded') !== 'true';
      for (const b of controls) {
        if (b === hamburger && button.closest('#nav-links')) continue;
        toggle(b, b === button && open);
      }
    };
  }
  document.addEventListener('click', e => {
    if (!nav.contains(e.target) || e.target.closest('a')) close();
  });
  document.addEventListener('focusin', e => {
    if (!nav.contains(e.target)) close();
    else for (const b of controls) {
      if (b !== hamburger && !b.parentElement.contains(e.target)) toggle(b, false);
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = controls.filter(b => b.getAttribute('aria-expanded') === 'true').pop();
    if (open) { toggle(open, false); open.focus(); }
  });
  matchMedia('(max-width: 1050px)').addEventListener('change', close);
})();

for (const arrows of document.querySelectorAll('.rail-arrows')) {
  const [prev, next] = arrows.children;
  const strip = document.getElementById(next.getAttribute('aria-controls'));
  function refresh() {
    const max = strip.scrollWidth - strip.clientWidth;
    prev.disabled = strip.scrollLeft <= 1;
    next.disabled = strip.scrollLeft >= max - 1;
    arrows.hidden = max <= 1;
  }
  function page(direction) {
    const tile = strip.querySelector(':scope > :not([hidden])');
    if (!tile) return;
    const width = tile.offsetWidth + parseFloat(getComputedStyle(strip).columnGap);
    strip.scrollBy({left: direction * width * Math.max(1, Math.floor((strip.clientWidth + 1) / width))});
  }
  prev.onclick = () => page(-1);
  next.onclick = () => page(1);
  strip.addEventListener('scroll', refresh, {passive:true});
  new ResizeObserver(refresh).observe(strip);
  new MutationObserver(refresh).observe(strip, {childList:true, subtree:true, attributes:true, attributeFilter:['hidden']});
  refresh();
}

// Both home images follow the owner's shop gallery, including preview drafts.
if (document.querySelector('.front-cover, #studio-scene') && window.Studio) {
  Promise.all([window.studioSite, Studio.gallery('shop').catch(() => [])]).then(([site, photos]) => {
    const cover = Studio.coverPhoto(site || {}, photos);
    const fallback = Studio.coverPhoto({}, []);
    function show(img, photo) {
      if (!img) return;
      img.onerror = () => { img.onerror = null; img.src = fallback.src; img.alt = fallback.caption; };
      if(img.id==='studio-scene')window.StudioThumb(img,photo);
      else if(img.getAttribute('src')!==photo.src)img.src = photo.src;
      img.alt = photo.caption || 'Inside I Love You Tattoo';
    }
    show(document.querySelector('.team-picture img'), cover);
    show(document.getElementById('studio-scene'), photos.find(p => p.src !== cover.src) || fallback);
  });
}

// Artist links, booking roster and Fresh Ink share the team page's data.
if (window.Studio) {
  window.studioArtists = Studio.read('artists').then(list =>
    list.filter(a => a.name && Studio.id(a.slug)));
  window.studioArtists.then(async artists => {
    const menu = document.querySelector('.nav-dropdown-menu-inner');
    if (menu && artists.length) {
      menu.replaceChildren(...artists.map(a => {
        const link = document.createElement('a');
        link.href = '/team/#' + a.slug;
        link.textContent = a.name;
        return link;
      }));
    }
    document.querySelectorAll('[data-roster-count]').forEach(n => n.textContent = artists.length);
    document.querySelectorAll('[data-roster]').forEach(n => n.textContent = artists.map(a => a.name).join(', '));

    const reminder = document.getElementById('consult-artist');
    if (reminder) {
      const update = () => {
        const artist = artists.find(a => location.hash === '#artist-' + a.slug);
        reminder.hidden = !artist;
        reminder.textContent = artist ? 'Prefer ' + artist.name + '? Include their name in your request below.' : '';
      };
      update();
      window.addEventListener('hashchange', update);
    }
    const grid = document.getElementById('showcase-grid');
    if (!grid) return;
    const status = document.getElementById('work-status');
    let pending = artists.length;
    function updateStatus() {
      status.hidden = !!grid.querySelector('.showcase-item:not([hidden])');
      if (!pending) status.textContent = 'Visit the artist profiles for more work.';
    }
    updateStatus();
    // Append the tiles in admin order, regardless of network timing.
    for (const a of Studio.homeOrder(artists, await window.studioSite || {})) {
      const tile = document.createElement('a');
      tile.className = 'showcase-item';
      tile.hidden = true;
      grid.append(tile);
      Studio.gallery(a.gallery || a.slug).then(photos => {
        const latest = Studio.featured(a, photos);
        if (!latest) return tile.remove();
        const url = Studio.instagram(latest.instagram);
        tile.href = url || '/portfolio/#piece-' + encodeURIComponent(latest.src);
        if (url) {
          tile.target = '_blank';
          tile.rel = 'noopener noreferrer';
          tile.setAttribute('aria-label', a.name + ' on Instagram (new tab)');
        }
        const img = new Image();
        img.alt = (latest.title || 'Work') + ' by ' + a.name;
        img.loading = 'lazy';
        img.onerror = () => { tile.remove(); updateStatus(); };
        window.StudioThumb(img,latest);
        const label = document.createElement('span');
        label.className = 'showcase-label';
        label.textContent = a.name;
        tile.append(img, label);
        tile.hidden = false;
      }).catch(() => tile.remove()).finally(() => { pending--; updateStatus(); });
    }
  }).catch(() => {
    const status = document.getElementById('work-status');
    if (status) status.textContent = 'Unable to load recent work. Try again later.';
  });
}

// Only show testimonials after the studio adds them.
(function () {
  var root  = document.getElementById('reviews-slider');
  var track = document.getElementById('reviews-track');
  if (!root || !track) return;

  var dotsBox  = document.getElementById('rev-dots');
  var counter  = document.getElementById('rev-counter');
  var DELAY    = 6500;
  var MAX_DOTS = 8;            // beyond this, show "n / total" instead
  var reduced  = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var slides = [], dots = [], index = 0, timer = null;

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;');
  }

  function stars(n) {
    n = Math.max(0, Math.min(5, Math.round(n)));
    return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
  }

  function when(iso) {
    if (!iso) return '';
    // Parse as a LOCAL date. new Date('2025-03-01') is UTC midnight, which
    // lands on Feb 28 for anyone west of Greenwich - a review would show
    // the wrong month to most of the US.
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    var d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }

  /* ── build slides from JSON ── */
  function render(data) {
    var list = (data.reviews || []).filter(r => r && typeof r.text === 'string' && r.text.trim());
    if (!list.length) return false;

    root.hidden = false;
    track.innerHTML = list.map(function (r) {
      var rating = Number(r.rating);
      var hasRating = Number.isInteger(rating) && rating >= 1 && rating <= 5;

      var avatar = r.avatar
        ? '<img class="review-avatar" src="' + esc(r.avatar) + '" alt="" loading="lazy">'
        : '';

      var photos = (r.photos && r.photos.length)
        ? '<div class="review-photos">' + r.photos.map(function (src) {
            return '<img src="' + esc(src) + '" alt="Photo from ' +
                   esc(r.author || 'a client') + '" loading="lazy" data-full="' + esc(src) + '">';
          }).join('') + '</div>'
        : '';

      var srcLabel = esc(r.source || data.source || 'Google') + ' review';
      var link = Studio.link(r.url)
        ? '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + srcLabel + '</a>'
        : srcLabel;

      return '<div class="review-card" role="group" aria-roledescription="slide">' +
        '<div class="review-head">' + avatar +
          (hasRating ? '<div class="stars" aria-label="' + rating + ' out of 5 stars">' + stars(rating) + '</div>' : '') +
        '</div>' +
        '<p class="review-text">&ldquo;' + esc(r.text || '') + '&rdquo;</p>' +
        photos +
        '<div class="review-author">' + esc(r.author || r.name || 'Anonymous') + '</div>' +
        '<div class="review-source">' + link + '</div>' +
        (when(r.date) ? '<div class="review-date">' + esc(when(r.date)) + '</div>' : '') +
      '</div>';
    }).join('');

    // hide any avatar that fails to load, without inline handlers
    Array.prototype.forEach.call(track.querySelectorAll('.review-avatar'), function (img) {
      img.addEventListener('error', function () { img.style.display = 'none'; });
    });

    const profile = Studio.link(data.profileUrl);
    if (profile) {
      const foot = document.createElement('div');
      const link = document.createElement('a');
      link.href = profile;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Read more on Google →';
      foot.className = 'reviews-foot';
      foot.append(link);
      root.append(foot);
    }

    wirePhotos();
    return true;
  }

  /* ── photo lightbox ── */
  function wirePhotos() {
    var lb  = document.getElementById('rev-lightbox');
    var img = document.getElementById('rev-lb-img');
    if (!lb || !img) return;

    track.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || t.tagName !== 'IMG' || !t.dataset.full) return;
      img.src = t.dataset.full;
      img.alt = t.alt || '';
      lb.classList.add('active');
      stop();
    });

    function close() { lb.classList.remove('active'); start(); }
    var x = document.getElementById('rev-lb-close');
    if (x) x.addEventListener('click', close);
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && lb.classList.contains('active')) close();
    });
  }

  /* ── slider mechanics ── */
  function setup() {
    slides = Array.prototype.slice.call(track.children);

    if (slides.length < 2) {
      if (dotsBox) dotsBox.hidden = true;
      if (counter) counter.hidden = true;
      ['rev-prev', 'rev-next'].forEach(function (id) {
        var b = document.getElementById(id);
        if (b) b.hidden = true;
      });
      return;
    }

    // Switch to a counter for larger collections.
    var useDots = slides.length <= MAX_DOTS;
    dotsBox.hidden = !useDots;
    counter.hidden = useDots;

    dots = [];
    dotsBox.innerHTML = '';
    if (useDots) {
      dots = slides.map(function (_, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'rev-dot';
        b.setAttribute('aria-label', 'Review ' + (i + 1) + ' of ' + slides.length);
        b.addEventListener('click', function () { go(i); restart(); });
        dotsBox.appendChild(b);
        return b;
      });
    }

    document.getElementById('rev-next').addEventListener('click', function () { next(); restart(); });
    document.getElementById('rev-prev').addEventListener('click', function () { prev(); restart(); });

    root.addEventListener('mouseenter', stop);
    root.addEventListener('mouseleave', start);
    root.addEventListener('focusin', stop);
    root.addEventListener('focusout', start);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { stop(); } else { start(); }
    });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft')  { prev(); restart(); }
      if (e.key === 'ArrowRight') { next(); restart(); }
    });

    var x0 = null;
    root.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; stop(); }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) { (dx < 0 ? next : prev)(); }
      x0 = null;
      start();
    }, { passive: true });

    go(0);
    start();
  }

  function go(i) {
    index = (i + slides.length) % slides.length;
    track.style.transform = 'translateX(-' + (index * 100) + '%)';
    dots.forEach(function (d, n) { d.setAttribute('aria-current', n === index ? 'true' : 'false'); });
    if (counter && !counter.hidden) {
      counter.innerHTML = '<b>' + (index + 1) + '</b> / ' + slides.length;
    }
    slides.forEach(function (s, n) {
      s.setAttribute('aria-hidden', n === index ? 'false' : 'true');
      s.inert = n !== index;
    });
  }

  function next() { go(index + 1); }
  function prev() { go(index - 1); }
  function start() { if (reduced || timer) { return; } timer = setInterval(next, DELAY); }
  function stop()  { clearInterval(timer); timer = null; }
  function restart() { stop(); start(); }

  fetch('/data/reviews.json', {cache:'no-cache'})
    .then(r => r.ok ? r.json() : null)
    .then(data => { if (data && render(data)) setup(); })
    .catch(() => { root.hidden = true; });
})();
