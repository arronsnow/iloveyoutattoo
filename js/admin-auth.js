/* ─────────────────────────────────────────
   Signing in to the admin.

   The Worker uses an eight-hour token. Firebase Hosting builds use the
   Firebase SDK with session persistence and automatically refreshed ID tokens.

   The panels never decide what someone may do — they only hide what
   they know will be refused. Every write is checked again by the
   service before publication.
   ───────────────────────────────────────── */
window.ILYAuth = (function () {
  'use strict';

  var API = String(window.ILY_ADMIN_API || '').replace(/\/+$/, '');
  var STORE = 'ily-admin-token';

  const firebase=!!window.ILY_FIREBASE;
  const identity=window.StudioSession;
  var token = null;
  var user = null;
  var offline = false;          // localhost, no service configured
  var resolveReady;
  var ready = new Promise(function (res) { resolveReady = res; });

  /* The theme editor is a second page with no sign-in form of its own,
     so it asks to be told when there is no session instead. */
  var needSignIn = [];
  function onNeedsSignIn(fn) { needSignIn.push(fn); }

  function isLocal() {
    var h = location.hostname;
    return h === 'localhost' || h === '127.0.0.1' || h === '' || h === '[::1]';
  }

  /* A service running on this machine too - wrangler dev, say. Worth
     distinguishing, because a local copy of the site cannot reach the
     deployed Worker at all: its CORS only answers the live site. */
  function apiIsLocal() {
    return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(API);
  }

  /* sessionStorage can throw outright in a locked-down browser, so
     every use of it is wrapped rather than assumed */
  function remember(t) {
    token = t;
    try { t ? sessionStorage.setItem(STORE, t) : sessionStorage.removeItem(STORE); } catch (e) {}
  }
  function recall() {
    try { return sessionStorage.getItem(STORE); } catch (e) { return null; }
  }

  async function call(path, opts) {
    if(firebase){
      token=await identity.token();
      if(!token)throw Error('Please sign in again.');
    }
    opts = opts || {};
    var headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;

    return fetch(API + path, {
      method: opts.method || 'GET',
      signal: opts.signal,
      headers: headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body)
    }).then(function (res) {
      return res.text().then(function (raw) {
        var body = {};
        try { body = raw ? JSON.parse(raw) : {}; } catch (e) {}

        if (res.status === 401 && token) {
          // the session went away underneath us — a deleted account, a
          // changed password, or simply eight hours
          signOut('Your session ended. Please sign in again.');
        }
        if (!res.ok) {
          var err = new Error(body.error || ('Request failed (' + res.status + ')'));
          err.status = res.status;
          throw err;
        }
        return body;
      });
    }, function () {
      throw new Error('Could not reach the admin service. Check your connection.');
    });
  }

  /* ── the sign-in screen ── */

  function $(id) { return document.getElementById(id); }

  function showLogin(message) {
    needSignIn.forEach(function (fn) { try { fn(message || ''); } catch (e) {} });

    var gate = $('gate');
    var shell = document.querySelector('.adm-shell');
    if (shell) shell.hidden = true;
    if (!gate) return;
    gate.hidden = false;
    setError(message || '');
    var email = $('gate-email');
    if (email) email.focus();
  }

  function hideLogin() {
    var gate = $('gate');
    var shell = document.querySelector('.adm-shell');
    if (gate) gate.hidden = true;
    if (shell) shell.hidden = false;
  }

  function setError(msg,notice=false) {
    var box = $('gate-error');
    if (!box) return;
    box.classList.toggle('setup-notice',notice);
    box.textContent = msg || '';
    box.hidden = !msg;
  }

  function setBusy(busy) {
    var btn = $('gate-submit');
    if (!btn) return;
    btn.disabled = busy;
    btn.textContent = busy ? 'Signing in…' : 'Sign in';
  }

  async function signIn(email, password, google=false) {
    if(firebase){
      try{
        await identity.signIn(email,password,google);
        user=(await call('/session',{method:'POST',body:{}})).user;
        return user;
      }catch(error){
        await identity.end().catch(()=>{});
        if(error.status===412){
          const reset=$('gate-reset');
          $('gate-password').value='';
          reset.className='adm-btn primary';
          reset.textContent='Send setup email';
          reset.focus();
        }
        if(error.status===428&&!google){
          const verify=$('gate-verify');
          if(verify)verify.hidden=false;
        }
        if([403,409,412,428].includes(error.status))throw error;
        if(error.status>=500)throw Error('Studio Manager could not load your account. Please try again.');
        throw Error(google?'Google sign-in was not completed. Try the email option.':'Sign-in failed. Check your details or reset your password.');
      }
    }
    return call('/login', { method: 'POST', body: { email: email, password: password } })
      .then(function (res) {
        remember(res.token);
        user = res.user;
        return user;
      });
  }

  function signOut(message) {
    if(firebase){
      token=null;user=null;
      showLogin(message || 'Signing out…');
      return identity.end().finally(()=>location.reload());
    }
    remember(null);
    user = null;
    showLogin(message || '');
  }

  /* ── what the signed-in user may touch ── */

  function isOwner() { return !!user && user.role === 'owner'; }
  function galleries() { return (user && user.galleries) || {}; }
  function ownGalleries() { return Object.keys(galleries()); }
  function canEditGallery(slug) { return isOwner() || ownGalleries().indexOf(slug) >= 0; }
  function artistSlug() { return user ? user.artist : null; }

  /* ── the things the panels call ── */

  // The current Pages service assigns its own filenames. Upload into a
  // separate index so only the final save places a photo in a public gallery.
  const submitted = new Map();
  async function publishOnPages(files, {expected, images = {}}) {
    if (!isOwner() || firebase) throw Error('Owner sign-in required.');
    const paths = Object.keys(files);
    const verify = async () => Promise.all(paths.map(async path => {
      if (!/^data\/(?:galleries\/[a-z0-9-]+|artists|site|store|sections|events|reviews|aftercare|theme)\.json$/.test(path) ||
          !Object.hasOwn(expected, path)) throw Error('Check your content selection.');
      const r = await fetch('/' + path + '?check=' + Date.now(), {cache:'no-store'});
      if (expected[path] === null && r.status === 404) return;
      if (!r.ok || JSON.stringify(await r.json()) !== JSON.stringify(expected[path]))
        throw Error('This content is still updating or has changed. Check the latest website before retrying.');
    }));
    await verify();
    const aliases = {};
    const entries = Object.entries(images);
    for (const [src, url] of entries) {
      if (!submitted.has(src)) {
        const upload = await uploadPhoto('studio-uploads',url,'studio-uploads','');
        if (!/^\/images\/studio-uploads\/upload_[a-z0-9_]+\.(?:jpeg|jpg|png|webp)$/.test(upload.path))
          throw Error('The studio service did not return a photo address.');
        submitted.set(src,upload.path);
      }
      aliases[src]=submitted.get(src);
    }
    if (entries.length) await verify();
    const output = {};
    for (const path of paths) {
      output[path] = JSON.stringify(JSON.parse(files[path]), (_,value) =>
        typeof value==='string' && Object.hasOwn(aliases,value) ? aliases[value] : value, 2) + '\n';
    }
    const res = await call('/save', {method:'POST',body:{files:output}});
    if (!res.ok || !res.sha || res.files!==paths.length) throw Error('Verify the last update before saving again.');
    submitted.clear();
    return {mode:'published',count:res.files,sha:res.sha,aliases};
  }

  var backend = {
    status: () => call('/status'),
    access: signal => call('/me',{signal}),
    revenue: (start,end) => call('/revenue?'+new URLSearchParams({start,end})),
    shareRevenue: (email,revenueView) => call('/users/'+encodeURIComponent(email),{method:'PATCH',body:{revenueView}}),
    originals: () => call('/media'),
    importMedia: files => call('/media',{method:'POST',body:{files}}),
    ledger: cursor => call('/finance'+(cursor?'?cursor='+encodeURIComponent(cursor):'')),
    record: body => call('/finance',{method:'POST',body}),
    requests: () => call('/requests'),
    updateRequest: (id,status) => call('/requests/'+encodeURIComponent(id),{method:'PATCH',body:{status}}),
    removeRequest: id => call('/requests/'+encodeURIComponent(id),{method:'DELETE'}),
    stats: function () { return call('/activity'); },
    history: function (id) {
      return call('/history' + (id ? '/' + encodeURIComponent(id) : ''));
    },
    commit: function (files, batch) {
      if(firebase && !batch)throw Error('Reload Studio Manager before publishing.');
      if (window.ILY_PAGES_EDITS && !firebase && isOwner() && batch) return publishOnPages(files, batch);
      if ((isOwner() || firebase) && batch) {
        return call('/publish', { method: 'POST', body: { files, ...batch } })
          .then(res => ({ mode: 'published', count: res.files, sha: res.sha }));
      }
      return call('/save', { method: 'POST', body: { files: files } })
        .then(function (res) { return { mode: 'published', count: res.files, sha: res.sha }; });
    }
  };

  function uploadPhoto(gallery, dataUrl, galleryDir, caption, destination) {
    return call('/upload', {
      method: 'POST',
      body: { gallery: gallery, dataUrl: dataUrl, galleryDir: galleryDir, caption: caption || '', destination: destination }
    });
  }

  function listUsers() { return call('/users').then(function (r) { return r.users || []; }); }
  function saveUser(rec) { return call('/users', { method: 'POST', body: rec }); }
  function removeUser(email) {
    return call('/users/' + encodeURIComponent(email), { method: 'DELETE' });
  }
  function changePassword(current, next) {
    if(firebase)return identity.password(current,next).catch(()=>{throw Error('Check your current password or use the reset link at sign-in.');});
    return call('/password', { method: 'POST', body: { current: current, next: next } });
  }

  /* ── startup ──

     Three outcomes: a live service with a valid session, a live service
     wanting a password, or localhost with no service configured. The
     last one never happens on the real site, because API is set there. */
  function start() {
    if(firebase){
      if(!identity)return showLogin('Firebase sign-in did not load. Please refresh.');
      identity.token().then(async value=>{
        if(!value)return showLogin();
        user=(await call('/me')).user;hideLogin();resolveReady(user);
      }).catch(async err=>{
        await identity.end().catch(()=>{});
        showLogin(err.status===403?err.message:'Please sign in to continue.');
      });
      return;
    }
    // On this machine, preview unless the service is here too. Without
    // this, opening the local copy just shows a sign-in it can never
    // satisfy, because the deployed Worker refuses localhost.
    if (!API || (isLocal() && !apiIsLocal())) {
      if (isLocal()) {
        offline = true;
        user = previewUser();
        hideLogin();
        resolveReady(user);
        return;
      }
      showLogin('The admin service is not configured for this site yet.');
      var form = $('gate-form');
      if (form) form.hidden = true;
      return;
    }

    var saved = recall();
    if (!saved) { showLogin(''); return; }

    token = saved;
    call('/me').then(function (res) {
      user = res.user;
      hideLogin();
      resolveReady(user);
    }).catch(function () {
      remember(null);
      showLogin('');
    });
  }

  /* Local preview only. ?as=millie shows the admin the way that artist
     sees it, which is the quickest way to check what a login can reach
     before handing one out. Never reachable on the live site: API is
     set there, so this branch is not taken. */
  function previewUser() {
    var as = null;
    try { as = new URLSearchParams(location.search).get('as'); } catch (e) {}
    if (!as) {
      return { email: 'local', name: 'Local preview', role: 'owner', artist: null, galleries: {} };
    }

    var slugs = [as];
    try {
      var extra = new URLSearchParams(location.search).get('galleries');
      if (extra) slugs = extra.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    } catch (e) {}

    var galleries = {};
    slugs.forEach(function (g) { galleries[g] = null; });
    return {
      email: as + '@preview.local',
      name: as + ' (preview)',
      role: 'artist',
      artist: as,
      galleries: galleries
    };
  }

  function bindForm() {
    var form = $('gate-form');
    if (!form) return;
    if(firebase && identity){
      document.querySelector('#gate .adm-sub').textContent='Use your studio email and password. If you received an invitation, set your password from the email first.';
      $('gate-error').setAttribute('role','status');
      const reset=document.createElement('button');
      reset.id='gate-reset';
      function resetLabel(){reset.className='desk-link';reset.textContent='Reset password';}
      reset.className='desk-link';reset.type='button';reset.textContent='Reset password';
      reset.onclick=async()=>{
        const email=$('gate-email');
        if(!email.value||!email.checkValidity())return setError('Enter your staff email first.');
        reset.disabled=true;
        try{
          await identity.reset(email.value.trim());
          setError('Check your inbox and spam folder. Use the Firebase link to choose a new password, then sign in here.',true);
          resetLabel();
        }
        catch{setError('Check the email or contact the studio owner.');}
        finally{reset.disabled=false;}
      };
      const verify=document.createElement('button');
      verify.type='button';verify.className='adm-btn';verify.id='gate-verify';
      verify.textContent='Send verification email';verify.hidden=true;
      $('gate-email').addEventListener('input',()=>{verify.hidden=true;resetLabel();});
      verify.onclick=async()=>{
        verify.disabled=reset.disabled=true;setBusy(true);
        try{
          const sent=await identity.verifyEmail($('gate-email').value.trim(),$('gate-password').value);
          setError(sent?'Open the verification email and sign in again.':'Your email is verified. Sign in again.',true);
          verify.hidden=true;
        }catch{setError('Unable to send the link. Check your sign-in details and try again.');}
        finally{verify.disabled=reset.disabled=false;setBusy(false);}
      };
      form.append(verify,reset);
      fetch('/data/site.json',{cache:'no-store'}).then(r=>r.json()).then(site=>{
        if(!site.googleSignIn)return;
        const google=document.createElement('button');
        google.type='button';google.className='adm-btn';google.textContent='Continue with Google';
        google.onclick=async()=>{
          google.disabled=true;
          try{const account=await signIn('','',true);hideLogin();resolveReady(account);}
          catch(err){setError(err.message);}
          finally{google.disabled=false;}
        };
        form.append(google);
      }).catch(()=>{});
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = ($('gate-email').value || '').trim();
      var password = $('gate-password').value || '';
      if (!email || !password) { setError('Email and password, please.'); return; }

      setError('');
      if($('gate-verify'))$('gate-verify').hidden=true;
      setBusy(true);
      signIn(email, password).then(function (u) {
        setBusy(false);
        $('gate-password').value = '';
        hideLogin();
        resolveReady(u);
      }).catch(function (err) {
        setBusy(false);
        setError(err.message,[412,428].includes(err.status));
      });
    });
  }

  function boot() {
    bindForm();
    start();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  return {
    ready: ready,
    onNeedsSignIn: onNeedsSignIn,
    user: function () { return user; },
    isOwner: isOwner,
    isOffline: function () { return offline; },
    galleries: galleries,
    ownGalleries: ownGalleries,
    canEditGallery: canEditGallery,
    artistSlug: artistSlug,
    backend: backend,
    uploadPhoto: uploadPhoto,
    listUsers: listUsers,
    saveUser: saveUser,
    removeUser: removeUser,
    changePassword: changePassword,
    signOut: signOut
  };
})();
