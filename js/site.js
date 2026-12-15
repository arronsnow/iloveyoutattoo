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

  // Never transmit a visitor's private note to a third party with a link.
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag);n.className=cls||'';if(text)n.textContent=text;return n;
  };
  function inbox(key,site){
    const type={tattooForm:'tattoo',piercingForm:'piercing',guestForm:'guest'}[key];
    const form=el('form','studio-request');
    const sample=window.ILYTPreview&&(!window.ILY_DEMO_HOST||window.parent!==window);
    form.append(el('h2','',type==='guest'?'Request a guest spot':'Request a consultation'),
      el('p','',sample?'Preview only. Use sample details. Nothing goes to the studio.':'The studio will reply by email. This request does not reserve a time.'));
    function field(title,type,name,max){
      const label=el('label','',title),input=el(type==='textarea'?'textarea':'input');
      if(type!=='textarea')input.type=type;else input.rows=5;
      input.required=true;input.name=name;input.maxLength=max;
      label.append(input);form.append(label);return input;
    }
    const name=field('Name','text','name',90),email=field('Email','email','email',180);
    const text=field(type==='guest'?'Preferred dates and portfolio link':'Your idea and preferred dates','textarea','description',1800);
    const hash=location.hash;
    if(type==='tattoo'&&hash==='#plan'){
      const note=window.StudioVisit?.plan()?.note;
      if(note)text.value=note;
      const hint=document.querySelector('#consult-note p');
      if(hint)hint.textContent='Your notes have been added below. Edit them before you send.';
    }
    const artistSlug=hash.match(/^#(?:artist|opening)-([a-z0-9-]+)$/)?.[1];
    if(artistSlug&&type==='tattoo'){
      const apply=()=>window.studioArtists?.then(list=>{
        const a=list.find(item=>item.slug===artistSlug);
        if(!a||text.value)return;
        const when=hash.startsWith('#opening-')&&Discovery.opening(a);
        text.value='Preferred artist — '+a.name+(when?' · '+when+' ET':'')+'\n';
      }).catch(()=>{});
      if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',apply,{once:true});
      else apply();
    }
    const box=el('label','privacy-check'),consent=el('input');consent.type='checkbox';consent.required=true;
    box.append(consent,'I agree to the studio using these details to reply and keeping the request for up to 90 days.');
    form.append(el('small','','Please leave out payment, medical and ID details.'),box);
    const submit=el('button','btn-gold',sample?'Try sample request →':'Send request →');
    const state=el('p');state.setAttribute('role','status');
    form.append(submit,state);
    form.onsubmit=async e=>{
      e.preventDefault();if(submit.disabled)return;
      submit.disabled=true;state.textContent='Sending…';
      const payload={type,name:name.value.trim(),email:email.value.trim(),description:text.value.trim(),consent:consent.checked};
      try{
        if(sample) {
          if(window.ilySampleRequest)window.ilySampleRequest(payload);
          else {state.textContent='Preview only. No request was sent.';return;}
        }else{
          const response=await fetch('/api/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
          const result=await response.json();
          if(!response.ok||!result.received)throw Error(result.error||'Please call or email the studio.');
        }
        form.reset();
        form.replaceChildren(el('h2','',sample?'Sample saved':'Request received'),el('p','',sample?'Open Studio Manager and select Requests. This example stays in the preview.':'The studio will contact you by email to discuss next steps.'));
        if(type==='tattoo'&&hash==='#plan')document.querySelector('#consult-note button:last-child')?.click();
      }catch(err){state.textContent='Could not send. '+(err.message.startsWith('Too many')?err.message:'Please contact the studio by phone or email.');}
      finally{submit.disabled=false;}
    };
    return form;
  }
  window.studioRequestRoute=(key,site,frame)=>{
    const hash=location.hash;
    const artist=hash.match(/^#(?:artist|opening)-([a-z0-9-]+)$/)?.[1];
    const r=links.route(site,key,artist);
    if(r.mode==='jotform'||(r.mode==='inbox'&&!window.ILY_FIREBASE&&!window.ILYTPreview))return false;
    const node=frame.closest('.consult-form-frame')||frame;
    for(const a of document.querySelectorAll('[data-form-link="'+key+'"]'))(a.closest('.consult-form-fallback')||a).hidden=true;
    if(r.mode==='inbox')node.replaceWith(inbox(key,site));
    else{
      const wrap=el('div','studio-request'),external=r.url.startsWith('https://');
      const title=r.mode==='phone'?'Call the studio':r.mode==='email'?'Email the studio':r.mode==='other'?'Open booking page':'Book with '+links.methods[r.mode];
      const a=el('a','btn-gold',title+' ↗');a.href=r.url;
      if(external){a.target='_blank';a.rel='noopener noreferrer';}
      if(window.ILYTPreview&&!window.ilySampleRequest)a.onclick=e=>e.preventDefault();
      wrap.append(el('h2','',links.names[key]+' request'),el('p','',external?'Continue to the booking provider to check times and submit your request.':'Get in touch to discuss your idea and dates.'),a);
      if(window.ILYTPreview)wrap.append(el('small','','Preview only · '+r.url));
      node.replaceWith(wrap);
    }
    return true;
  };
  function render(site) {
    derive(site);
    for(const [k,v] of Object.entries(site.publicLinks||{})){
      if(!links.publicURL(v)||!Object.hasOwn(links.channels,k))continue;
      if(k==='maps')site.mapHref=links.publicURL(v);
      const a=el('a','',k==='custom'?site.linkLabel||'More from the studio':links.channels[k]);
      a.href=v;a.target='_blank';a.rel='noopener noreferrer';
      document.querySelector('footer .follow-links')?.append(a);
    }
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
      if(!window.studioRequestRoute(frame.dataset.studioForm,site,frame))window.mountStudioForm(frame,links.form(site,frame.dataset.studioForm));
    });
  }

  window.studioSite = fetch('/data/site.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(async function (site) {
      // Wait for the deployment config and consultation planner even on a fast cache hit.
      if(document.readyState==='loading')await new Promise(done=>document.addEventListener('DOMContentLoaded',done,{once:true}));
      render(site);
      return site;
    })
    .catch(function () {
      // If site.json is temporarily unavailable, retain the original form links.
      document.querySelectorAll('[data-studio-form]').forEach(frame => {
        window.mountStudioForm(frame,links.form({},frame.dataset.studioForm));
      });
      return {pauseCheckout:true};
    });
})();
