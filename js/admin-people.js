/* ─────────────────────────────────────────
   Logins, and your own password.

   Jenni (and anyone else with the owner role) can create an account for
   an artist, say which galleries it covers, and remove it again. The
   service enforces all of that; this is just the form.
   ───────────────────────────────────────── */
(function () {
  'use strict';

  var D = window.ILYData;
  var A = window.ILYAuth;
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function toast(msg, isErr) {
    if (window.ILYAdminToast) window.ILYAdminToast(msg, isErr);
  }

  function labelledInput(parent, label, type, value, hint) {
    var wrap = el('div', 'adm-f');
    var id = 'u-' + Math.random().toString(36).slice(2, 8);
    var lab = el('label', null, label);
    lab.setAttribute('for', id);
    wrap.appendChild(lab);
    var input = el('input');
    input.id = id;
    input.type = type;
    input.value = value || '';
    if (type === 'password') input.autocomplete = 'new-password';
    wrap.appendChild(input);
    if (hint) wrap.appendChild(el('div', 'adm-hint', hint));
    parent.appendChild(wrap);
    return input;
  }

  /* ── the list of accounts ── */

  // In Firebase, a staff login is always bound to one published profile.
  // Owner roles are reserved by the project administrator outside this form.
  function showInvites(list,users) {
    const people=D.get('artists')||[];
    const manager=A.user().revenue==='manage';
    const ownerRows=users.filter(u=>u.role==='owner');
    const members=users.filter(u=>u.role==='artist');
    const waiting=members.filter(u=>u.pending).length;
    const pick=$('user-add');
    const status=el('p','adm-note');
    status.setAttribute('role','status');
    const note=text=>{status.textContent=text;};
    const count=(n,label)=>n+' '+label+(n===1?'':'s');
    const summary=el('p','adm-hint',count(ownerRows.length,'owner')+
      '  ·  '+count(members.length-waiting,'active artist')+'  ·  '+waiting+' pending');
    const free=people.filter(a=>a.gallery&&!users.some(u=>u.artist===a.slug));
    pick.disabled=!free.length;
    list.append(summary,status);
    function row(title,detail,badge,person){
      const card=el('div','staff-row');
      if(person){
        const src=Studio.portraitPath(person);
        if(src){
          const img=el('img','desk-avatar');StudioMedia.set(img,D.media(src));img.alt='';
          Studio.framePortrait(img,person);card.append(img);
        }
      }
      const info=el('div','staff-info');
      info.append(el('strong','',title),el('div','adm-hint',detail));
      const actions=el('div','staff-actions');
      actions.append(el('span','staff-state',badge));
      card.append(info,actions);list.append(card);
      return actions;
    }
    function action(host,title,fn,danger=false){
      const btn=el('button','adm-mini-btn'+(danger?' danger':''),title);
      btn.type='button';
      btn.onclick=async()=>{
        btn.disabled=true;
        try{await fn();}
        catch(err){note(err.message);toast(err.message,true);}
        finally{btn.disabled=false;}
      };
      host.append(btn);
    }
    list.append(el('h3','','Owners'));
    for(const u of ownerRows)row(u.name,u.email,u.email===A.user().email?
      (manager?'You · Manage revenue':A.user().revenue==='view'?'You · View revenue':'You · Site owner'):'Site owner');
    if(manager){
      const tools=el('div','staff-actions');
      list.append(el('h3','','Revenue access'),el('p','adm-hint','Artists start without revenue access. Share totals by date and payment method only. Viewers cannot see client details, individual receipts, exports or refund controls.'),tools);
      action(tools,'+ Invite revenue viewer',()=>inviteForm('',[],true));
      for(const u of users.filter(u=>u.role==='viewer')){
        const actions=row(u.name,u.email,u.pending?'Pending':'Revenue only');
        if(u.pending)action(actions,'Resend setup email',async()=>{await StudioSession.reset(u.email);note('Setup link requested.');});
        action(actions,'Revoke access',async()=>{
          if(!confirm('Remove read-only access for '+u.email+'?'))return;
          await A.removeUser(u.email);renderUsers();
        },true);
      }
    }
    if(members.length)list.append(el('h3','','Artists'));
    for(const u of members){
      const person=people.find(a=>a.slug===u.artist);
      const current=person&&Object.hasOwn(u.galleries,person.gallery||person.slug);
      const buttons=row(person?.name||u.name,u.email,current?(u.pending?'Pending':'Active'):'Profile changed',person);
      if(manager&&!u.pending&&current){
        const next=!u.revenueView;
        action(buttons,next?'Share revenue':'Revoke revenue',async()=>{
          if(!confirm((next?'Share read-only revenue totals with ':'Remove revenue access for ')+u.email+'?'))return;
          await A.backend.shareRevenue(u.email,next);renderUsers();
        });
      }
      if(u.pending&&current)action(buttons,'Resend setup email',async()=>{
        try{await StudioSession.reset(u.email);}
        catch{throw Error('Could not request a new link. Check the address and try again later.');}
        note('Setup email requested for '+u.email+'. Ask them to check their spam folder.');
      });
      action(buttons,'Remove',async()=>{
        if(!confirm('Remove access for '+u.email+'? Their profile and published work will stay on the site.'))return;
        await A.removeUser(u.email);toast('Artist access removed');renderUsers();
      },true);
    }
    if(free.length)list.append(el('h3','','Available to invite'));
    for(const a of free){
      const buttons=row(a.name,a.slug==='zoie'?'Tattoo and piercing portfolios':'Profile, hours, work and flash','',a);
      action(buttons,'Invite '+a.name,()=>inviteForm(a.slug,free));
    }
    pick.onclick=()=>inviteForm('',free);
  }

  function inviteForm(selected,free,viewer=false){
    if(D.dirtyKeys().includes('artists'))return toast('Publish or discard team edits before inviting an artist.',true);
    const host=$('user-form');host.replaceChildren();host.hidden=false;
    const form=el('form');
    const select=el('select');select.id='invite-artist';select.required=true;
    select.add(new Option('Choose an artist',''));
    for(const a of free)select.add(new Option(a.name,a.slug));
    select.value=selected;
    const wrap=el('div','adm-f'),label=el('label','','Artist profile');label.htmlFor=select.id;
    const scope=el('p','adm-hint');
    select.onchange=()=>{scope.textContent=select.value==='zoie'?
      'Includes Zoie’s tattoo and piercing portfolios.':'Access includes only this profile, hours, work and flash.';};
    select.onchange();
    wrap.append(label,select,scope);
    if(viewer)form.append(el('h3','','Invite a revenue viewer'),el('p','adm-hint','This person can view revenue totals only. To share with an existing artist, use Share revenue beside their name.'));
    else form.append(el('h3','','Invite an artist'),wrap);
    const email=labelledInput(form,viewer?'Viewer email':'Artist email','email','','Use a private address. Firebase sends a link so the artist can set their own password.');
    email.required=true;email.autocomplete='off';
    const send=el('button','adm-btn primary','Send invitation');
    send.type='submit';
    const cancel=el('button','adm-btn','Cancel');cancel.type='button';
    const msg=el('p','adm-note');msg.setAttribute('role','status');
    const actions=el('div','staff-actions');actions.append(send,cancel);
    form.append(actions,msg);host.append(form);
    const close=()=>{host.hidden=true;host.replaceChildren();};
    cancel.onclick=close;
    form.onsubmit=async e=>{
      e.preventDefault();
      if(D.dirtyKeys().includes('artists')){msg.textContent='Publish your team edits first.';return;}
      const target=email.value.trim().toLowerCase();
      const artist=select.value;
      if(!confirm('Give '+target+' access to '+(viewer?'read-only revenue totals':select.selectedOptions[0].text)+' and send a password setup link?'))return;
      cancel.disabled=send.disabled=select.disabled=email.disabled=true;
      try{
        await A.saveUser(viewer?{email:target,role:'viewer'}:{email:target,artist,role:'artist'});
        let result=window.ILY_SPARK_LOCAL?
          'Setup email requested. The artist can choose a password from the link. This staging editor only opens on the computer running it.':
          'Setup email requested. Ask the artist to choose a password from the link and sign in at '+location.origin+'/admin/.';
        try{await StudioSession.reset(target);}
        catch{result='Access is pending. The email request failed. Use Resend setup email below.';}
        close();renderUsers();
        const notice=el('p','adm-note',result);notice.setAttribute('role','status');
        host.replaceChildren(notice);host.hidden=false;
      }catch(err){
        msg.textContent=err.message;
        cancel.disabled=send.disabled=select.disabled=email.disabled=false;
      }
    };
    (selected||viewer?email:select).focus();
  }

  function renderUsers() {
    var list = $('user-list');
    if (!list) return;
    list.innerHTML = '';
    if(window.ILY_FIREBASE){
      $('user-add').textContent='+ Invite artist';
      $('user-add').disabled=true;
      $('user-form').hidden=true;
      $('user-form').replaceChildren();
      $('p-users').querySelector('h2').textContent='Staff access';
      $('p-users').querySelector('.adm-sub').textContent='Choose an artist and enter their email. Only the shop manager can grant revenue access.';
    }
    list.appendChild(el('p', 'adm-note', 'Loading…'));

    A.listUsers().then(function (users) {
      list.innerHTML = '';
      if (window.ILY_FIREBASE) return showInvites(list,users);
      if (!users.length) {
        list.appendChild(el('p', 'adm-note', 'No logins yet.'));
        return;
      }

      users.sort(function (a, b) {
        if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
        return String(a.name || a.email).localeCompare(String(b.name || b.email));
      });

      users.forEach(function (u) {
        var row = el('div', 'adm-item open');

        var head = el('div', 'adm-item-head');
        head.appendChild(el('span', 'adm-name', u.name || u.email));
        head.appendChild(el('span', 'adm-meta',
          u.role === 'owner' ? 'Full access' : ('Artist · ' + (u.artist || 'unassigned'))));

        var me = A.user() && A.user().email === u.email;
        if (!me) {
          var del = el('button', 'adm-mini-btn danger', 'Remove');
          del.addEventListener('click', function () {
            if (!confirm('Remove the login for ' + (u.name || u.email) + '?\n\nThey will not be able to sign in again.')) return;
            del.disabled = true;
            A.removeUser(u.email).then(function () {
              toast('Login removed');
              renderUsers();
            }).catch(function (e) {
              del.disabled = false;
              toast(e.message, true);
            });
          });
          head.appendChild(del);
        }
        row.appendChild(head);

        var body = el('div', 'adm-item-body');
        body.appendChild(el('div', 'adm-hint', u.email + (me ? '  (that is you)' : '')));
        var gal = Object.keys(u.galleries || {});
        if (u.role === 'artist') {
          body.appendChild(el('div', 'adm-hint',
            gal.length ? 'Galleries: ' + gal.join(', ') : 'No galleries assigned yet'));
        }

        var reset = el('button', 'adm-mini-btn', 'Edit access or password');
        reset.style.marginTop = '8px';
        reset.addEventListener('click', function () {
          openForm(u);
        });
        body.appendChild(reset);

        row.appendChild(body);
        list.appendChild(row);
      });
    }).catch(function (e) {
      list.innerHTML = '';
      list.appendChild(el('p', 'adm-note', 'Could not load logins: ' + e.message));
    });
  }

  /* ── create or update one account ── */

  // The existing Worker deployment uses its own password and gallery form.
  function openForm(existing) {
    var host = $('user-form');
    if (!host) return;
    host.innerHTML = '';
    host.hidden = false;

    var editing = !!existing;
    host.appendChild(el('h3', null, editing ? ('Edit ' + (existing.name || existing.email)) : 'New login'));

    var emailInput = labelledInput(host, 'Email', 'email', editing ? existing.email : '',
      editing ? 'The email cannot be changed. Remove the login and make a new one instead.' : 'They sign in with this.');
    if (editing) emailInput.disabled = true;

    var nameInput = labelledInput(host, 'Name', 'text', editing ? existing.name : '');

    var pwInput = labelledInput(host, editing ? 'New password' : 'Password', 'password', '',
      editing ? 'Leave blank to keep the current one. At least 10 characters.' : 'At least 10 characters. Tell them in person, not by email.');

    /* role */
    var roleWrap = el('div', 'adm-f');
    roleWrap.appendChild(el('label', null, 'Access'));
    var roleSel = el('select');
    [['artist', 'Artist — their own gallery and profile'],
     ['owner', 'Full access — everything, including logins']].forEach(function (pair) {
      var o = el('option', null, pair[1]);
      o.value = pair[0];
      roleSel.appendChild(o);
    });
    roleSel.value = editing ? existing.role : 'artist';
    roleWrap.appendChild(roleSel);
    host.appendChild(roleWrap);

    /* which artist, and which galleries */
    var artistWrap = el('div', 'adm-f');
    artistWrap.appendChild(el('label', null, 'Which artist'));
    var artistSel = el('select');
    (D.get('artists') || []).forEach(function (a) {
      var o = el('option', null, (a.name || a.slug) + '  (' + a.slug + ')');
      o.value = a.slug;
      artistSel.appendChild(o);
    });
    artistSel.value = editing ? (existing.artist || '') : '';
    artistWrap.appendChild(artistSel);
    artistWrap.appendChild(el('div', 'adm-hint', 'Their entry on the team page. They can edit this one and no other.'));
    host.appendChild(artistWrap);

    var galWrap = el('div', 'adm-f');
    galWrap.appendChild(el('label', null, 'Galleries they look after'));
    var galBox = el('div', 'adm-checks');
    var boxes = {};
    D.GALLERIES.forEach(function (g) {
      var line = el('label', 'adm-check');
      var box = el('input');
      box.type = 'checkbox';
      box.value = g;
      box.checked = editing && existing.galleries && Object.prototype.hasOwnProperty.call(existing.galleries, g);
      boxes[g] = box;
      line.appendChild(box);
      line.appendChild(el('span', null, ((D.get('gallery:' + g) || {}).title || g) + ' (' + g + ')'));
      galBox.appendChild(line);
    });
    galWrap.appendChild(galBox);
    galWrap.appendChild(el('div', 'adm-hint', 'They can add and reorder photos in these, and nothing else.'));
    host.appendChild(galWrap);

    function syncRole() {
      var artist = roleSel.value === 'artist';
      artistWrap.style.display = artist ? '' : 'none';
      galWrap.style.display = artist ? '' : 'none';
    }
    roleSel.addEventListener('change', syncRole);

    /* ticking the artist ticks their own gallery, which is what you
       want nine times out of ten */
    artistSel.addEventListener('change', function () {
      const artist = D.get('artists').find(a => a.slug === artistSel.value);
      const selected = artist && (artist.gallery || artist.slug);
      if (boxes[selected]) boxes[selected].checked = true;
    });
    syncRole();

    var actions = el('p');
    actions.style.marginTop = '16px';
    var save = el('button', 'adm-btn primary', editing ? 'Save changes' : 'Create login');
    var cancel = el('button', 'adm-btn', 'Cancel');
    cancel.style.marginLeft = '8px';
    actions.appendChild(save);
    actions.appendChild(cancel);
    host.appendChild(actions);

    cancel.addEventListener('click', function () { host.hidden = true; host.innerHTML = ''; });

    save.addEventListener('click', function () {
      var rec = {
        email: editing ? existing.email : (emailInput.value || '').trim().toLowerCase(),
        name: (nameInput.value || '').trim(),
        role: roleSel.value
      };
      if (pwInput.value) rec.password = pwInput.value;

      if (!rec.email) { toast('An email is needed', true); return; }
      if (!editing && !rec.password) { toast('A password is needed', true); return; }

      if (rec.role === 'artist') {
        rec.artist = artistSel.value;
        if (!rec.artist) { toast('Pick which artist this is', true); return; }
        rec.galleries = {};
        Object.keys(boxes).forEach(function (g) {
          if (!boxes[g].checked) return;
          var folder = D.folder(g);
          if (folder) rec.galleries[g] = folder;
        });
      }

      save.disabled = true;
      A.saveUser(rec).then(function (res) {
        toast(res.created ? 'Login created' : 'Login updated');
        host.hidden = true;
        host.innerHTML = '';
        renderUsers();
      }).catch(function (e) {
        save.disabled = false;
        toast(e.message, true);
      });
    });
  }

  /* ── your own password ── */

  function renderAccount() {
    var host = $('account-form');
    if (!host) return;
    host.innerHTML = '';

    var u = A.user() || {};
    host.appendChild(el('p', 'adm-hint', 'Signed in as ' + (u.name || u.email) + '  ·  ' + (u.email || '')));

    if (A.isOffline()) {
      host.appendChild(el('p', 'adm-note',
        'This is the local preview, which has no accounts. Passwords are managed on the live site.'));
      return;
    }

    var cur = labelledInput(host, 'Current password', 'password', '');
    cur.autocomplete = 'current-password';
    var next = labelledInput(host, 'New password', 'password', '', 'At least 10 characters.');
    var again = labelledInput(host, 'New password again', 'password', '');

    var btn = el('button', 'adm-btn primary', 'Change password');
    btn.style.marginTop = '10px';
    host.appendChild(btn);

    btn.addEventListener('click', function () {
      if (!next.value || next.value.length < 10) { toast('New password must be at least 10 characters', true); return; }
      if (next.value !== again.value) { toast('The new passwords do not match', true); return; }
      btn.disabled = true;
      A.changePassword(cur.value, next.value).then(function () {
        toast('Password changed');
        renderAccount();
      }).catch(function (e) {
        btn.disabled = false;
        toast(e.message, true);
      });
    });
  }

  window.ILYPeople = {
    renderUsers: renderUsers,
    renderAccount: renderAccount,
    openNewUser: function () { if (!window.ILY_FIREBASE) openForm(null); }
  };
})();
