/* ─────────────────────────────────────────
   Admin panels

   Each panel edits one of the files under data/ through ILYData.
   Panels mutate the in-memory copy and mark it dirty; ILYData.save()
   decides how it is persisted.

   What a panel shows depends on who is signed in, but that is only
   tidiness — the service checks every write again before it commits,
   so hiding a control here is never what keeps anyone out.
   ───────────────────────────────────────── */
(function () {
  'use strict';

  var D = window.ILYData;
  var A = window.ILYAuth;
  var desk = window.StudioDesk({ field, choices, el, esc, toast, reorderButtons, shrink,
    renderAll, renderPhotos, renderGalleryPicker, renderArtists, renderCollections,
    selectGallery: id => { currentGallery = id; },
    gallery: () => currentGallery, validationError });
  const storeEditor = window.StudioStoreEditor({field,choices,desk,reorderButtons});
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function toast(msg, isErr) {
    var t = $('toast');
    t.textContent = msg;
    t.className = 'adm-toast' + (isErr ? ' err' : '');
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2600);
  }
  window.ILYAdminToast = toast;

  /* label + input bound to obj[key] */
  function field(obj, key, label, opts) {
    opts = opts || {};
    var wrap = el('div', 'adm-f');
    var id = 'f-' + Math.random().toString(36).slice(2, 8);

    var lab = el('label', null, esc(label));
    lab.setAttribute('for', id);
    wrap.appendChild(lab);

    var input;
    if (opts.textarea) {
      input = el('textarea');
      input.rows = opts.rows || 5;
    } else {
      input = el('input');
      input.type = opts.type || 'text';
    }
    input.id = id;
    input.value = (opts.join && Array.isArray(obj[key]))
      ? obj[key].join('\n')
      : (obj[key] === undefined || obj[key] === null ? '' : obj[key]);
    if (opts.placeholder) input.placeholder = opts.placeholder;

    input.addEventListener('input', function () {
      if (opts.join) {
        obj[key] = input.value.split('\n')
          .map(function (l) { return l.trim(); })
          .filter(function (l) { return l; });
      } else {
        obj[key] = input.value;
      }
      D.touch();
      if (opts.onInput) opts.onInput();
    });

    wrap.appendChild(input);
    if (opts.hint) wrap.appendChild(el('div', 'adm-hint', esc(opts.hint)));
    return wrap;
  }

  /* Up/down buttons for a reorderable list.

     Dragging is a mouse gesture: HTML5 drag events never fire on a
     touchscreen, so on a phone these are the only way to reorder
     anything. They are quicker than dragging for a single step anyway,
     and they work from the keyboard. */
  function reorderButtons(arr, i, rerender, label) {
    var wrap = el('span', 'adm-reorder');
    [['&#8593;', -1, 'up'], ['&#8595;', 1, 'down']].forEach(function (spec) {
      var b = el('button', 'adm-move', spec[0]);
      b.type = 'button';
      b.title = 'Move ' + spec[2];
      b.setAttribute('aria-label', 'Move ' + (label || 'item') + ' ' + spec[2]);
      b.disabled = (spec[1] < 0 && i === 0) || (spec[1] > 0 && i === arr.length - 1);
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var to = i + spec[1];
        if (to < 0 || to >= arr.length) return;
        arr.splice(to, 0, arr.splice(i, 1)[0]);
        D.touch();
        rerender();
      });
      wrap.appendChild(b);
    });
    return wrap;
  }

  /* drag-to-reorder over a container of rows, kept in sync with arr */
  function sortable(container, itemSelector, arr, onDone) {
    // Re-rendering or changing galleries must rebind the drag target.
    if (container._sortableBound) {
      container._sortableBound.arr = arr;
      return;
    }
    container._sortableBound = { arr: arr };
    var dragging = null;

    function clearTargets() {
      container.querySelectorAll('.drop-target').forEach(function (n) {
        n.classList.remove('drop-target');
      });
    }

    container.addEventListener('dragstart', function (e) {
      var row = e.target.closest(itemSelector);
      if (!row) return;
      dragging = row;
      row.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', ''); } catch (err) {}
    });

    container.addEventListener('dragend', function () {
      if (dragging) dragging.classList.remove('dragging');
      clearTargets();
      dragging = null;
    });

    container.addEventListener('dragover', function (e) {
      if (!dragging) return;
      e.preventDefault();
      var over = e.target.closest(itemSelector);
      if (!over || over === dragging) return;
      clearTargets();
      over.classList.add('drop-target');
    });

    container.addEventListener('drop', function (e) {
      if (!dragging) return;
      e.preventDefault();
      var over = e.target.closest(itemSelector);
      if (!over || over === dragging) { clearTargets(); return; }

      var rows = Array.prototype.slice.call(container.querySelectorAll(itemSelector));
      var from = rows.indexOf(dragging);
      var to = rows.indexOf(over);
      dragging = null;
      clearTargets();
      if (from < 0 || to < 0) return;

      const rowsData = container._sortableBound.arr;
      rowsData.splice(to, 0, rowsData.splice(from, 1)[0]);
      D.touch();
      onDone();
    });
  }

  /* ── Artists ── */
  function renderArtists() {
    var list = $('artist-list');
    var arr = D.get('artists') || [];
    var owner = A.isOwner();
    var mine = A.artistSlug();
    list.innerHTML = '';

    arr.forEach(function (a, i) {
      // an artist sees their own entry and nothing else
      if (!owner && a.slug !== mine) return;

      var row = el('div', 'adm-item' + (owner ? '' : ' open'));
      row.dataset.artist = a.slug;
      row.draggable = owner;

      var head = el('div', 'adm-item-head');
      if (owner) head.appendChild(el('span', 'adm-handle', '&#8942;&#8942;'));
      if (owner) {
        head.append(desk.portrait(a));
        // Preview the most recently edited profile when several rows are open.
        row.addEventListener('focusin', () => {
          list.querySelector('[data-current]')?.removeAttribute('data-current');
          row.dataset.current = '';
        });
      }
      var nameEl = el('span', 'adm-name', esc(a.name || '(unnamed)'));
      head.appendChild(nameEl);
      head.appendChild(el('span', 'adm-meta', esc(a.role || '')));

      if (owner) {
        head.appendChild(reorderButtons(arr, i, renderArtists, a.name || 'artist'));

        var edit = el('button', 'adm-mini-btn', 'Edit');
        edit.addEventListener('click', function () { row.classList.toggle('open'); });
        head.appendChild(edit);

        var del = el('button', 'adm-mini-btn danger', 'Remove');
        del.addEventListener('click', function () {
          if (!confirm('Remove ' + (a.name || 'this artist') + ' from the site?')) return;
          D.removeDraftGallery(a.gallery);
          arr.splice(i, 1);
          D.touch();
          renderArtists();
        });
        head.appendChild(del);
      }
      row.appendChild(head);

      var body = el('div', 'adm-item-body');

      var two = el('div', 'adm-f2');
      two.appendChild(field(a, 'name', 'Name', {
        onInput: function () { nameEl.textContent = a.name || '(unnamed)'; desk.nameArtist(a); }
      }));
      if (owner || window.ILY_FIREBASE) two.appendChild(desk.portraitPicker(a));
      body.appendChild(two);

      var two2 = el('div', 'adm-f2');
      if (owner || !window.ILY_FIREBASE) two2.appendChild(field(a, 'role', 'Job title', { placeholder: 'Resident Artist' }));
      two2.appendChild(field(a, 'ig', 'Instagram', { hint: 'username only, no @' }));
      body.appendChild(two2);

      body.appendChild(field(a, 'style', 'Styles', {
        placeholder: 'American Traditional · Fine Line'
      }));
      body.appendChild(field(a, 'hours', 'Artist hours', { placeholder: 'Days, hours or by appointment' }));
      body.appendChild(field(a, 'walkIns', 'Walk-ins', { placeholder: 'Availability or appointment policy' }));
      if (!owner && window.ILY_FIREBASE) body.append(StudioTools.schedule(a,field,choices));
      body.appendChild(field(a, 'bio', 'Bio', {
        textarea: true, rows: 6, join: true, hint: 'One paragraph per line.'
      }));

      if (a.slug === 'zoie') {
        body.append(field(a, 'piercingIntro', 'Piercing introduction', {
          textarea:true, rows:3, hint:'Appears on the Body piercing page.'
        }));
      }
      if (owner || (window.ILY_FIREBASE && a.gallery)) body.append(desk.portfolioLink(a));
      if ((owner || window.ILY_FIREBASE) && a.slug === 'zoie') body.append(desk.piercingLink());

      row.appendChild(body);
      list.appendChild(row);
    });

    if (!owner && !list.children.length) {
      list.appendChild(el('p', 'adm-note',
        'This login is not linked to an artist yet. Ask Jenni to set that up.'));
    }
    if (owner) sortable(list, '.adm-item', arr, renderArtists);
  }

  /* ── Photos ── */
  var currentGallery = null;

  /* Photos go up at roughly the size the site actually displays them.
     A phone photo is often 5MB and 4000px wide; sending that as-is
     would bloat the repo and slow every visitor down. */
  var MAX_EDGE = 2000;
  var MAX_BYTES = 900 * 1024;

  function visibleGalleries() {
    if (A.isOwner()) return D.GALLERIES.slice();
    return D.GALLERIES.filter(function (g) { return A.canEditGallery(g); });
  }

  function renderGalleryPicker() {
    var sel = $('gallery-pick');
    var list = visibleGalleries();
    sel.innerHTML = '';

    list.forEach(function (g) {
      var doc = D.get('gallery:' + g);
      var count = doc ? (doc.photos || []).length : 0;
      var artist = (D.get('artists') || []).find(a => a.gallery === g);
      var title = artist ? artist.name : (doc && doc.title) || g;
      var o = el('option', null, esc(title + '  (' + count + ')'));
      o.value = g;
      sel.appendChild(o);
    });

    if (list.indexOf(currentGallery) < 0) currentGallery = list[0] || null;
    if (currentGallery) sel.value = currentGallery;
    sel.disabled = list.length < 2;

    sel.onchange = function () {
      currentGallery = sel.value;
      renderPhotos();
    };
  }

  /* Read a file, scale it down if it is bigger than the site needs,
     and hand back a data URL the service will accept. */
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read ' + file.name)); };
      reader.onload = function () {
        var src = String(reader.result);
        var img = new Image();
        img.onerror = function () {
          reject(new Error(file.name + ' is not an image this browser can read. ' +
                           'If it came straight off an iPhone, try saving it as a JPEG first.'));
        };
        img.onload = function () {
          var w = img.naturalWidth;
          var h = img.naturalHeight;
          var scale = Math.min(1, MAX_EDGE / Math.max(w, h));

          if (scale === 1 && file.size <= MAX_BYTES &&
              /^data:image\/(jpeg|jpg|png|webp);base64,/.test(src)) {
            resolve(src);
            return;
          }

          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        };
        img.src = src;
      };
      reader.readAsDataURL(file);
    });
  }

  /* Uploads go one at a time. The service appends each photo to the
     gallery and commits both together, so a half-finished batch leaves
     the site consistent rather than broken. */
  function uploadPhotos(files) {
    var gallery = currentGallery;
    if (!gallery) return;

    var key = 'gallery:' + gallery;
    if (D.dirtyKeys().indexOf(key) >= 0) {
      toast('Save your changes to this gallery first, then add photos', true);
      return;
    }

    const destination = $('upload-to').value;
    var status = $('photo-status');
    var picker = $('photo-file');
    var total = files.length;
    var done = 0;
    $('photo-grid').inert = true;
    $('upload-to').disabled = true;
    $('save').disabled = $('revert').disabled = true;
    $('gallery-pick').disabled = true;
    if (picker) picker.disabled = true;

    function step(i) {
      if (i >= total) {
        $('photo-grid').inert = false;
        if (picker) { picker.disabled = false; picker.value = ''; refreshDirty(); }
        if (status) status.textContent = '';
        toast(done + ' photo' + (done === 1 ? '' : 's') + ' added to ' + gallery);
        renderGalleryPicker();
        renderPhotos();
        return;
      }

      if (status) status.textContent = 'Uploading ' + (i + 1) + ' of ' + total + '…';

      shrink(files[i])
        .then(function (dataUrl) {
          return A.uploadPhoto(gallery, dataUrl, A.galleries()[gallery] || D.folder(gallery), '', destination);
        })
        .then(function (res) {
          var doc = D.get(key);
          if (doc && res.photos) {
            doc.photos = Studio.order(gallery, res.photos);
            D.resync(key, doc);
          }
          done++;
          step(i + 1);
        })
        .catch(function (e) {
          $('photo-grid').inert = false;
          if (picker) { picker.disabled = false; picker.value = ''; refreshDirty(); }
          if (status) status.textContent = '';
          toast(e.message, true);
          renderGalleryPicker();
          renderPhotos();
        });
    }

    step(0);
  }

  function renderPhotos() {
    var grid = $('photo-grid');
    grid.innerHTML = '';

    var tools = $('photo-tools');
    if (!currentGallery) {
      $('photo-note').textContent = 'No galleries are assigned to this login yet.';
      if (tools) tools.hidden = true;
      return;
    }
    if (tools) tools.hidden = !!window.ILY_SPARK_LOCAL || (A.isOffline() && !desk.canStage());
    const target = $('upload-to');
    const old = target.value;
    target.replaceChildren();
    target.disabled = false;
    if (['events', 'store'].includes(currentGallery)) {
      target.add(new Option('Assign after upload', ''));
      (D.get(currentGallery) || []).forEach(item => {
        if (item.name) target.add(new Option(item.name + (item.start ? ' · ' + item.start : ''), item.id));
      });
    } else if (currentGallery === 'zoie-piercing') {
      if (desk.canStage() || window.ILY_FIREBASE) {
        target.add(new Option('All work only', ''));
        for (const [key,name] of Object.entries(Studio.piercingGroups)) target.add(new Option(name, key));
      }
    } else if (!['guests', 'shop'].includes(currentGallery)) {
      target.add(new Option('Current work', ''));
      target.add(new Option('Available flash & art', 'flash'));
      target.add(new Option('Healed comparison', 'healed'));
      target.add(new Option('Hold for portrait selection', 'unlisted'));
    }
    if (target.dataset.gallery === currentGallery && [...target.options].some(o => o.value === old)) target.value = old;
    target.dataset.gallery = currentGallery;
    $('upload-target').hidden = !target.options.length;

    var doc = D.get('gallery:' + currentGallery);
    if (!doc) {
      $('photo-note').textContent = 'Gallery not loaded. Reload before uploading.';
      if (tools) tools.hidden = true;
      return;
    }
    grid.classList.toggle('with-details', currentGallery !== 'shop');

    var arr = doc.photos || (doc.photos = []);

    function move(from, to) {
      if (to < 0 || to >= arr.length) return;
      arr.splice(to, 0, arr.splice(from, 1)[0]);
      D.touch();
      renderPhotos();
      const moved = grid.children[to];
      moved.tabIndex = -1;
      moved.focus({preventScroll:true});
      moved.scrollIntoView({block:'nearest',behavior:'instant'});
      toast('Photo moved to position ' + (to + 1) + '.');
    }

    arr.forEach(function (ph, i) {
      var src = typeof ph === 'string' ? ph : ph.src;
      var cell = el('div', 'adm-photo');

      // the image is the drag handle; the buttons below it are not, so a
      // tap on one never starts a drag
      var frame = el('div', 'adm-photo-frame');
      frame.draggable = true;

      var img = el('img');
      StudioMedia.set(img,D.media(src));
      img.loading = 'lazy';
      img.alt = '';
      frame.appendChild(img);
      frame.appendChild(el('span', 'adm-photo-n', String(i + 1)));

      var x = el('button', 'adm-photo-x', '&#10005;');
      x.type = 'button';
      x.title = 'Take this photo off the site';
      x.setAttribute('aria-label', 'Remove photo ' + (i + 1));
      x.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!confirm('Take this photo off the site?')) return;
        if (ph.kind === 'portrait') {
          const artist = (D.get('artists') || []).find(a => a.gallery === currentGallery && a.photo === src);
          if (artist) { Studio.changePortrait(artist,''); renderArtists(); }
        }
        arr.splice(i, 1);
        D.touch();
        renderPhotos();
      });
      frame.appendChild(x);
      cell.appendChild(frame);

      photoFields(cell, arr, i, currentGallery);

      /* Reorder buttons. Dragging does not exist on a touchscreen, so
         without these a phone cannot reorder a gallery at all. */
      var tools = el('div', 'adm-photo-tools');
      const first = el('button', 'adm-move move-first', 'First');
      first.type = 'button';
      first.disabled = i === 0;
      first.setAttribute('aria-label', 'Move photo ' + (i + 1) + ' to first position');
      first.onclick = () => move(i, 0);
      tools.append(first);
      [['&#8249;', -1, 'earlier'], ['&#8250;', 1, 'later']].forEach(function (spec) {
        var b = el('button', 'adm-move', spec[0]);
        b.type = 'button';
        b.title = 'Move ' + spec[2];
        b.setAttribute('aria-label', 'Move photo ' + (i + 1) + ' ' + spec[2]);
        b.disabled = (spec[1] < 0 && i === 0) || (spec[1] > 0 && i === arr.length - 1);
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          move(i, i + spec[1]);
        });
        tools.appendChild(b);
      });
      cell.appendChild(tools);

      grid.appendChild(cell);
    });

    $('photo-note').textContent = arr.length + ' photo' + (arr.length === 1 ? '' : 's') +
      '. Use the arrows to reorder, or drag them about on a computer. ' +
      'The X takes a photo off the site.' +
      (currentGallery === 'zoie-piercing' ? ' All photos appear in All work. The first photo in each group is its cover.' : '') +
      (A.isOffline() && !desk.canStage() ? ' Adding photos needs the live site.' : '');

    sortable(grid, '.adm-photo', arr, renderPhotos);   // drag still works with a mouse
  }

  function choices(obj, key, label, values, update) {
    const wrap = el('div', 'adm-f');
    const select = el('select');
    select.setAttribute('aria-label', label);
    wrap.append(el('label', '', esc(label)), select);
    values.forEach(([value, title]) => select.add(new Option(title, value)));
    select.value = obj[key] || '';
    select.onchange = () => {
      obj[key] = select.value;
      if (update) update();
      D.touch();
    };
    return wrap;
  }

  function photoFields(cell, arr, i, gallery) {
    const ph = Studio.photo(arr[i]);
    // Keep old string entries unchanged until a field is actually edited.
    function attach() {
      arr[i] = ph;
      D.touch();
    }
    function textField(key, label, opts) {
      const input = field(ph, key, label, { ...opts, onInput: attach });
      input.querySelector('input, textarea').setAttribute('aria-label', label + ' for photo ' + (i + 1));
      cell.append(input);
    }
    if (gallery === 'guests') {
      textField('caption', 'Guest name');
      textField('ig', 'Instagram', { placeholder: '@handle or profile URL' });
      textField('visitDate','Next visit',{type:'date'});
      textField('info', 'Visit details', { textarea: true, rows: 2 });
    } else if (gallery === 'events' || gallery === 'store') {
      const options = (D.get(gallery) || []).map(item =>
        [item.id, item.name + (item.start ? ' · ' + item.start : '')]);
      cell.append(choices(ph, gallery === 'events' ? 'eventId' : 'productId',
        gallery === 'events' ? 'Event' : 'Product', [['', 'Unassigned'], ...options], attach));
      textField('caption', 'Caption');
    } else if (gallery === 'zoie-piercing') {
      const choice = choices(ph,'collection','Piercing group',
        [['','All work only'], ...Object.entries(Studio.piercingGroups)],attach);
      choice.querySelector('select').setAttribute('aria-label','Piercing group for photo ' + (i + 1));
      cell.append(choice);
      textField('caption','Caption');
    } else if (gallery !== 'shop') {
      const artist = (D.get('artists') || []).find(a => a.gallery === gallery);
      const types = [['', 'Current work'], ['flash', 'Available flash & art'], ['healed','Healed comparison'], ['unlisted', 'Off portfolio']];
      if (artist && (A.isOwner() || artist.slug === A.artistSlug())) types.push(['portrait', 'Profile portrait']);
      let update;
      cell.append(choices(ph, 'kind', 'Show in', types, () => {
        if(ph.kind!=='healed')delete ph.freshSrc;
        update();
        if (artist && ph.kind === 'portrait') {
          Studio.changePortrait(artist,ph.src);
          renderArtists();
        } else if (artist && artist.photo === ph.src) {
          Studio.changePortrait(artist,'');
          renderArtists();
        }
        attach();
      }));
      update=StudioTools.photo(cell,ph,arr,i,attach,field,choices);
      textField('instagram', 'Instagram post', { placeholder: 'Optional post URL' });
    }
  }

  function collection(key, listId, build) {
    const list = $(listId);
    list.replaceChildren();
    const arr = D.get(key);
    if (!arr) {
      list.textContent = 'Unable to load this section. Reload the page before editing.';
      return;
    }
    arr.forEach((item, i) => {
      const row = el('div', 'adm-item');
      const head = el('div', 'adm-item-head');
      const name = el('span', 'adm-name');
      const label = () => { name.textContent = item.title || item.name || 'New entry'; };
      label();
      const edit = el('button', 'adm-mini-btn', 'Edit');
      edit.onclick = () => row.classList.toggle('open');
      head.append(name, edit);
      if (key !== 'aftercare') {
        const remove = el('button', 'adm-mini-btn danger', 'Remove');
        remove.onclick = () => {
          if (!confirm('Remove this entry? Its photos will stay in Photos.')) return;
          arr.splice(i, 1);
          D.touch();
          renderCollections();
        };
        head.append(remove);
      }
      const body = el('div', 'adm-item-body');
      build(body, item, label, head, i);
      if(key==='aftercare')body.append(careCard(i,item.title));
      row.append(head, body);
      list.append(row);
    });
  }

  function renderCollections() {
    if (!A.isOwner()) return;
    collection('events', 'event-list', (body, event, label) => {
      body.append(desk.visibility(event, 'Show this event'), field(event, 'name', 'Event name', { onInput: label }),
        choices(event, 'kind', 'Type', [['convention', 'Convention'], ['guest', 'Guest spot'], ['shop', 'Shop event']]));
      const dates = el('div', 'adm-f2');
      dates.append(field(event, 'start', 'First day', { type: 'date' }), field(event, 'end', 'Last day', { type: 'date' }));
      body.append(dates, field(event, 'city', 'Location'), field(event, 'url', 'Event link (optional)'),
        field(event, 'note', 'Details', { textarea: true, rows: 2 }));
      const people = el('div', 'adm-checks');
      (D.get('artists') || []).forEach(a => {
        const tag = el('label', 'adm-check');
        const box = el('input');
        box.type = 'checkbox';
        box.checked = event.artists.includes(a.slug);
        box.onchange = () => {
          event.artists = event.artists.filter(slug => slug !== a.slug);
          if (box.checked) event.artists.push(a.slug);
          D.touch();
        };
        tag.append(box, a.name);
        people.append(tag);
      });
      body.append(people, desk.album('events', event));
    });
    storeEditor.render();
    renderGuides();
  }

  function renderGuides() {
    const guides=D.get('aftercare')||[];
    const owner=A.isOwner()&&(!window.ILY_FIREBASE||A.user()?.canApproveCare===true);
    function progress(){
      const count=guides.filter(g=>g.approvedAt).length;
      $('guide-progress').textContent=count+' of '+guides.length+' approved · '+
        (owner?'Only approved guides marked for display appear on the website.':'Only the shop owner can edit and approve guides.');
    }
    collection('aftercare','guide-list',(body,g,label,head,i)=>{
      const badge=el('small','guide-state');
      head.insertBefore(badge,head.querySelector('button'));
      const action=el('button','adm-btn');
      action.type='button';
      const tools=el('div','desk-actions');
      const preview=el('button','desk-link','Preview guide →');
      preview.type='button';
      preview.onclick=()=>desk.preview(i===3?'/piercing/#aftercare':'/aftercare/#guide-'+(i+1));
      const visible=desk.visibility(g,'Show on the '+(i===3?'piercing':'aftercare')+' page');
      const fields=el('fieldset','guide-fields');
      fields.disabled=!owner;
      const refresh=()=>{
        const approved=!!g.approvedAt;
        badge.dataset.approved=String(approved);
        badge.textContent=approved?(g.hidden?'Approved · hidden':'Approved'):'Needs review';
        action.textContent=approved?'Withdraw approval':'Approve guide';
        action.classList.toggle('primary',!approved);
        action.setAttribute('aria-label',action.textContent+' · '+g.title);
        progress();
      };
      const edit=()=>{delete g.approvedAt;label();refresh();D.touch();};
      fields.append(field(g,'title','Guide title',{onInput:edit}),
        field(g,'subtitle','Short description',{onInput:edit}),
        field(g,'steps','Instructions',{join:true,textarea:true,rows:8,onInput:edit,hint:'One step per line.'}),
        field(g,'source','Reference link (HTTPS)',{onInput:edit}),visible);
      visible.addEventListener('change',refresh);
      action.onclick=()=>{
        if(!owner)return;
        if(g.approvedAt){
          if(!confirm('Withdraw approval for '+g.title+'? The guide will be removed from visitor pages when you publish.'))return;
          delete g.approvedAt;
        }else{
          if(!g.title.trim()||!g.steps.length||(g.source&&!Studio.link(g.source)))
            return toast('Check the title, instructions and reference link first.',true);
          if(!confirm('I have reviewed the instructions for '+g.title+' with the studio and approve this version. Continue?'))return;
          g.approvedAt=new Date().toISOString();
        }
        refresh();D.touch();
      };
      if(owner)tools.append(action);
      tools.append(preview);
      body.append(fields,tools);
      refresh();
    });
    progress();
  }

  function addEntry(key, listId, item) {
    if (!A.isOwner() || !D.get(key)) return;
    D.get(key).unshift({ id: crypto.randomUUID(), ...item });
    D.touch();
    renderCollections();
    const first = $(listId).firstElementChild;
    first.classList.add('open');
    first.querySelector('input').focus();
  }

  function validationError() {
    const dirty = new Set(D.dirtyKeys());
    if (dirty.has('artists')) {
      if (D.get('artists').some(a => a.ig && !/^@?[a-z0-9._]{1,30}$/i.test(a.ig))) return 'Use an Instagram username for each artist.';
      const ids = new Set();
      for (const a of D.get('artists')) {
        if (!a.name.trim() || !Studio.id(a.slug) || ids.has(a.slug)) return 'Each artist needs a name and a unique lowercase slug. Use letters, numbers and hyphens.';
        ids.add(a.slug);
        if (a.gallery && !Studio.id(a.gallery)) return 'Check the gallery ID for ' + a.name;
      }
    }
    if (dirty.has('store') || (dirty.has('site') && D.get('store'))) {
      const issue = StudioCatalog.check(D.get('store'),D.get('site'));
      if (issue) return issue;
    }
    if (dirty.has('events')) {
      for (const item of D.get('events')) {
        if (!item.name.trim()) return 'Enter a name for each event.';
        if (item.url && !Studio.link(item.url)) return 'Enter an HTTPS link for ' + item.name;
        if (!item.start || !item.end || item.end < item.start) return 'Check both dates for ' + item.name;
      }
    }
    if(dirty.has('aftercare')){
      const issue=StudioLinks.careIssue(D.get('aftercare'),D.baseline('aftercare'));
      if(issue)return issue;
    }
    if (dirty.has('site')) {
      const s = D.get('site');
      const issue = StudioLinks.check(s);
      if (issue) return issue;
      if (s.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email)) return 'Check the studio email address.';
      if (s.hours.some(h => !h.closed && !h.appointmentOnly && (!h.open.trim() || !h.close.trim()))) return 'Enter both walk-in times or select By appointment.';
    }
    for (const key of dirty) {
      if (!key.startsWith('gallery:')) continue;
      const issue=Discovery.problem(D.get(key).photos.map(Studio.photo));
      if(issue)return key.slice(8)+' · '+issue;
      if (D.get(key).photos.some(p => (p.ig && !Studio.instagram(p.ig)) ||
        (p.instagram && !Studio.link(p.instagram, 'instagram.com')))) return 'Check Instagram handles and links in ' + key.slice(8) + '.';
    }
    return '';
  }

  function downloadReminder() {
    const now = new Date();
    const next = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 1));
    const date = d => d.toISOString().replace(/[-:]/g, '').split('.')[0];
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//I Love You Tattoo//Admin//EN',
      'BEGIN:VEVENT', 'UID:monthly-site-review@iloveyou.tattoo', 'DTSTAMP:' + date(now) + 'Z',
      'DTSTART;VALUE=DATE:' + date(next).slice(0, 8), 'RRULE:FREQ=MONTHLY;BYMONTHDAY=1',
      'SUMMARY:Review the I Love You Tattoo website', 'URL:https://iloveyou.tattoo/admin/',
      'DESCRIPTION:Check team hours and new photos. Review events and the store.',
      'BEGIN:VALARM', 'TRIGGER:PT9H', 'ACTION:DISPLAY', 'DESCRIPTION:Monthly website review',
      'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'monthly-site-review.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ── Reviews ── */
  function reviewsArray() {
    var doc = D.get('reviews');
    if (!doc) return null;
    if (Array.isArray(doc)) return doc;
    if (Array.isArray(doc.reviews)) return doc.reviews;
    if (Array.isArray(doc.items)) return doc.items;
    return null;
  }

  function renderReviews() {
    var list = $('review-list');
    var doc = D.get('reviews');
    var toggle = $('review-google');
    toggle.disabled = !doc || Array.isArray(doc);
    toggle.checked = !!doc && doc.autoGoogle !== false;
    toggle.onchange = function () {
      doc.autoGoogle = toggle.checked;
      D.touch('reviews');
    };
    list.innerHTML = '';
    var arr = reviewsArray();
    if (!arr) {
      list.appendChild(el('p', 'adm-note', 'Reviews file is not in a shape this editor recognises.'));
      return;
    }

    arr.forEach(function (r, i) {
      var nameKey = ('name' in r) ? 'name' : (('author' in r) ? 'author' : 'name');
      var textKey = ('text' in r) ? 'text' : (('body' in r) ? 'body' : (('quote' in r) ? 'quote' : 'text'));

      var row = el('div', 'adm-item open');
      row.draggable = true;
      var head = el('div', 'adm-item-head');
      head.appendChild(el('span', 'adm-handle', '&#8942;&#8942;'));
      var nameEl = el('span', 'adm-name', esc(r[nameKey] || 'Review ' + (i + 1)));
      head.appendChild(nameEl);

      head.appendChild(reorderButtons(arr, i, renderReviews, 'review'));

      var del = el('button', 'adm-mini-btn danger', 'Remove');
      del.addEventListener('click', function () {
        if (!confirm('Remove this review?')) return;
        arr.splice(i, 1); D.touch(); renderReviews();
      });
      head.appendChild(del);
      row.appendChild(head);

      var body = el('div', 'adm-item-body');
      body.appendChild(field(r, nameKey, 'Name', {
        onInput: function () { nameEl.textContent = r[nameKey] || 'Review'; }
      }));
      body.appendChild(field(r, textKey, 'Review', { textarea: true, rows: 4 }));
      body.appendChild(choices(r, 'rating', 'Star rating', [
        ['', 'No rating shown'], ...[5,4,3,2,1].map(n => [String(n), String(n) + ' / 5'])
      ]));
      row.appendChild(body);
      list.appendChild(row);
    });

    sortable(list, '.adm-item', arr, renderReviews);
  }

  /* ── Shop details ── */
  function renderShop() {
    var f = $('shop-form');
    var s = D.get('site');
    f.innerHTML = '';
    if (!s) return;

    f.appendChild(field(s, 'name', 'Shop name'));
    f.appendChild(field(s, 'appointmentNote', 'Appointment and walk-in note', { textarea: true, rows: 2 }));

    var two = el('div', 'adm-f2');
    two.appendChild(field(s, 'phone', 'Phone', { hint: 'the tel: link follows this automatically' }));
    two.appendChild(field(s, 'email', 'Email'));
    f.appendChild(two);

    s.address = s.address || {};
    f.appendChild(field(s.address, 'street', 'Street'));
    var three = el('div', 'adm-f2');
    three.appendChild(field(s.address, 'city', 'City'));
    three.appendChild(field(s.address, 'state', 'State'));
    f.appendChild(three);
    f.appendChild(field(s.address, 'zip', 'ZIP'));

    s.social = s.social || {};
    f.appendChild(field(s.social, 'instagram', 'Instagram profile URL or handle'));
    f.appendChild(field(s.social, 'facebook', 'Facebook URL'));
    f.appendChild(field(s.social, 'googleReview', 'Google review URL'));

    f.appendChild(field(s, 'tagline', 'Tagline', { textarea: true, rows: 2 }));
  }

  /* ── Hours ── */
  function renderHours() {
    var list = $('hours-list');
    var s = D.get('site');
    list.innerHTML = '';
    if (!s || !Array.isArray(s.hours)) return;

    s.hours.forEach(function (h) {
      var row = el('div', 'adm-item open');
      var head = el('div', 'adm-item-head');
      head.appendChild(el('span', 'adm-name', esc(h.day)));

      var body = el('div', 'adm-f2');
      body.style.marginTop = '10px';
      var toggle = el('select', 'adm-hours-type');
      toggle.setAttribute('aria-label', h.day + ' availability');
      toggle.add(new Option('Walk-in hours', 'open'));
      toggle.add(new Option('By appointment', 'appointment'));
      toggle.add(new Option('Closed', 'closed'));
      toggle.value = h.closed ? 'closed' : h.appointmentOnly ? 'appointment' : 'open';
      body.hidden = toggle.value !== 'open';
      toggle.onchange = () => {
        h.closed = toggle.value === 'closed';
        h.appointmentOnly = toggle.value === 'appointment';
        body.hidden = toggle.value !== 'open';
        D.touch();
      };
      head.appendChild(toggle);
      row.appendChild(head);

      body.appendChild(field(h, 'open', 'Opens', { placeholder: '12pm' }));
      body.appendChild(field(h, 'close', 'Closes', { placeholder: '7pm' }));
      row.appendChild(body);
      list.appendChild(row);
    });
  }

  /* ── Sections ── */
  function renderHome() {
    const box = $('home-editor');
    const site = D.get('site');
    box.replaceChildren();
    if (!site || !A.isOwner()) return;
    const photos = D.get('gallery:shop')?.photos || [];
    const cover = Studio.coverPhoto(site, photos);
    const summary = el('div','cover-summary');
    const image = new Image();
    image.alt = 'Homepage cover';
    const selection = el('div');
    const status = el('p','adm-sub');
    status.setAttribute('role','status');
    const reset = el('button','adm-mini-btn','Use team photo');
    function update(photo) {
      StudioMedia.set(image,D.media(photo.src));
      status.textContent = !site.coverPhoto ? 'Team photo' : site.coverPhoto !== photo.src ?
        'Selected photo unavailable. Showing the team photo.' : photo.caption || 'Selected shop photo';
      reset.hidden = !site.coverPhoto;
      box.querySelectorAll('[data-cover]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.cover === photo.src)));
    }
    reset.onclick = () => {
      delete site.coverPhoto;
      update(Studio.coverPhoto(site, photos));
      D.touch();
    };
    selection.append(el('h3','','Cover photo'), status, reset);
    summary.append(image, selection);
    const chooser = el('details','cover-chooser');
    const title = el('summary','','Choose a shop photo');
    chooser.append(title, el('p','adm-sub','Wide photos work best. Add new ones in Photo galleries under From the shop.'));
    const grid = el('div','cover-options');
    const more = el('button','adm-mini-btn','Show more photos');
    let cursor = 0;
    function addBatch() {
      const end = Math.min(cursor + 18, photos.length);
      while (cursor < end) {
        const photo = Studio.photo(photos[cursor++]);
        const b = el('button');
        b.type = 'button';
        b.dataset.cover = photo.src;
        b.setAttribute('aria-label', 'Use shop photo ' + cursor + (photo.caption ? ' · ' + photo.caption : ''));
        b.setAttribute('aria-pressed', String(photo.src === site.coverPhoto));
        const img = new Image();
        img.loading = 'lazy';
        img.alt = '';
        StudioMedia.set(img,D.media(photo.src));
        b.append(img);
        b.onclick = () => {
          site.coverPhoto = photo.src;
          update(photo);
          chooser.open = false;
          title.focus();
          D.touch();
        };
        grid.append(b);
      }
      more.hidden = cursor === photos.length;
    }
    more.onclick = () => {
      const first = cursor;
      addBatch();
      grid.children[first]?.focus();
    };
    chooser.ontoggle = () => { if (chooser.open && !cursor) addBatch(); };
    chooser.append(grid,more);
    const lines = el('div','adm-f2');
    lines.append(field(site,'headline','First line',{placeholder:'Tattoos made'}),
      field(site,'secondLine','Second line',{placeholder:'with love.',hint:'The last word appears in italics.'}));
    box.append(summary,chooser,lines,field(site,'tagline','Tagline',{textarea:true,rows:2}),
      field(site,'shopStory','Shop story',{textarea:true,rows:5,hint:'Keep the headline short. Preview on desktop and phone before publishing.'}));
    update(cover);
  }

  function renderSections() {
    var list = $('section-list');
    var doc = D.get('sections');
    list.innerHTML = '';
    if (!doc || !Array.isArray(doc.home)) return;
    var arr = doc.home;

    arr.forEach(function (sec, i) {
      var row = el('div', 'adm-item');
      row.draggable = true;
      row.style.opacity = sec.visible === false ? '.5' : '';

      var head = el('div', 'adm-item-head');
      head.appendChild(el('span', 'adm-handle', '&#8942;&#8942;'));
      head.appendChild(el('span', 'adm-name', esc(sec.label || sec.id)));
      head.appendChild(el('span', 'adm-meta', esc(sec.id)));
      head.appendChild(reorderButtons(arr, i, renderSections, sec.label || sec.id));

      var vis = el('button', 'adm-mini-btn', sec.visible === false ? 'Hidden' : 'Shown');
      vis.addEventListener('click', function () {
        sec.visible = (sec.visible === false);
        vis.textContent = sec.visible === false ? 'Hidden' : 'Shown';
        row.style.opacity = sec.visible === false ? '.5' : '';
        D.touch();
      });
      head.appendChild(vis);
      row.appendChild(head);
      list.appendChild(row);
    });

    sortable(list, '.adm-item', arr, renderSections);
  }

  /* ── Theme ── */
  function renderTheme() {
    var f = $('theme-form');
    var t = D.get('theme');
    f.innerHTML = '';
    if (!t) return;

    t.colors = t.colors || {};
    var sw = el('div', 'adm-swatches');
    Object.keys(t.colors).forEach(function (k) {
      var wrap = el('div', 'adm-swatch');
      var input = el('input');
      input.type = 'color';
      input.value = /^#[0-9a-fA-F]{6}$/.test(t.colors[k]) ? t.colors[k] : '#000000';
      input.addEventListener('input', function () { t.colors[k] = input.value; D.touch(); });
      wrap.appendChild(input);
      wrap.appendChild(el('span', 'adm-swatch-name', esc(k)));
      sw.appendChild(wrap);
    });
    f.appendChild(sw);

    t.fonts = t.fonts || {};
    var fh = el('p', 'adm-sub', 'Fonts');
    fh.style.marginTop = '26px';
    f.appendChild(fh);
    ['display', 'body', 'accent'].forEach(function (k) {
      f.appendChild(field(t.fonts, k, k + ' font'));
    });
  }

  /* ── save bar ── */
  function refreshDirty() {
    desk.dirty();
  }

  function renderAll() {
    renderArtists();
    renderGalleryPicker();
    renderPhotos();
    renderCollections();
    renderReviews();
    renderShop();
    renderHome();
    renderHours();
    renderSections();
    renderTheme();
    desk.refresh();
    refreshDirty();
  }

  /* Hide what this user cannot change. The service refuses it anyway;
     this just keeps the admin from offering it. */
  function applyRole() {
    var owner = A.isOwner();
    const viewer=A.user()?.role==='viewer';
    var ownerOnly = ['overview', 'connections', 'requests', 'finance', 'history', 'schedule', 'guests', 'fresh', 'events', 'store', 'payments', 'aftercare', 'reviews', 'shop', 'hours', 'sections', 'theme', 'users'];

    document.querySelectorAll('#nav button').forEach(function (b) {
      var panel = b.getAttribute('data-panel');
      // the local preview has no accounts to manage
      var hide = (window.ILY_PAGES_EDITS && panel==='history') || (!owner && ownerOnly.indexOf(panel) >= 0) ||
                 (panel==='finance' && !window.ILY_FIREBASE && !window.ilyFinanceDemo) || (A.isOffline() && panel === 'users') || (panel==='requests' && !window.ILY_FIREBASE && !window.ilySampleBox);
      if(panel==='finance'){
        hide=window.ILY_FIREBASE?!['manage','view'].includes(A.user()?.revenue):!window.ilyFinanceDemo||!owner;
        if(A.user()?.revenue==='view')b.lastChild.textContent='Revenue';
      }else if(viewer)hide=true;
      b.hidden = hide;
      if (hide) b.classList.remove('on');
    });
    document.querySelectorAll('.adm-nav-sep').forEach(function (sep) {
      // a heading with nothing under it looks broken
      var any = false;
      var n = sep.nextElementSibling;
      while (n && n.tagName === 'BUTTON') {
        if (!n.hidden) any = true;
        n = n.nextElementSibling;
      }
      sep.hidden = !any;
    });

    if (!owner && !viewer && window.ILY_FIREBASE) {
      const title=(name,label,help)=>{
        document.querySelector('#nav [data-panel="'+name+'"]').lastChild.textContent=label;
        $('p-'+name).querySelector('h2').textContent=label;
        $('p-'+name).querySelector('.adm-sub').textContent=help;
      };
      title('artists','My profile','Update your bio, hours and walk-in availability. Use Position photo to adjust your portrait.');
      title('photos','My work & flash','Choose where each piece appears. Select Profile portrait to use a gallery photo on your profile.');
    }
    var addBtn = $('artist-add');
    if (addBtn) addBtn.hidden = !owner;

    var who = $('who');
    var u = A.user() || {};
    if (who) {
      who.textContent = (u.name || u.email || '') + (owner ? '' : viewer ? ' · Revenue viewer' : ' · artist');
    }
    var out = $('signout');
    if (out) out.hidden = A.isOffline();

    // land on a panel this user can actually see
    var current = document.querySelector('#nav button.on');
    if (!current || current.hidden) {
      var first = Array.prototype.filter.call(
        document.querySelectorAll('#nav button'), function (b) { return !b.hidden; })[0];
      const profile=document.querySelector('#nav [data-panel="artists"]');
      if(A.user()?.role==='artist'&&profile&&!profile.hidden)profile.click();
      else if(first)first.click();
    }
  }

  function boot() {
    document.querySelectorAll('#nav button').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('#nav button').forEach(function (x) { x.classList.remove('on'); });
        document.querySelectorAll('.adm-panel').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        var panel = b.getAttribute('data-panel');
        $('p-' + panel).classList.add('on');

        desk.navigate(panel);
        if (panel === 'photos' && !$('photo-file').disabled) {
          renderGalleryPicker(); renderPhotos();
          window.StudioLibrary?.open(()=>currentGallery,renderPhotos);
        }
        if (panel === 'events') renderCollections();
        if (panel === 'shop') renderShop();
        if (panel === 'sections') renderHome();
        // these two read from the service, so fetch when opened
        if (panel === 'users' && window.ILYPeople) window.ILYPeople.renderUsers();
        if (panel === 'account' && window.ILYPeople) window.ILYPeople.renderAccount();
      });
    });

    var pick = $('photo-file');
    if (pick) {
      pick.addEventListener('change', function () {
        var files = Array.prototype.slice.call(pick.files || []);
        if (!files.length) return;
        if (desk.canStage()) {
          pick.value = '';
          desk.stageFiles(currentGallery, files, $('upload-to').value);
        } else uploadPhotos(files);
      });
    }

    var newUser = $('user-add');
    if (newUser) {
      newUser.addEventListener('click', function () {
        if (window.ILYPeople) window.ILYPeople.openNewUser();
      });
    }

    var out = $('signout');
    if (out) {
      out.addEventListener('click', function () {
        if (D.isDirty() && !confirm('You have unsaved changes. Sign out anyway?')) return;
        A.signOut();
        if (!window.ILY_FIREBASE) location.reload();
      });
    }

    $('event-add').onclick = () => addEntry('events', 'event-list',
      { name: '', kind: 'shop', city: '', start: '', end: '', artists: [] });
    storeEditor.bind();
    desk.setReminder(downloadReminder);

    $('artist-add').addEventListener('click', function () {
      var arr = D.get('artists');
      if (!arr) return;
      arr.push({
        slug: '', name: '', photo: '', ig: '',
        role: 'Resident Artist', style: '', gallery: '', bio: []
      });
      D.touch();
      renderArtists();
      const row = $('artist-list').lastElementChild;
      row.classList.add('open');
      row.querySelector('input').select();
    });

    $('review-add').addEventListener('click', function () {
      var arr = reviewsArray();
      if (!arr) return;
      arr.push({ author: '', text: '' });
      D.touch();
      renderReviews();
    });

    desk.bind();
    D.onChange(refreshDirty);

    window.addEventListener('beforeunload', function (e) {
      if (D.isDirty()) { e.preventDefault(); e.returnValue = ''; }
    });

    A.ready.then(function () {
      // publish through the service; the local preview has none and
      // falls back to downloading the changed files
      if (!A.isOffline()) D.backend = A.backend;

      $('workspace').inert = true;
      $('nav').inert = true;
      if(A.user()?.role!=='viewer')return D.loadAll();
    }).then(async function () {
      applyRole();
      if(A.user()?.role!=='viewer'){
        await desk.start();
        renderAll();
      }else{
        $('mobile-preview').hidden=$('view-draft').hidden=true;
        $('menu').textContent='Revenue  ▾';
      }
      $('workspace').inert = false;
      $('nav').inert = false;
    }).catch(function (e) {
      toast('Could not load site data: ' + e.message, true);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
