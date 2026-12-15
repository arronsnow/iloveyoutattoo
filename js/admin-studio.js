/* The owner edits the same records the public pages read. Unpublished
   images and form values stay local until the final confirmation. */
window.StudioDesk = function (ui) {
  'use strict';
  const A = window.ILYAuth, D = window.ILYData;
  const $ = id => document.getElementById(id);
  const { field, el, choices, toast, reorderButtons } = ui;
  let panel = 'overview', busy = false, reminder, draftKey, database, timer;
  let selectedUpload, draftConflict = false, saving = Promise.resolve();
  const items = key => D.get(key) || [];
  const team = () => items('artists');
  const photos = slug => D.get('gallery:' + slug)?.photos || [];
  const getName = slug => team().find(a => a.gallery === slug)?.name ||
    D.get('gallery:' + slug)?.title || slug;
  const canStage = () => A.isOwner() && !!D.backend;
  const titles = { site:'Studio details and hours', artists:'Team profiles and schedules', sections:'Homepage',
    store:'Store', events:'Events', aftercare:'Aftercare', reviews:'Reviews', theme:'Website theme' };
  const label = key => titles[key] || getName(key.slice(8)) + ' photos';
  const node = (tag, cls, text) => {
    const n = el(tag, cls);
    n.textContent = text ?? '';
    return n;
  };
  function button(title, action, cls = 'adm-mini-btn') {
    const b = node('button', cls, title);
    b.type = 'button';
    b.onclick = action;
    return b;
  }
  function picture(src, alt, cls = '') {
    const img = node('img', cls);
    img.alt = alt || '';
    img.loading = 'lazy';
    StudioMedia.set(img,D.media(src));
    return img;
  }
  function portrait(a) {
    const path = Studio.portraitPath(a);
    if (!path) return node('span', 'desk-avatar initials', a.name?.slice(0,1) || '+');
    const img = picture(path, '', 'desk-avatar');
    Studio.framePortrait(img,a);
    return img;
  }
  function go(key) {
    const b = document.querySelector('#nav [data-panel="' + key + '"]');
    if (b && !b.hidden) b.click();
  }
  function notice(text, error = false) {
    $('notice').hidden = !text;
    $('notice').classList.toggle('warning', error);
    $('notice').textContent = text || '';
  }
  function nameArtist(a) {
    if (a.gallery) return;
    const root = a.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    let slug = root;
    for (let i = 2; slug && team().some(b => b !== a && b.slug === slug); i++) slug = root + '-' + i;
    a.slug = slug;
    D.touch();
  }
  function ensurePortfolio(a) {
    if (!a.slug) { toast('Enter an artist name first.', true); return false; }
    if (!a.gallery) {
      a.gallery = a.slug + '-' + crypto.randomUUID().slice(0,8);
      D.createGallery(a.gallery, a.name);
      D.touch();
    }
    return true;
  }
  function editPosition(a, trigger) {
    const dialog = el('dialog','position-dialog');
    dialog.setAttribute('aria-labelledby','position-title');
    const title = node('h2','', 'Position ' + (a.name ? a.name + '’s portrait' : 'portrait'));
    title.id = 'position-title';
    const help = node('p','', 'Select a face in the photo or drag the marker. Use the arrow keys for small adjustments.');
    help.id = 'position-help';
    const top = el('header');
    top.append(title,help);

    const layout = el('div','position-layout');
    const source = el('div','position-source');
    const target = button('',null,'position-target');
    target.setAttribute('aria-label','Set portrait focal point');
    target.setAttribute('aria-describedby',help.id);
    const path = Studio.portraitPath(a);
    const original = picture(path,'');
    original.loading = 'eager';
    original.draggable = false;
    const marker = el('span','position-marker');
    target.append(original,marker);
    source.append(target);
    const previews = el('div','position-previews');
    const samples = [];
    for (const [style, label] of [['strip','Tile'],['profile','Profile'],['round','Phone']]) {
      const figure = el('figure','position-' + style);
      const img = picture(path,'');
      img.loading = 'eager';
      samples.push(img);
      figure.append(img,node('figcaption','',label));
      previews.append(figure);
    }
    layout.append(source,previews);

    const controls = el('div','position-controls');
    const readout = node('output','');
    const fields = [];
    for (const [key,label] of [['x','Horizontal'],['y','Vertical']]) {
      const wrap = node('label','',label);
      const slider = el('input');
      slider.type = 'range';
      slider.min = 0;
      slider.max = 100;
      slider.oninput = () => { point[key] = slider.valueAsNumber; refresh(); };
      fields.push(slider);
      wrap.append(slider);
      controls.append(wrap);
    }
    const point = Studio.portraitPoint(a.portraitFocus || a.pos) || {x:50,y:28};
    function refresh() {
      marker.style.left = point.x + '%';
      marker.style.top = point.y + '%';
      fields[0].value = point.x;
      fields[1].value = point.y;
      readout.textContent = point.x + '% across · ' + point.y + '% down';
      for (const img of samples) Studio.framePortrait(img, {portraitFocus:point.x + '% ' + point.y + '%'});
    }
    function clamp(value) { return Math.min(100, Math.max(0, Math.round(value))); }
    function move(e) {
      const bounds = original.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      point.x = clamp((e.clientX - bounds.left) * 100 / bounds.width);
      point.y = clamp((e.clientY - bounds.top) * 100 / bounds.height);
      refresh();
    }
    target.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0) return;
      target.setPointerCapture(e.pointerId);
      move(e);
    };
    target.onpointermove = e => { if (target.hasPointerCapture(e.pointerId)) move(e); };
    target.onkeydown = e => {
      const arrow = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if (!arrow) return;
      e.preventDefault();
      const step = e.shiftKey ? 5 : 1;
      point.x = clamp(point.x + arrow[0]*step);
      point.y = clamp(point.y + arrow[1]*step);
      refresh();
    };
    const actions = el('div','position-actions');
    const apply = button('Use position', () => {
      a.portraitFocus = point.x + '% ' + point.y + '%';
      const row = trigger.closest('.adm-item');
      row.querySelectorAll('img.desk-avatar').forEach(img => Studio.framePortrait(img,a));
      D.touch();
      dialog.close();
    },'adm-btn primary');
    const center = button('Center', () => {
      point.x = point.y = 50;
      refresh();
    });
    apply.disabled = true;
    original.onload = () => { apply.disabled = false; refresh(); };
    original.onerror = () => {
      help.textContent = 'This photo could not load. Choose another portrait first.';
      apply.disabled = true;
    };
    actions.append(center,readout,button('Cancel', () => dialog.close(),'adm-btn'), apply);
    dialog.append(top,layout,controls,actions);
    document.body.append(dialog);
    dialog.onclose = () => {
      samples.forEach(img => Studio.framePortrait(img,{}));
      dialog.remove();
      trigger.focus({preventScroll:true});
    };
    dialog.showModal();
    refresh();
  }
  function portraitPicker(a) {
    const group = el('div', 'desk-actions');
    const image = portrait(a);
    group.append(image);
    if (A.isOwner() && !window.ILY_SPARK_LOCAL) group.append(button('Change portrait', () => {
      if (!canStage()) return toast('Connect the admin service to upload photos.', true);
      if (ensurePortfolio(a)) pick(a.gallery, 'portrait', a, false);
    }));
    if (a.photo) group.append(button('Position photo', e => editPosition(a, e.currentTarget)));
    return group;
  }
  function portfolioLink(a) {
    return button('Manage work & flash →', () => {
      if (ensurePortfolio(a)) openGallery(a.gallery);
    });
  }
  function visibility(item, caption) {
    const wrap = el('label','desk-toggle');
    const input = el('input');
    input.type = 'checkbox';
    input.checked = !item.hidden;
    input.onchange = () => { item.hidden = !input.checked; D.touch(); };
    wrap.append(input, caption);
    return wrap;
  }
  function openGallery(id) {
    ui.selectGallery(id);
    go('photos');
  }
  function overview() {
    const studio = D.get('site');
    const root = $('overview-body');
    root.replaceChildren();
    $('intro').textContent = A.isOffline()
      ? 'Preview mode. Try an edit, then review it without changing the live site.'
      : 'Update the studio website here. Review your changes before publishing.';
    const missing = [...Object.keys(D.FILES), ...D.GALLERIES.map(k=>'gallery:'+k)].filter(key => !D.get(key));
    if (missing.length) root.append(node('p', 'desk-warning', 'Some content could not be loaded. Reload before editing ' + missing.map(label).join(', ') + '.'));
    const top = el('div', 'desk-quick');
    const shortcuts = [
      ['Photo galleries', 'Add shop photos', 'photos', () => {
        openGallery('shop');
        if (canStage()) pick('shop','');
      }],
      ['Team', 'Update schedules', 'schedule', () => go('schedule')],
      ['Calendar', 'Add an event', 'events', () => { go('events'); $('event-add').click(); }],
      ['Store', 'Add a product', 'store', () => { go('store'); $('product-add').click(); }]
    ];
    for (const [section,action,icon,fn] of shortcuts) {
      const b = button('', fn, 'quick');
      b.append(symbol(icon), node('small', '', section), node('strong', '', action));
      top.append(b);
    }
    const area = el('div', 'desk-grid');
    const list = el('section','desk-card');
    list.append(node('h3','','Studio checklist'));
    const guestCount = photos('guests').filter(p => !Studio.photo(p).ig && !Studio.photo(p).skipLink).length;
    const noSchedule = team().filter(a => !a.hours || !a.walkIns).length;
    const incomplete = team().filter(a=>!a.photo||!a.bio?.length||!a.style?.trim()||
      !photos(a.gallery||a.slug).some(p=>Discovery.isWork(Studio.photo(p))));
    const pendingCare=items('aftercare').filter(g=>!g.approvedAt).length;
    const pricing=items('store').filter(p=>!p.hidden&&!p.price?.trim()&&
      !(p.variants?.length&&p.variants.every(v=>v.price?.trim()))).length;
    const products = items('store').filter(p => !p.hidden && !StudioCatalog.soldOut(p) &&
      StudioCatalog.rows(p).some(row => StudioCatalog.available(row) && !StudioCatalog.destination(p,row,D.get('site'))?.url)).length;
    const archived = items('events').filter(e => !e.hidden && !photos('events').some(p => p.eventId === e.id)).length;
    const formMissing = studio && (!StudioLinks.form(studio,'guestForm')||StudioLinks.shared(studio)||
      StudioLinks.route(studio,'guestForm').mode!=='jotform');
    const tasks = [
      ['guests', 'Guest Instagram links', guestCount, 'guest photos have no link'],
      ['connections', 'Guest request form', formMissing ? 1 : 0, 'dedicated Jotform to connect'],
      ['schedule', 'Artist availability', noSchedule, 'profiles need hours or a walk-in policy'],
      ['artists', 'Artist profiles', incomplete.length, 'profiles need a portrait, bio, styles or work'],
      ['events','Event albums', archived, 'events have no photos'],
      ['store','Store products', pricing,'listings need prices'],
      ['payments','Checkout links', products,'items have an email-only option'],
      ['aftercare','Aftercare approval',pendingCare,'guides need review']
    ];
    function editArtist(person){
      go('artists');
      const row=[...$('artist-list').children].find(r=>r.dataset.artist===person.slug);
      if(row){
        row.classList.add('open');
        row.querySelector('.adm-item-body input')?.focus({preventScroll:true});
        row.scrollIntoView({block:'start'});
      }
    }
    for (const [key, title, count, detail] of tasks) {
      const b = button('', () => {
        if (title==='Guest Instagram links') { $('guest-filter').value='missing'; $('guest-search').value=''; }
        if(key==='artists'&&incomplete.length)return editArtist(incomplete[0]);
        go(key);
        if (title==='Guest request form') {
          const route=StudioLinks.route(studio,'guestForm');
          if(route.mode!=='jotform'&&$('hub-routes'))$('hub-routes').click();
          else $('connection-forms')?.querySelector('button').click();
        }
      }, 'check-row');
      const block=el('span');
      block.append(node('strong','',title),node('small','',count ? count + ' ' + detail : 'Up to date'));
      b.append(symbol(key),block,node('span','go-arrow',count?'→':'✓'));
      list.append(b);
      if(key==='artists'&&incomplete.length){
        const shortcuts=el('div','desk-actions profile-shortcuts');
        incomplete.forEach(a=>shortcuts.append(button('Edit '+a.name,()=>editArtist(a))));
        list.append(shortcuts);
      }
    }
    const side = el('div','desk-side');
    const wall = el('section','desk-card wall');
    wall.append(node('h3','','From the shop'));
    const preview = button('', () => openGallery('shop'), 'wall-preview');
    preview.setAttribute('aria-label','Edit shop gallery');
    photos('shop').slice(0,6).forEach(p => preview.append(picture(Studio.photo(p).src)));
    wall.append(preview,button(photos('shop').length + ' photos · Manage gallery →', () => openGallery('shop'), 'desk-link'));
    const month=el('section','desk-card month');
    month.append(node('h3','','Monthly review'),node('p','','Check hours, guest spots and new work on the first of each month.'),
      button('Add to calendar ↓',reminder,'desk-link'));
    const flash=el('section','desk-card flash-quick');
    const select=el('select');
    select.setAttribute('aria-label','Flash artist');
    team().filter(a=>a.gallery).forEach(a=>select.add(new Option(a.name,a.gallery)));
    const choose=button('Manage available flash →',()=>{
      if(!select.value)return;
      openGallery(select.value);
      $('upload-to').value='flash';
      $('upload-to').focus();
    },'desk-link');
    choose.disabled=!select.options.length;
    flash.append(node('h3','','Flash & art'),select,choose);
    side.append(flash,wall,month);
    area.append(list,side);
    if(window.ILY_FIREBASE||window.ilySampleBox){
      const b=button('Open client requests →',()=>go('requests'),'desk-link');
      b.classList.add('inbox-quick');
      root.append(b);
    }
    root.append(top);
    root.append(area);
    StudioTools.dashboard(root,team(),photos,go,openGallery);
  }
  let lastSchedule;
  function schedules() {
    const root = $('schedule-list');
    root.replaceChildren();
    for (const a of team()) {
      const row = el('div','schedule-row');
      row.oninput = () => { lastSchedule=a.slug; };
      const name = el('div','profile-name');
      name.append(portrait(a),node('strong','',a.name || 'New artist'));
      row.append(name, field(a,'hours',a.name + ' · Hours',{placeholder:'Days and times'}),
        field(a,'walkIns',a.name + ' · Walk-ins',{placeholder:'Availability or by appointment'}));
      row.append(StudioTools.schedule(a,field,choices));
      root.append(row);
    }
  }
  function filterGuests() {
    const query = $('guest-search').value.trim().toLowerCase();
    const filter = $('guest-filter').value;
    let matches = 0;
    for (const card of $('guest-records').children) {
      const [name,ig] = card.querySelectorAll('.adm-f input');
      card.hidden = !(name.value + ' ' + ig.value).toLowerCase().includes(query) ||
        (filter === 'missing' && (!!ig.value || card.querySelector('.skip-link input').checked)) || (filter === 'linked' && !ig.value);
      if (!card.hidden) matches++;
    }
    $('guest-empty').hidden = matches > 0;
  }
  function guests() {
    const form = $('guest-request-form');
    form.replaceChildren();
    const site = D.get('site');
    if (site) form.append(field(site,'guestForm','Guest request form (Jotform)',{
      hint:'Paste the dedicated guest form URL here. Clear the field to accept email only.'
    }));
    const root = $('guest-records'), list = photos('guests');
    root.replaceChildren();
    list.forEach((item,i) => {
      const guest = Studio.photo(item);
      const card=el('article','guest-edit');
      const fields=el('div');
      function attach() { list[i] = guest; D.touch(); }
      const note = node('small','',guest.ig ? 'Linked' : guest.skipLink ? 'Skipped' : 'No link');
      const skip = el('label','skip-link');
      const check = el('input');
      check.type='checkbox';
      check.checked=!!guest.skipLink;
      check.disabled=!!guest.ig;
      check.onchange=()=>{
        guest.skipLink=check.checked;
        note.textContent=check.checked?'Skipped':'No link';
        attach();
      };
      skip.append(check,'Skip link');
      const photo = el('div','guest-thumb');
      photo.append(picture(guest.src,guest.caption),note,skip);
      const link = field(guest,'ig','Instagram',{ placeholder:'@handle or profile URL', onInput(){
        if(guest.ig){delete guest.skipLink;check.checked=false;}
        check.disabled=!!guest.ig;
        attach();
        note.textContent = guest.ig ? (Studio.instagram(guest.ig) ? 'Linked' : 'Check link') : 'No link';
      }});
      fields.append(field(guest,'caption','Guest name',{onInput:attach}),link,
        field(guest,'visitDate','Next visit',{type:'date',onInput:attach}),
        field(guest,'info','Visit details',{placeholder:'Dates, city or style',onInput:attach}));
      card.append(photo,fields);
      root.append(card);
    });
    filterGuests();
  }
  function fresh() {
    const s = D.get('site');
    const list = $('fresh-list');
    list.replaceChildren();
    if (!s) return;
    const artists = Studio.homeOrder(team(), s);
    list.append(button('Match team order', () => { delete s.freshOrder; D.touch(); fresh(); }));
    artists.forEach((a,i) => {
      const row = el('div','fresh-row');
      const gallery = photos(a.gallery);
      const current = Studio.featured(a,gallery);
      const options = [['','First current work photo']];
      gallery.forEach((p,n) => {
        const ph=Studio.photo(p);
        if (!ph.kind || ph.kind==='work') options.push([ph.src, 'Photo ' + (n+1)]);
      });
      const col = el('div');
      col.append(node('strong','',a.name));
      if (current) {
        const pickPhoto=choices(a,'featuredPhoto','Homepage photo',options,fresh);
        if (!options.some(([value]) => value === a.featuredPhoto)) pickPhoto.querySelector('select').value='';
        col.append(pickPhoto,field(current,'instagram','Instagram post URL',{
          placeholder:'Opens the piece on your site by default',onInput(){
            const n = gallery.findIndex(p => Studio.photo(p).src === current.src);
            gallery[n] = current;
            D.touch();
          }
        }));
      }
      col.append(button(current ? 'Choose from gallery →' : 'Add current work →',()=>{if (ensurePortfolio(a)) openGallery(a.gallery);},'desk-link'));
      const order = reorderButtons(artists,i,() => { s.freshOrder=artists.map(item=>item.slug); D.touch(); fresh(); },a.name);
      row.append(current ? picture(current.src,a.name) : portrait(a),col,order);
      list.append(row);
    });
  }
  function album(gallery, item) {
    const root=el('div','album');
    const ref = gallery === 'store' ? 'productId' : 'eventId';
    function draw() {
      root.replaceChildren();
      const arr = photos(gallery);
      const group = arr.filter(p => p[ref]===item.id);
      const head = el('div','desk-actions');
      head.append(node('strong','',gallery === 'events' ? 'Event album' : 'Product photos'),
        button('+ Add photos',()=>pick(gallery,item.id,null,true,draw)));
      root.append(head);
      if (!group.length) return;
      const grid = el('div','album-grid');
      group.forEach((ph,i) => {
        const box = el('div');
        box.append(picture(ph.src,ph.caption));
        if (!i) box.append(node('span','cover-mark','Cover'));
        else box.append(button('Set cover',()=>{arr.splice(arr.indexOf(ph),1);arr.unshift(ph);D.touch();draw();}));
        box.append(button('Unassign',()=>{ delete ph[ref];D.touch();draw(); }));
        grid.append(box);
      });
      root.append(grid);
    }
    draw();
    return root;
  }
  function pick(gallery,destination,artist,multiple=true,done) {
    if(window.ILY_SPARK_LOCAL)return toast('New uploads are off on Spark. You can use existing photos.',true);
    if (!canStage()) return toast('Uploads require the owner editor.',true);
    const picker = $('inline-upload');
    picker.multiple=multiple;
    selectedUpload = { gallery,destination,artist,done };
    picker.value='';
    picker.click();
  }
  async function makeThumb(data) {
    const image=new Image();image.src=data;
    await image.decode();
    const scale=560/Math.max(image.naturalWidth,image.naturalHeight);
    if(scale>=1)return '';
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    const url=canvas.toDataURL('image/webp',0.8);
    return url.startsWith('data:image/webp;') && url.length<data.length ? url : '';
  }
  async function stageFiles(gallery, files, dest, artist, done) {
    if(window.ILY_SPARK_LOCAL)return toast('New uploads are off on Spark. You can use existing photos.',true);
    if (busy || !canStage()) return;
    const doc = D.get('gallery:' + gallery);
    if (!doc) return toast('This gallery did not load. Please reload first.',true);
    const arr = doc.photos;
    busy=true;
    $('workspace').inert = $('nav').inert = true;
    try {
      const prepared = [];
      for (const file of files) {
        toast('Preparing photo ' + (prepared.length+1) + ' of ' + files.length);
        const url=await ui.shrink(file);
        const format = /^data:image\/(jpeg|png|webp);base64,/.exec(url)?.[1];
        if (!format) throw new Error('Choose a JPEG, PNG or WebP image.');
        const path = '/images/' + D.folder(gallery) + '/studio_' + crypto.randomUUID() + '.' + format;
        const ph={src:path};
        if(team().some(a=>a.gallery===gallery))ph.added=Discovery.now().slice(0,10);
        if(gallery==='events' && dest) ph.eventId=dest;
        else if(gallery==='store' && dest) ph.productId=dest;
        else if(gallery==='zoie-piercing') {
          if (Object.hasOwn(Studio.piercingGroups,dest)) ph.collection=dest;
        } else if(dest) ph.kind=dest;
        const thumb=window.ILY_PAGES_EDITS ? '' : await makeThumb(url);
        if(thumb)ph.thumb='/images/'+D.folder(gallery)+'/studio_'+crypto.randomUUID()+'.webp';
        prepared.push({ph,url,thumb});
      }
      for(const {ph,url,thumb} of prepared){
        D.stage(ph.src,url);
        if(ph.thumb)D.stage(ph.thumb,thumb);
        arr.unshift(ph);
        if (artist) Studio.changePortrait(artist,ph.src);
      }
      D.touch();
      if (artist) {
        ui.renderArtists();
        const current = $('artist-list').children[team().indexOf(artist)];
        if (current) {
          current.classList.add('open');
          current.dataset.current = '';
        }
      }
      if(gallery==='shop' && panel==='photos') ui.selectGallery('shop');
      if (gallery==='guests' && panel==='guests') {
        $('guest-filter').value='all'; $('guest-search').value=''; guests();
      }
      if(panel==='photos'){ui.renderGalleryPicker();ui.renderPhotos();}
      if(done)done();
      toast('Photos added to the draft.');
    } catch(e) {toast(e.message,true);}
    finally {busy=false; $('workspace').inert = $('nav').inert = false;dirty();}
  }

  // Keep a separate device draft per account. A stale draft is never
  // applied automatically over newer data loaded from the website.
  function openDrafts(){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('ily-studio-drafts',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('drafts');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
  }
  function localDraft(method,value){
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('drafts',method==='get'?'readonly':'readwrite');
      const store=tx.objectStore('drafts');
      const req=method==='put'?store.put(value,draftKey):store[method](draftKey);
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  function autosave() {
    if(!database || draftConflict) return;
    clearTimeout(timer);
    saving=saving.then(async ()=>{
      const d=D.draft();
      if(d.entries.length) await localDraft('put',d);
      else await localDraft('delete');
      if(!busy && D.isDirty()) $('dirty').textContent='Draft saved on this device';
    }).catch(()=>{notice('Could not save a device draft. Keep this tab open until publishing.',true);});
    return saving;
  }
  function dirty() {
    const has=D.isDirty();
    $('savebar').hidden=!has;
    $('dirty').textContent=A.isOffline() ? 'Preview edits only' : 'Unpublished changes';
    $('save').disabled = !has || busy || $('photo-file').disabled;
    $('revert').disabled = $('save').disabled;
    if (database && !draftConflict) {
      clearTimeout(timer);
      timer=setTimeout(autosave,400);
    }
  }
  async function start() {
    panel = A.isOwner() ? 'overview' : 'artists';
    $('menu').textContent = (A.isOwner() ? 'Overview' : window.ILY_FIREBASE ? 'My profile' : 'The team') + '  ▾';
    $('mobile-preview').hidden=$('view-draft').hidden=!A.isOwner();
    if(!A.isOwner()) return;
    $('upload-hint').textContent='Photos stay in your draft until you confirm the update. Only upload work approved for public display.';
    $('add-guest').disabled=!canStage();
    if(A.isOffline())return;
    draftKey=A.user().email;
    try {
      database=await openDrafts();
      const d=await localDraft('get');
      if(!d?.entries?.length)return;
      if(!confirm('You have a saved draft on this device. Restore it now?')) {
        if(confirm('Discard this saved draft?'))await localDraft('delete');
        else {draftConflict=true;notice('Previous draft retained. This session will not overwrite it.',true);}
        return;
      }
      try{D.restore(d);notice('Restored your unpublished draft.');}
      catch(e){draftConflict=true;notice(e.message,true);}
    }catch{database=null;notice('Draft storage is unavailable in this browser. Keep this tab open while editing.',true);}
  }
  let historyRequest = 0;
  function reviewLine(key, summary, before, after) {
    const group = el('div','review-group');
    const row = el('div','review-line');
    row.append(node('strong','',label(key)),node('span','',summary));
    group.append(row);
    const details = StudioChanges.comparisons(key, before, after);
    for (const {label:title,was,now} of details) {
      const line = el('div','review-detail');
      if (title !== summary) line.append(node('small','',title));
      const previous = node('del','',was);
      const current = node('span','',now);
      line.append(previous, ' → ', current);
      group.append(line);
    }
    if (key === 'gallery:shop' && before && after) {
      const first = doc => doc.photos.length ? Studio.photo(doc.photos.at(-1)).src : '';
      const old = first(before), next = first(after);
      if (old && next && old !== next) {
        const line = el('div','review-photo');
        line.append(node('span','','First photo'),picture(old,'Previous first photo'), ' → ', picture(next,'New first photo'));
        group.append(line);
      }
    }
    return group;
  }
  function historyRow(item) {
    const card = el('article','desk-card update');
    const heading = el('div','update-head');
    const meta = el('div');
    const date = new Date(item.date).toLocaleString('en-US', {dateStyle:'medium', timeStyle:'short'});
    meta.append(node('small','',date),node('h3','',item.title + ' · ' + item.by));
    const details = el('div','update-details');
    details.hidden = true;
    const open = button('View changes', async () => {
      if (!details.hidden) {
        details.hidden = true;
        open.textContent = 'View changes';
        open.setAttribute('aria-expanded','false');
        return;
      }
      open.disabled = true;
      open.setAttribute('aria-expanded','true');
      open.textContent = 'Close';
      details.hidden = false;
      details.replaceChildren(node('p','','Checking this update…'));
      try {
        const {changes} = await D.backend.history(item.id);
        const rows = StudioChanges.inspect(changes);
        details.replaceChildren(...rows.map(row => reviewLine(row.key, row.summary, row.before, row.after)));
        if (D.isDirty()) {
          details.append(node('p','desk-warning','Review or discard the open draft before restoring an update.'));
        } else if (rows.some(row => !row.matches)) {
          const affected = rows.filter(row => !row.matches).map(row => label(row.key)).join(', ');
          details.append(node('p','desk-warning',affected + ' differs from this version. Check more recent edits or reload after the website finishes updating.'));
        } else {
          details.append(node('p','','Restore the content from just before this update. Uploaded images stay on file.'));
          const restore = button('Restore as draft', async () => {
            if (busy || !card.isConnected || panel !== 'history') return;
            busy = true;
            $('workspace').inert = $('nav').inert = true;
            try {
              await StudioChanges.stage(changes);
              ui.renderAll();
              notice('Earlier content restored to your draft. Preview it, review the changes or discard the draft.');
              window.scrollTo({top:0,behavior:'instant'});
            } catch (e) {
              details.append(node('p','desk-warning',e.message));
            } finally {
              busy = false;
              $('workspace').inert = $('nav').inert = false;
              dirty();
            }
          }, 'adm-btn primary');
          details.append(restore);
        }
      } catch (e) {
        details.replaceChildren(node('p','desk-warning',e.message));
      } finally { open.disabled = false; }
    }, 'adm-btn');
    open.setAttribute('aria-expanded','false');
    heading.append(meta,open);
    card.append(heading,details);
    return card;
  }
  async function historyList() {
    if (!A.isOwner()) return;
    const request = ++historyRequest;
    const list = $('history-list');
    const demo = A.isOffline();
    $('history-intro').textContent = demo
      ? 'Updates stay in this tab. Reset clears the demo history.'
      : 'Review recent studio edits. Restoring creates a draft for you to check before publishing.';
    if (!D.backend?.history) {
      list.replaceChildren(node('p','adm-note','History is available when connected to the studio service.'));
      return;
    }
    list.replaceChildren(node('p','adm-note','Loading updates…'));
    try {
      const result = await D.backend.history();
      if (request !== historyRequest) return;
      if (!Array.isArray(result.list)) throw new Error('Could not read studio history.');
      if (!result.list.length) {
        const empty = el('section','desk-card month');
        empty.append(node('h3','','No recent updates'),node('p','',demo
          ? 'Try changing an artist’s hours. Choose Review changes, then Apply in preview. Come back here to undo that update.'
          : 'Studio updates appear here once saved. Setup and code changes are excluded.'),
          button('Edit artist schedules →', () => go('schedule'), 'desk-link'));
        list.replaceChildren(empty);
      } else list.replaceChildren(...result.list.map(historyRow));
    } catch (e) {
      if (request === historyRequest) list.replaceChildren(node('p','desk-warning',e.message),button('Try again',historyList));
    }
  }
  function review(){
    const error=ui.validationError();
    $('review-listing').replaceChildren();
    for(const key of D.dirtyKeys()){
      const before = D.baseline(key), after = D.get(key);
      const summary = StudioChanges.summarize(key, before, after);
      // In-memory galleries already start with the first visible photo.
      const asFile = doc => key === 'gallery:shop' && doc ? {...doc,photos:doc.photos.slice().reverse()} : doc;
      $('review-listing').append(reviewLine(key, summary, asFile(before), asFile(after)));
    }
    const count=Object.keys(D.photosInUse()).length;
    if(count)$('review-listing').append(node('p','',count+' new photo'+(count===1?'':'s')+' included.'));
    $('publish-error').hidden=!error;
    $('publish-error').textContent=error;
    $('confirm-save').disabled=!!error;
    $('confirm-save').textContent=A.isOffline()?(D.backend?'Apply in preview':'Download changes'):'Publish changes';
    $('publish-note').textContent=A.isOffline()
      ? (D.backend?'Changes will only appear in this preview tab. Reset clears them.':'Downloads edited content to your device.')
      : window.ILY_STAGING ? 'Save to the staging database only. The live website stays unchanged.'
      : window.ILY_FIREBASE ? 'Visitors will see these changes the next time they load the website.'
      : 'This updates the public website. New photos upload first and may remain online if a later step fails. Allow a few minutes for the site to rebuild.';
    $('publish-dialog').showModal();
  }
  async function publish(){
    const dlg=$('publish-dialog');
    if(busy || !D.isDirty() || ui.validationError()) return;
    busy=true;
    $('edit-again').disabled=$('confirm-save').disabled=true;
    $('confirm-save').textContent='Saving…';
    try {
      const result=await D.save();
      await autosave();
      dlg.close();
      ui.renderAll();
      const text=result.mode==='download'?'Changes downloaded.':A.isOffline()?'Changes applied in the preview only.':
        window.ILY_STAGING?'Saved to staging only.':window.ILY_FIREBASE?'Published. Refresh the public page to see your changes.':
        'Changes submitted. The website will update after publishing finishes.';
      notice(text);toast(text);
    } catch(e) {
      $('publish-error').textContent=e.message + ' Your edits are still in this tab.';
      $('publish-error').hidden=false;
    } finally {
      $('confirm-save').textContent=A.isOffline()?'Apply changes':'Publish changes';
      $('edit-again').disabled=$('confirm-save').disabled=busy=false;
      dirty();
    }
  }
  const routes={overview:'/',guests:'/guests/',schedule:'/team/',artists:'/team/',fresh:'/#work',events:'/events/',
    store:'/store/',payments:'/store/',aftercare:'/aftercare/',hours:'/#hours',reviews:'/#reviews',sections:'/',shop:'/',theme:'/'};
  function preview(requested){
    let target=routes[panel] || '/';
    if (panel==='requests') target='/booking/';
    if (panel==='connections') target=typeof requested==='string'?requested:StudioConnections.previewPath();
    if (panel === 'history') {
      const key = D.dirtyKeys()[0] || '';
      target = routes[key] || ({'gallery:shop':'/about/', 'gallery:zoie-piercing':'/piercing/'})[key] ||
        routes[key.slice(8)] || (key.startsWith('gallery:') ? '/team/' : '/');
    }
    if(panel==='artists'||panel==='schedule'){
      const row=$('artist-list').querySelector('.open[data-current]') || $('artist-list').querySelector('.open');
      const artist=panel==='schedule'?team().find(a=>a.slug===lastSchedule) || team().find(a=>a.hours || a.walkIns):team()[Array.from($('artist-list').children).indexOf(row)];
      if(artist?.slug)target='/team/#'+artist.slug;
    }
    if(panel==='photos'){
      const id=ui.gallery();
      target=({guests:'/guests/',store:'/store/',events:'/events/',shop:'/about/', 'zoie-piercing':'/piercing/'})[id] ||
        '/team/#'+(team().find(a=>a.gallery===id)?.slug||'');
    }
    if(panel==='photos' && team().some(a=>a.gallery===ui.gallery()) && photos(ui.gallery()).some(p=>p.kind==='flash'))target='/flash/';
    if(panel==='aftercare'&&typeof requested==='string')target=requested;
    const sel=$('preview-route');
    sel.replaceChildren();
    const names={'/':'Home','/#work':'Fresh Ink','/#hours':'Hours','/#reviews':'Reviews','/team/':'Team',
      '/piercing/':'Body piercing','/piercing/#aftercare':'Piercing aftercare','/about/':'The shop','/guests/':'Guest artists','/events/':'Events','/store/':'Store','/aftercare/':'Aftercare',
      '/booking/':'Tattoo consult','/piercingbooking/':'Piercing consult'};
    names['/portfolio/']='Find your artist';
    names['/flash/']='Studio flash';
    items('aftercare').slice(0,3).forEach((g,i)=>{names['/aftercare/#guide-'+(i+1)]=g.title;});
    team().forEach(a=>{if(a.slug){
      names['/team/#'+a.slug]=a.name;
      names['/artist/?id='+a.slug]=a.name+' · Individual page';
    }});
    for(const [url,title] of Object.entries(names)) sel.add(new Option(title,url));
    sel.value=names[target]?target:'/';
    $('preview-dialog').showModal();
    previewPage();
  }
  function previewPage(){
    const path=$('preview-route').value;
    const frame=$('preview-frame');
    const packet={docs:D.currentDocs(),images:D.photosInUse()};
    for(const doc of Object.values(packet.docs)) {
      for (const p of doc.photos || []) if (p.src && D.media(p.src)!==p.src) packet.images[p.src]=D.media(p.src);
    }
    if(window.ILYOfflinePreview) return window.ILYOfflinePreview(frame,path,packet);
    // Only a child of this signed-in editor can read this in-memory copy.
    window.ILYPreview=packet;
    const url=new URL(path,location.origin);
    url.searchParams.set('studio-preview','1');
    frame.src=url.href;
  }
  function navigate(key){
    panel=key;
    $('nav').classList.remove('expanded');
    $('menu').setAttribute('aria-expanded','false');
    $('menu').textContent=document.querySelector('#nav button.on').textContent+'  ▾';
    if(key==='overview')overview();
    if(key==='history')historyList();
    if(key==='connections')StudioConnections.render({go,preview});
    if(key==='requests')StudioHub.inbox();
    if(key==='finance')StudioFinance.open();
    else window.StudioFinance?.clear();
    if(key==='payments')StudioPayments.render();
    if(key==='guests')guests();
    if(key==='schedule')schedules();
    if(key==='artists')ui.renderArtists();
    if(key==='fresh')fresh();
    if(key==='store'||key==='aftercare')ui.renderCollections();
    window.scrollTo({top:0,behavior:'instant'});
  }
  function refresh(){
    if(A.isOwner()){
      if(panel==='overview')overview();
      if(panel==='history')historyList();
      if(panel==='connections')StudioConnections.render({go,preview});
      if(panel==='payments')StudioPayments.render();
      if(panel==='guests')guests();
      if(panel==='schedule')schedules();
      if(panel==='fresh')fresh();
    }
  }
  const paths={
    requests:'M3 5h18v14H3z M3 5l9 8 9-8',
    connections:'M10 13a5 5 0 007.5.5l3-3a5 5 0 00-7-7l-1.7 1.7M14 11a5 5 0 00-7.5-.5l-3 3a5 5 0 007 7l1.7-1.7',
    history:'M3 5v5h5M3 10a9 9 0 119 11 9 9 0 01-8-5M12 7v5l4 2',
    overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    artists:'M4 20v-2a5 5 0 015-5h3a5 5 0 015 5v2M14 7a4 4 0 11-8 0 4 4 0 018 0M18 5a3 3 0 010 6M19 14q3 1 3 5',
    guests:'M3 21v-2a6 6 0 016-6h2a6 6 0 016 6v2M14 7a4 4 0 11-8 0 4 4 0 018 0M20 7v6m-3-3h6',
    fresh:'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z',
    photos:'M3 4h18v16H3zM3 16l5-5 4 4 4-5 5 6M10 8a1 1 0 11-2 0 1 1 0 012 0',
    schedule:'M12 21a9 9 0 110-18 9 9 0 010 18M12 7v5l4 2',
    events:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2',
    finance:'M3 20h18M6 16v-4m6 4V8m6 8V4',
    payments:'M3 5h18v14H3zM3 10h18M7 15h4',
    store:'M4 8h16l1 13H3zM8 10V6a4 4 0 018 0v4',
    aftercare:'M12 21S2 14 2 8a5 5 0 0110-1A5 5 0 0122 8c0 6-10 13-10 13z',
    reviews:'M3 4h18v13H8l-5 4zM7 9h10M7 13h6',
    shop:'M3 11l9-8 9 8M5 10v11h14V10M10 21v-7h4v7',
    sections:'M3 4h18v6H3zM3 14h8v6H3zM15 14h6v6h-6z',
    theme:'M3 7h4m4 0h10M7 5h4v4H7zM3 17h11m4 0h3m-7-2h4v4h-4z',
    account:'M5 10h14v11H5zM8 10V7a4 4 0 018 0v3M12 14v3'
  };
  function symbol(key){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',paths[key]||paths[key==='hours'?'schedule':'artists']);
    svg.append(path);return svg;
  }
  function bind(){
    document.querySelectorAll('#nav button').forEach(b=>b.prepend(symbol(b.dataset.panel)));
    $('menu').onclick=()=>{$('menu').setAttribute('aria-expanded',String($('nav').classList.toggle('expanded')));};
    $('guest-search').oninput=filterGuests;
    $('guest-filter').onchange=filterGuests;
    $('add-guest').onclick=()=>pick('guests','');
    $('inline-upload').onchange=e=>{
      const {gallery,destination,artist,done}=selectedUpload;
      if(e.target.files.length)stageFiles(gallery,Array.from(e.target.files),destination,artist,done);
    };
    $('revert').onclick=()=>{
      if(!confirm('Discard all unpublished changes and photos in this draft?'))return;
      D.revert();ui.renderAll();autosave();notice('Draft discarded.');
    };
    $('save').onclick=review;
    $('publish-dialog').oncancel=e=>{if(busy)e.preventDefault();};
    $('confirm-save').onclick=publish;
    $('edit-again').onclick=()=>$('publish-dialog').close();
    $('mobile-preview').onclick=$('view-draft').onclick=preview;
    document.addEventListener('keydown',e=>{
      if (e.key==='Escape' && $('nav').classList.contains('expanded')) {
        $('menu').click();
        $('menu').focus();
      }
    });
    document.addEventListener('click',e=>{
      if ($('nav').classList.contains('expanded') && !e.target.closest('#menu, #nav')) $('menu').click();
    });
    $('preview-route').onchange=previewPage;
    $('preview-size').onclick=()=>{
      $('preview-size').textContent=$('preview-frame').classList.toggle('narrow')?'Full width':'Phone view';
    };
    $('preview-close').onclick=()=>$('preview-dialog').close();
    $('preview-dialog').onclose=()=>{
      window.ILYPreview=null;
      $('preview-frame').removeAttribute('srcdoc');
      $('preview-frame').src='about:blank';
    };
  }
  return {start,bind,refresh,navigate,dirty,canStage,stageFiles,portrait,portraitPicker,preview,
    piercingLink:()=>button('Manage piercing photos →',()=>openGallery('zoie-piercing')),
    portfolioLink,visibility,album,nameArtist,setReminder:fn=>{reminder=fn;}};
};
